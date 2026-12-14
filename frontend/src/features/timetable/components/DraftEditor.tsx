/**
 * Preview & Edit for one draft (class or teacher timetable). Click a cell to
 * change it; Save Draft keeps the changes (nobody else sees them); Validate
 * checks the whole school's schedule; Publish re-checks on the server and goes
 * live now or on a chosen date. The published timetable stays live until then.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import DatePicker from '../../../components/common/DatePicker';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { Entry, Issue, ManageOptions, PeriodDef, UploadIssue, Validation, Version } from '../types';
import { ApiError, discardDraft, publishDrafts, reconcileDraft, saveDraft, validateDrafts } from '../api';
import { fmtDate, fmtDateTime, issuesByEntry, classLabel } from '../utils';
import WeekGrid, { DayAgenda } from './WeekGrid';
import CellEditor from './CellEditor';
import ValidationPanel from './ValidationPanel';
import { TTBanner, TTButton, TTCard, TTModal, TTText, TTTabs, TTSegmented, TTBadge, useTTLayout, useTones } from '../ui/TimetableUi';

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0;
  return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
});

export interface RelatedDraft { draft: Version; label: string; changes: string[] }

export default function DraftEditor({ draft: initial, label, options, parseIssues, liveVersionNo, today, onDone, onReload }: {
  draft: Version;
  label: string;
  options: ManageOptions | null;
  parseIssues?: UploadIssue[];
  liveVersionNo?: number | null;
  today: string;
  /** published: true after a publish; false after the draft was discarded or closed. */
  onDone: (published: boolean, message?: string) => void;
  onReload: () => void;
}) {
  const { colors } = useTheme();
  const tones = useTones();
  const { isMobile, isDesktop } = useTTLayout();
  const [draft, setDraft] = useState<Version>(initial);
  const [entries, setEntries] = useState<Entry[]>(initial.entries);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [validatedRevision, setValidatedRevision] = useState<number | null>(null);
  const [cell, setCell] = useState<{ day: string; period: PeriodDef; list: Entry[] } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ message: string; stale?: boolean } | null>(null);
  const [notice, setNotice] = useState('');
  const [related, setRelated] = useState<RelatedDraft[]>([]);
  const [reconciling, setReconciling] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [when, setWhen] = useState<'now' | 'date'>(initial.effectiveFrom ? 'date' : 'now');
  const [date, setDate] = useState(initial.effectiveFrom || '');
  const [ackWarnings, setAckWarnings] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [mobileTab, setMobileTab] = useState<'grid' | 'checks'>('grid');
  const [view, setView] = useState<'week' | 'day'>('week');

  // A newer draft from the parent (reload, restore) replaces the local copy.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from prop
  useEffect(() => { setDraft(initial); setEntries(initial.entries); setDirty(false); }, [initial]);

  const issues = useMemo(() => issuesByEntry([...(validation?.errors || []), ...(validation?.warnings || [])].filter((i) => i.versionId === draft.id)), [validation, draft.id]);
  const teacherName = useCallback((id: string | null) => (id ? options?.teachers.find((t) => t.id === id)?.name || null : null), [options]);
  const days = draft.workingDays;
  const lessons = entries.filter((e) => e.type !== 'free').length;
  const stale = !!validation && (dirty || validatedRevision !== draft.revision);

  const fail = (e: unknown, fallback: string) => {
    const err = e as ApiError;
    if (err?.body?.validation) { setValidation(err.body.validation); setValidatedRevision(draft.revision); }
    setProblem({ message: err?.message || fallback, stale: !!err?.body?.stale || err?.status === 409 && /changed|published|discarded|newer/i.test(err.message) });
  };

  const save = async (fields: { effectiveFrom?: string | null } = {}): Promise<Version | null> => {
    setSaving(true); setProblem(null);
    try {
      const r = await saveDraft(draft.id, { revision: draft.revision, entries: dirty ? entries : undefined, ...fields });
      setDraft(r.draft); setEntries(r.draft.entries); setDirty(false);
      return r.draft;
    } catch (e) { fail(e, 'Could not save the draft'); return null; } finally { setSaving(false); }
  };

  const validate = async (current?: Version) => {
    const d = current || (dirty ? await save() : draft);
    if (!d) return null;
    setChecking(true); setProblem(null);
    try {
      const r = await validateDrafts([d.id, ...related.map((x) => x.draft.id)]);
      setValidation(r.validation); setValidatedRevision(d.revision);
      if (isMobile) setMobileTab('checks');
      return r.validation;
    } catch (e) { fail(e, 'Could not run the checks'); return null; } finally { setChecking(false); }
  };

  const reconcile = async () => {
    const d = dirty ? await save() : draft;
    if (!d) return;
    setReconciling(true); setProblem(null);
    try {
      const r = await reconcileDraft(d.id);
      const added = r.updated.map((u) => ({
        draft: u.draft, changes: u.changes,
        label: u.draft.kind === 'class' ? classLabel(u.draft.grade, u.draft.section) : (teacherName(u.draft.teacherId) || 'Teacher'),
      }));
      const merged = [...related.filter((x) => !added.some((a) => a.draft.id === x.draft.id)), ...added];
      setRelated(merged);
      setNotice(added.length ? `Updated ${added.length} matching draft${added.length > 1 ? 's' : ''}: ${added.map((a) => a.label).join(', ')}. They will be published together with this one.` : 'Nothing could be reconciled automatically. Fix the cells by hand.');
      setChecking(true);
      const v = await validateDrafts([d.id, ...merged.map((x) => x.draft.id)]);
      setValidation(v.validation); setValidatedRevision(d.revision);
    } catch (e) { fail(e, 'Could not reconcile'); } finally { setReconciling(false); setChecking(false); }
  };

  const openPublish = async () => {
    const d = dirty ? await save() : draft;
    if (!d) return;
    const v = await validate(d);
    if (!v) return;
    setAckWarnings(false);
    setConfirmPublish(true);
  };

  const doPublish = async () => {
    setPublishing(true); setProblem(null);
    try {
      const eff = when === 'date' ? date : null;
      let d = draft;
      if ((eff || null) !== (draft.effectiveFrom || null)) {
        const r = await saveDraft(draft.id, { revision: draft.revision, effectiveFrom: eff || '' });
        d = r.draft; setDraft(d);
      }
      const res = await publishDrafts([{ id: d.id, revision: d.revision }, ...related.map((x) => ({ id: x.draft.id, revision: x.draft.revision }))], ackWarnings);
      setConfirmPublish(false);
      const scheduled = res.published.some((p) => p.status === 'scheduled');
      onDone(true, scheduled ? `Scheduled: ${label} goes live on ${fmtDate(eff)}. The current timetable stays live until then.` : `${label} is published${related.length ? ` together with ${related.map((r) => r.label).join(', ')}` : ''}. Students, parents and teachers see it now.`);
    } catch (e) {
      const err = e as ApiError;
      if (err?.body?.validation) { setValidation(err.body.validation); setValidatedRevision(draft.revision); }
      if (err?.body?.needsAcknowledge) { setProblem({ message: 'Tick “I have reviewed the warnings” to publish.' }); }
      else { setConfirmPublish(false); fail(e, 'Could not publish'); }
    } finally { setPublishing(false); }
  };

  const discard = async () => {
    try {
      await discardDraft(draft.id, draft.revision);
      setConfirmDiscard(false);
      onDone(false, 'Draft discarded. The published timetable did not change.');
    } catch (e) { setConfirmDiscard(false); fail(e, 'Could not discard'); }
  };

  const applyCell = (list: Entry[]) => {
    if (!cell) return;
    const keep = entries.filter((e) => !(e.day === cell.day && e.periodId === cell.period.id));
    setEntries([...keep, ...list.map((e) => ({ ...e, id: e.id || uuid() }))]);
    setDirty(true);
    setCell(null);
  };

  const jump = (i: Issue) => {
    if (i.versionId !== draft.id) { setNotice(`That problem is in another timetable (${i.classLabel || i.teacherName || ''}). ${i.message}`); return; }
    setFocus(i.entryId);
    if (isMobile) setMobileTab('grid');
    const p = draft.periodDefs.find((x) => x.id === i.periodId);
    if (p) setCell({ day: i.day, period: p, list: entries.filter((e) => e.day === i.day && e.periodId === p.id) });
  };

  const errorsCount = validation?.errors.length || 0;
  const header = (
    <TTCard style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
      <Info icon={draft.source === 'upload' || draft.source === 'pdf' ? 'upload' : draft.source === 'restore' ? 'rotate-ccw' : 'edit-3'}
        title={draft.source === 'upload' || draft.source === 'pdf' ? 'Uploaded file' : draft.source === 'restore' ? 'Restored version' : 'Editing'}
        value={draft.sourceFileName || (draft.source === 'restore' ? 'Earlier version' : `Draft v${draft.versionNo}`)} />
      <Info icon={draft.kind === 'class' ? 'layers' : 'user'} title="Timetable for" value={`${draft.kind === 'class' ? 'Class' : 'Teacher'} · ${label}`} />
      <Info icon="grid" title="Lessons" value={`${lessons} in ${days.length} days`} />
      <Info icon="clock" title="Live now" value={liveVersionNo ? `Version ${liveVersionNo}` : 'Nothing published yet'} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TTBadge tone="warning" icon="eye-off" label="Not published" />
        {dirty && <TTBadge tone="info" label="Unsaved changes" />}
      </View>
    </TTCard>
  );

  const grid = (
    <TTCard style={{ gap: 12 }} padded>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <TTText variant="small" style={{ flex: 1, minWidth: 220 }}>Click any cell to change the subject, {draft.kind === 'class' ? 'teacher' : 'class'}, room or session type.</TTText>
        {!isMobile && <TTSegmented label="Layout" value={view} onChange={setView} options={[{ key: 'week', label: 'Week' }, { key: 'day', label: 'Day' }]} />}
      </View>
      {isMobile || view === 'day' ? (
        <DayAgenda periods={draft.periodDefs} days={days} entries={entries} perspective={draft.kind} teacherName={teacherName} issues={issues}
          onCellPress={(day, period, list) => setCell({ day, period, list })} />
      ) : (
        <WeekGrid periods={draft.periodDefs} days={days} entries={entries} perspective={draft.kind} teacherName={teacherName} issues={issues}
          focusEntryId={focus} onCellPress={(day, period, list) => setCell({ day, period, list })} testID="tt-draft-grid" />
      )}
      <Legend />
    </TTCard>
  );

  const side = (
    <View style={{ gap: 14 }}>
      <TTCard highlight style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Feather name="eye-off" size={18} color={colors.primary} />
          <TTText variant="h3">Not published yet</TTText>
        </View>
        <TTText variant="small">This draft is invisible to teachers, students and parents. {liveVersionNo ? 'The published timetable stays live until you publish.' : ''}</TTText>
        <TTText variant="small">Saved {fmtDateTime(draft.updatedAt)}{draft.updatedBy ? ` by ${draft.updatedBy}` : ''}</TTText>
      </TTCard>
      <ValidationPanel validation={validation} stale={stale} checking={checking} onValidate={() => validate()} onIssuePress={jump}
        onReconcile={reconcile} reconciling={reconciling} testID="tt-validation" />
      {related.length > 0 && (
        <TTCard style={{ gap: 8 }}>
          <TTText variant="h3">Published together</TTText>
          {related.map((r) => (
            <View key={r.draft.id} style={{ gap: 2 }}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: '700', color: colors.textHeading }}>{r.label}</Text>
              {r.changes.slice(0, 4).map((c) => <TTText key={c} variant="small">• {c}</TTText>)}
            </View>
          ))}
        </TTCard>
      )}
      {parseIssues && parseIssues.length > 0 && (
        <TTCard style={{ gap: 6 }}>
          <TTText variant="h3">From the uploaded file</TTText>
          {parseIssues.slice(0, 30).map((i, n) => (
            <View key={n} style={{ flexDirection: 'row', gap: 6 }}>
              <Feather name={i.severity === 'error' ? 'alert-octagon' : 'alert-triangle'} size={14} color={i.severity === 'error' ? tones.error.fg : tones.warning.fg} style={{ marginTop: 3 }} />
              <TTText variant="small" style={{ flex: 1 }}>{i.row ? `Row ${i.row}: ` : ''}{i.message}</TTText>
            </View>
          ))}
        </TTCard>
      )}
    </View>
  );

  return (
    <View style={{ gap: 14 }} testID="tt-draft-editor">
      {header}
      {problem && (
        <TTBanner tone="error" title={problem.stale ? 'Someone else changed this timetable' : 'Not done'} onDismiss={() => setProblem(null)}
          action={problem.stale ? <TTButton size="sm" variant="secondary" icon="refresh-cw" label="Reload the newest version" onPress={onReload} /> : undefined}>
          {problem.message}
        </TTBanner>
      )}
      {!!notice && <TTBanner tone="info" title="Note" onDismiss={() => setNotice('')}>{notice}</TTBanner>}
      {isMobile && (
        <TTTabs value={mobileTab} onChange={setMobileTab} tabs={[{ key: 'grid', label: 'Timetable', icon: 'grid' }, { key: 'checks', label: 'Checks', icon: 'shield', count: errorsCount }]} />
      )}
      {isDesktop ? (
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{grid}</View>
          <View style={{ width: 360 }}>{side}</View>
        </View>
      ) : isMobile ? (mobileTab === 'grid' ? grid : side) : (
        <View style={{ gap: 14 }}>{grid}{side}</View>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end', paddingVertical: 6 }}>
        <TTButton variant="ghost" icon="x" label="Discard draft" onPress={() => setConfirmDiscard(true)} testID="tt-discard" />
        <TTButton variant="secondary" icon="arrow-left" label="Close" onPress={() => onDone(false)} />
        <TTButton variant="secondary" icon="save" label="Save draft" onPress={() => save()} loading={saving} disabled={!dirty} testID="tt-save-draft" />
        <TTButton variant="secondary" icon="shield" label="Validate" onPress={() => validate()} loading={checking} testID="tt-validate-bottom" />
        <TTButton icon="upload-cloud" label="Publish" onPress={openPublish} disabled={saving || checking} testID="tt-publish" />
      </View>

      <CellEditor visible={!!cell} kind={draft.kind} classOf={draft.kind === 'class' ? { grade: draft.grade || '', section: draft.section || '' } : null} day={cell?.day || 'MON'} period={cell?.period || null} entries={cell?.list || []} options={options}
        issues={(cell?.list || []).flatMap((e) => issues.get(e.id) || [])} onApply={applyCell} onClose={() => setCell(null)} />

      <TTModal visible={confirmPublish} onClose={() => setConfirmPublish(false)} title={`Publish ${label}`} testID="tt-publish-modal"
        subtitle={related.length ? `Also publishes: ${related.map((r) => r.label).join(', ')} (all or nothing).` : undefined}
        footer={(
          <>
            <TTButton variant="secondary" label="Cancel" onPress={() => setConfirmPublish(false)} />
            <TTButton icon="upload-cloud" label={when === 'date' ? 'Schedule' : 'Publish now'} onPress={doPublish} loading={publishing}
              disabled={!validation?.ok || (when === 'date' && !date) || ((validation?.warnings.length || 0) > 0 && !ackWarnings)} testID="tt-publish-confirm" />
          </>
        )}>
        {validation && !validation.ok ? (
          <TTBanner tone="error" title={`${validation.errors.length} problem${validation.errors.length > 1 ? 's' : ''} must be fixed first`}>
            {validation.errors.slice(0, 5).map((i) => `• ${i.message}`).join('\n')}
          </TTBanner>
        ) : (
          <TTBanner tone="success" title="All checks passed">The server checks everything again at the moment you publish.</TTBanner>
        )}
        {(validation?.warnings.length || 0) > 0 && (
          <View style={{ gap: 6 }}>
            <TTBanner tone="warning" title={`${validation!.warnings.length} warning${validation!.warnings.length > 1 ? 's' : ''}`}>
              {validation!.warnings.slice(0, 5).map((i) => `• ${i.message}`).join('\n')}
            </TTBanner>
            <Pressable onPress={() => setAckWarnings((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: ackWarnings }} testID="tt-ack-warnings"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
              <View style={{ width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: colors.primary, backgroundColor: ackWarnings ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {ackWarnings && <Feather name="check" size={14} color={colors.onPrimary} />}
              </View>
              <TTText>I have reviewed the warnings</TTText>
            </Pressable>
          </View>
        )}
        <TTText variant="h3">When should it start?</TTText>
        <TTSegmented label="When" value={when} onChange={setWhen} options={[{ key: 'now', label: 'Now' }, { key: 'date', label: 'On a date' }]} />
        {when === 'date' && (
          <View style={{ gap: 6 }}>
            <DatePicker value={date} onChange={setDate} minDate={today} placeholder="Choose the first day" />
            <TTText variant="small">Until then the current timetable stays live. Teachers, students and parents are told when you publish.</TTText>
          </View>
        )}
        {problem && confirmPublish && <TTBanner tone="error" title="Not published">{problem.message}</TTBanner>}
      </TTModal>

      <TTModal visible={confirmDiscard} onClose={() => setConfirmDiscard(false)} title="Discard this draft?"
        footer={(<><TTButton variant="secondary" label="Keep editing" onPress={() => setConfirmDiscard(false)} /><TTButton variant="danger" icon="trash-2" label="Discard draft" onPress={discard} testID="tt-discard-confirm" /></>)}>
        <TTText>Your changes in this draft are thrown away. The published timetable does not change.</TTText>
      </TTModal>
    </View>
  );
}

function Info({ icon, title, value }: { icon: any; title: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 170, flexGrow: 1, flexBasis: 170 }}>
      <View style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={18} color={colors.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textDim, fontWeight: '700' }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 15, color: colors.textHeading, fontWeight: '700' }}>{value}</Text>
      </View>
    </View>
  );
}

function Legend() {
  const { colors } = useTheme();
  const tones = useTones();
  const item = (border: string, label: string, dashed = false) => (
    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 2, borderColor: border, borderStyle: dashed ? 'dashed' : 'solid' }} />
      <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }}>{label}</Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 4, borderTopWidth: 1, borderColor: colors.borderColor, marginTop: 4 }}>
      {item(tones.error.fg, 'Must fix')}
      {item(tones.warning.fg, 'Warning')}
      {item(colors.borderColor, 'Empty period', true)}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 16, height: 16, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle }} />
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }}>Break / lunch</Text>
      </View>
    </View>
  );
}

