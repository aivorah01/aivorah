/**
 * Period Settings: the school's bell schedule (working days, class periods,
 * breaks, lunch, assembly, activities, free periods), optionally a separate
 * schedule for a programme or grade. Checks order and overlaps as you type;
 * the server checks again and lists published timetables a change would
 * affect (they stay as published until updated through Edit Current).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, Platform } from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { DayCode, PeriodDef, PeriodSettingsData, PeriodType, SettingsImpact } from '../types';
import { ApiError, deletePeriodScope, fetchPeriodSettings, savePeriodSettings } from '../api';
import { ALL_DAYS, DAY_SHORT, PERIOD_TYPE_LABEL, durationMin, fmtDateTime } from '../utils';
import { TTBanner, TTButton, TTCard, TTError, TTIconButton, TTLoading, TTModal, TTSectionTitle, TTSelect, TTText, useTTLayout, useTones } from '../ui/TimetableUi';

const TYPES: PeriodType[] = ['class', 'break', 'lunch', 'assembly', 'activity', 'free'];
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const toMin = (t: string) => { const m = TIME_RE.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const pad = (n: number) => String(n).padStart(2, '0');
const fromMin = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

let seq = 0;
const tempId = () => `new_${Date.now().toString(36)}_${++seq}`;

/** Client-side checks, same rules as the server (services/periodSettings.js). */
export function checkPeriods(days: DayCode[], periods: PeriodDef[]): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!days.length) errs.days = 'Choose at least one working day.';
  if (!periods.length) errs.periods = 'Add at least one period.';
  else if (!periods.some((p) => p.type !== 'break' && p.type !== 'lunch')) errs.periods = 'Add at least one class period.';
  const seen = new Map<string, number>();
  periods.forEach((p, i) => {
    const code = p.code.trim().toUpperCase();
    if (!code) errs[`${i}.code`] = 'Required';
    else if (seen.has(code)) errs[`${i}.code`] = 'Used twice';
    seen.set(code, i);
    if (!TIME_RE.test(p.start)) errs[`${i}.start`] = 'HH:MM';
    if (!TIME_RE.test(p.end)) errs[`${i}.end`] = 'HH:MM';
    const s = toMin(p.start);
    const e = toMin(p.end);
    if (s != null && e != null && e <= s) errs[`${i}.end`] = 'After start';
    if (i > 0) {
      const prevEnd = toMin(periods[i - 1].end);
      const prevStart = toMin(periods[i - 1].start);
      if (s != null && prevStart != null && s < prevStart) errs[`${i}.start`] = 'Out of order';
      else if (s != null && prevEnd != null && s < prevEnd) errs[`${i}.start`] = `Overlaps ${periods[i - 1].code}`;
    }
  });
  return errs;
}

export default function PeriodSettingsPanel({ onSaved }: { onSaved?: () => void }) {
  const { colors } = useTheme();
  const tones = useTones();
  const { isMobile } = useTTLayout();
  const [data, setData] = useState<PeriodSettingsData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [scope, setScope] = useState('');
  const [days, setDays] = useState<DayCode[]>(['MON', 'TUE', 'WED', 'THU', 'FRI']);
  const [periods, setPeriods] = useState<PeriodDef[]>([]);
  const [revision, setRevision] = useState<number | undefined>(undefined);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saved, setSaved] = useState('');
  const [impact, setImpact] = useState<SettingsImpact[] | null>(null);
  const [addScope, setAddScope] = useState(false);

  const load = useCallback(async (keepScope?: string) => {
    setLoadError('');
    try {
      const d = await fetchPeriodSettings();
      setData(d);
      const sc = keepScope ?? scope;
      const cur = d.scopes.find((s) => s.scope === sc) || d.scopes.find((s) => s.scope === '');
      if (cur) {
        setScope(cur.scope); setDays(cur.workingDays); setPeriods(cur.periods); setRevision(cur.revision);
      } else {
        setScope(''); setRevision(undefined);
        setDays(d.suggestion?.workingDays || d.defaultDays);
        setPeriods(d.suggestion?.periods || []);
      }
      setDirty(false);
    } catch (e: any) { setLoadError(e?.message || 'Could not load Period Settings'); }
  }, [scope]);
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- first load only
  useEffect(() => { load(); }, []);

  const errors = useMemo(() => checkPeriods(days, periods), [days, periods]);
  const hasErrors = Object.keys(errors).length > 0;
  const configured = !!data?.scopes.length;

  const edit = (i: number, patch: Partial<PeriodDef>) => { setPeriods((ps) => ps.map((p, n) => (n === i ? { ...p, ...patch } : p))); setDirty(true); setSaved(''); };
  const move = (i: number, d: -1 | 1) => {
    setPeriods((ps) => {
      const j = i + d;
      if (j < 0 || j >= ps.length) return ps;
      const next = [...ps];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDirty(true);
  };
  const add = (type: PeriodType) => {
    const last = periods[periods.length - 1];
    const start = last && toMin(last.end) != null ? toMin(last.end)! : 8 * 60;
    const len = type === 'break' ? 15 : type === 'lunch' ? 30 : 45;
    const n = periods.filter((p) => p.type === 'class').length + 1;
    const code = type === 'class' ? `P${n}` : type === 'break' ? (periods.some((p) => p.code === 'BRK') ? `BRK${periods.filter((p) => p.type === 'break').length + 1}` : 'BRK')
      : type === 'lunch' ? 'LUNCH' : type === 'assembly' ? 'ASM' : type === 'activity' ? `ACT${periods.filter((p) => p.type === 'activity').length + 1}` : `FREE${periods.filter((p) => p.type === 'free').length + 1}`;
    setPeriods([...periods, { id: tempId(), code, name: type === 'break' ? 'Short Break' : type === 'lunch' ? 'Lunch' : '', start: fromMin(start), end: fromMin(start + len), type }]);
    setDirty(true);
  };
  const toggleDay = (d: DayCode) => { setDays((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : ALL_DAYS.filter((x) => ds.includes(x) || x === d))); setDirty(true); };

  const save = async (confirm = false) => {
    setSaving(true); setServerError(''); setSaved('');
    try {
      const r = await savePeriodSettings({ scope, workingDays: days, periods: periods.map((p) => ({ ...p, id: p.id.startsWith('new_') ? '' : p.id })), revision, confirm });
      setImpact(null);
      setSaved(r.impact?.length
        ? `Saved. ${r.impact.length} published timetable${r.impact.length > 1 ? 's keep' : ' keeps'} the old periods until you update ${r.impact.length > 1 ? 'them' : 'it'} with Edit Current.`
        : 'Saved. New templates and edits use this bell schedule.');
      await load(scope);
      onSaved?.();
    } catch (e) {
      const err = e as ApiError;
      if (err.body?.needsConfirm) setImpact(err.body.impact || []);
      else setServerError(err.message);
    } finally { setSaving(false); }
  };

  if (loadError) return <TTError message={loadError} onRetry={() => load()} />;
  if (!data) return <TTLoading label="Loading Period Settings…" />;

  const scopeOptions = [{ value: '', label: 'Whole school' }, ...data.scopes.filter((s) => s.scope).map((s) => ({ value: s.scope, label: s.scope }))];
  const current = data.scopes.find((s) => s.scope === scope);
  const freeScopes = [...data.programmes, ...data.grades].filter((x) => !data.scopes.some((s) => s.scope === x));
  const totalTeaching = periods.filter((p) => p.type === 'class').length;

  return (
    <View style={{ gap: 14 }} testID="tt-period-settings">
      <TTCard style={{ gap: 14 }}>
        <TTSectionTitle icon="clock" title="Period Settings" subtitle="Working days, periods, breaks and lunch. Templates and the timetable grid are built from this."
          right={configured ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <View style={{ minWidth: 180 }}><TTSelect label="Bell schedule for" compact value={scope} onChange={(v) => { if (dirty) return; const s = data.scopes.find((x) => x.scope === v); if (s) { setScope(s.scope); setDays(s.workingDays); setPeriods(s.periods); setRevision(s.revision); } }} options={scopeOptions} disabled={dirty} /></View>
              {freeScopes.length > 0 && <TTButton variant="secondary" size="sm" icon="plus" label="Separate schedule" onPress={() => setAddScope(true)} disabled={dirty} />}
            </View>
          ) : null} />
        {!configured && (
          <TTBanner tone="info" title="Set up your bell schedule first">
            {data.suggestion
              ? `We started from the periods ${data.suggestion.usedBy} published class timetable${data.suggestion.usedBy > 1 ? 's' : ''} already use. Check them and save.`
              : 'Add your periods, breaks and lunch, then save. Uploads and templates need this.'}
          </TTBanner>
        )}
        {scope !== '' && <TTBanner tone="info" title={`Separate bell schedule for ${scope}`}>Classes in {scope} use this schedule; every other class uses the whole-school schedule.</TTBanner>}

        <View style={{ gap: 8 }}>
          <TTText variant="label">Working days</TTText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="none">
            {ALL_DAYS.map((d) => {
              const on = days.includes(d);
              return (
                <Pressable key={d} onPress={() => toggleDay(d)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={DAY_SHORT[d]} testID={`tt-day-toggle-${d}`}
                  style={{ minWidth: 56, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.primary : colors.borderColor, backgroundColor: on ? colors.primary : colors.cardDark }}>
                  <Text style={{ fontFamily: fonts.sans, fontWeight: '800', color: on ? colors.onPrimary : colors.textMuted }}>{DAY_SHORT[d]}</Text>
                </Pressable>
              );
            })}
          </View>
          {errors.days && <Text style={{ color: tones.error.fg, fontFamily: fonts.sans }}>{errors.days}</Text>}
        </View>

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <TTText variant="label">Periods ({totalTeaching} class period{totalTeaching === 1 ? '' : 's'} a day)</TTText>
          </View>
          {!isMobile && (
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 8 }}>
              {['#', 'Name (optional)', 'Start', 'End', 'Min', 'Type', ''].map((h, i) => (
                <Text key={h + i} style={[{ fontFamily: fonts.sans, fontSize: 12.5, fontWeight: '800', color: colors.textDim }, colWidth(i)]}>{h.toUpperCase()}</Text>
              ))}
            </View>
          )}
          {periods.map((p, i) => (
            <PeriodRow key={p.id} p={p} i={i} last={i === periods.length - 1} errors={errors} onEdit={edit} onMove={move}
              onDelete={() => { setPeriods(periods.filter((_, n) => n !== i)); setDirty(true); }} />
          ))}
          {errors.periods && <Text style={{ color: tones.error.fg, fontFamily: fonts.sans }}>{errors.periods}</Text>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            <TTButton size="sm" icon="plus" label="Add period" onPress={() => add('class')} testID="tt-add-period" />
            <TTButton size="sm" variant="secondary" icon="pause-circle" label="Add break" onPress={() => add('break')} />
            <TTButton size="sm" variant="secondary" icon="coffee" label="Add lunch" onPress={() => add('lunch')} />
            <TTButton size="sm" variant="secondary" icon="users" label="Add assembly" onPress={() => add('assembly')} />
            <TTButton size="sm" variant="secondary" icon="star" label="Add activity" onPress={() => add('activity')} />
          </View>
        </View>

        {!!serverError && <TTBanner tone="error" title="Not saved">{serverError}</TTBanner>}
        {!!saved && <TTBanner tone="success" title="Period Settings saved" testID="tt-periods-saved">{saved}</TTBanner>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end', alignItems: 'center' }}>
          {current && <TTText variant="small" style={{ flex: 1 }}>Last saved {fmtDateTime(current.updatedAt)}{current.updatedBy ? ` by ${current.updatedBy}` : ''}</TTText>}
          {scope !== '' && !dirty && (
            <TTButton variant="dangerOutline" size="sm" icon="trash-2" label="Remove this schedule" onPress={async () => {
              try { await deletePeriodScope(scope); setScope(''); await load(''); } catch (e: any) { setServerError(e.message); }
            }} />
          )}
          <TTButton variant="secondary" label="Undo changes" onPress={() => load(scope)} disabled={!dirty} />
          <TTButton icon="save" label="Save changes" onPress={() => save(false)} loading={saving} disabled={hasErrors || (!dirty && configured)} testID="tt-save-periods" />
        </View>
      </TTCard>

      <TTModal visible={!!impact} onClose={() => setImpact(null)} title="This changes periods published timetables use"
        footer={(<><TTButton variant="secondary" label="Cancel" onPress={() => setImpact(null)} /><TTButton icon="check" label="Save anyway" onPress={() => save(true)} loading={saving} testID="tt-confirm-periods" /></>)}>
        <TTText>Published timetables are not changed: they keep their current periods until you update each one with Edit Current. New templates and edits use the new schedule.</TTText>
        {(impact || []).map((x) => (
          <View key={x.versionId} style={{ padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderColor }}>
            <Text style={{ fontFamily: fonts.sans, fontWeight: '800', color: colors.textHeading }}>{`${x.grade} ${x.section}`.trim()}{x.status === 'scheduled' ? ' (scheduled)' : ''}</Text>
            <TTText variant="small">{x.problems.join('; ')}</TTText>
          </View>
        ))}
      </TTModal>

      <TTModal visible={addScope} onClose={() => setAddScope(false)} title="Separate bell schedule" subtitle="For a programme or grade whose day runs differently.">
        {freeScopes.map((s) => (
          <TTButton key={s} variant="secondary" label={s} onPress={() => {
            const base = data.scopes.find((x) => x.scope === '');
            setScope(s); setDays(base?.workingDays || days); setPeriods((base?.periods || periods).map((p) => ({ ...p, id: tempId() }))); setRevision(undefined); setDirty(true); setAddScope(false);
          }} />
        ))}
      </TTModal>
    </View>
  );
}

function colWidth(i: number): any {
  return [{ width: 80 }, { flex: 1, minWidth: 120 }, { width: 84 }, { width: 84 }, { width: 44 }, { width: 140 }, { width: 132 }][i];
}

function PeriodRow({ p, i, last, errors, onEdit, onMove, onDelete }: {
  p: PeriodDef; i: number; last: boolean; errors: Record<string, string>; onEdit: (i: number, patch: Partial<PeriodDef>) => void; onMove: (i: number, d: -1 | 1) => void; onDelete: () => void;
}) {
  const { colors } = useTheme();
  const tones = useTones();
  const { isMobile } = useTTLayout();
  const brk = p.type === 'break' || p.type === 'lunch';
  const input = (key: 'code' | 'name' | 'start' | 'end', label: string, style: any, placeholder?: string) => {
    const err = errors[`${i}.${key}`];
    return (
      <View style={style}>
        {isMobile && <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, fontWeight: '700', color: colors.textDim }}>{label}</Text>}
        <TextInput value={p[key]} onChangeText={(v) => onEdit(i, { [key]: v } as any)} placeholder={placeholder} placeholderTextColor={colors.textDim}
          accessibilityLabel={`${label}, row ${i + 1}`} testID={`tt-period-${i}-${key}`} maxLength={key === 'name' ? 40 : 12}
          style={[{ minHeight: 42, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: err ? 2 : 1, borderColor: err ? tones.error.fg : colors.borderColor, backgroundColor: colors.cardDark, color: colors.textMain, fontFamily: fonts.sans, fontSize: 15 },
            Platform.OS === 'web' && ({ outlineColor: colors.primary } as any)]} />
        {!!err && <Text style={{ color: tones.error.fg, fontSize: 12.5, fontFamily: fonts.sans }}>{err}</Text>}
      </View>
    );
  };
  const mins = durationMin(p);
  return (
    <View style={{ flexDirection: 'row', flexWrap: isMobile ? 'wrap' : 'nowrap', alignItems: isMobile ? 'flex-end' : 'flex-start', gap: 8, padding: 8, borderRadius: radius.sm, backgroundColor: brk ? colors.surfaceSubtle : 'transparent', borderWidth: isMobile ? 1 : 0, borderColor: colors.borderColor }}>
      {input('code', 'Period', isMobile ? { width: 90 } : colWidth(0), 'P1')}
      {input('name', 'Name', isMobile ? { flexGrow: 1, flexBasis: 160 } : colWidth(1), brk ? PERIOD_TYPE_LABEL[p.type] : 'Optional')}
      {input('start', 'Start', isMobile ? { width: 90 } : colWidth(2), '08:00')}
      {input('end', 'End', isMobile ? { width: 90 } : colWidth(3), '08:45')}
      {!isMobile && <Text style={[{ fontFamily: fonts.sans, color: colors.textMuted, paddingTop: 11 }, colWidth(4)]}>{mins ?? '–'}</Text>}
      <View style={isMobile ? { flexGrow: 1, flexBasis: 140 } : colWidth(5)}>
        <TTSelect label={`Type, row ${i + 1}`} compact value={p.type} onChange={(v) => onEdit(i, { type: v as PeriodType })} options={TYPES.map((t) => ({ value: t, label: PERIOD_TYPE_LABEL[t] }))} />
      </View>
      <View style={[{ flexDirection: 'row', gap: 4 }, isMobile ? {} : colWidth(6)]}>
        <TTIconButton icon="arrow-up" label={`Move ${p.code || 'row'} up`} onPress={() => onMove(i, -1)} disabled={i === 0} />
        <TTIconButton icon="arrow-down" label={`Move ${p.code || 'row'} down`} onPress={() => onMove(i, 1)} disabled={last} />
        <TTIconButton icon="trash-2" label={`Delete ${p.code || 'row'}`} tone="error" onPress={onDelete} testID={`tt-period-${i}-delete`} />
      </View>
    </View>
  );
}
