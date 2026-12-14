/**
 * One teacher's or one class's timetable: the live version (read-only), any
 * open draft or scheduled version, and the actions: Update Timetable (Import
 * File or Edit Current), Download Template, Version History. Editing happens
 * in a draft (DraftEditor); the live version stays until a publish succeeds.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { ManageOptions, Target, TargetState, Version } from '../types';
import { ApiError, discardDraft, downloadTemplate, fetchTarget, startDraft } from '../api';
import { STATUS_LABEL, fmtDate, fmtDateTime, initials } from '../utils';
import WeekGrid, { DayAgenda } from './WeekGrid';
import DraftEditor from './DraftEditor';
import VersionHistoryModal from './VersionHistoryModal';
import { TTBadge, TTBanner, TTButton, TTCard, TTEmpty, TTError, TTLoading, TTModal, TTSegmented, TTText, useTTLayout } from '../ui/TimetableUi';

export type WorkspaceMode = 'view' | 'edit' | 'update';

export default function TargetWorkspace({ target, options, initialMode = 'view', onBack, onUpload, onOpenPeriods, onChanged }: {
  target: Target; options: ManageOptions | null; initialMode?: WorkspaceMode;
  onBack: () => void; onUpload: (t: Target) => void; onOpenPeriods: () => void; onChanged: () => void;
}) {
  const { colors } = useTheme();
  const { isMobile, isDesktop } = useTTLayout();
  const [state, setState] = useState<TargetState | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Version | null>(null);
  const [editing, setEditing] = useState(false);
  const [chooser, setChooser] = useState(initialMode === 'update');
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState<{ message: string; needsPeriods?: boolean } | null>(null);
  const [success, setSuccess] = useState('');
  const [view, setView] = useState<'week' | 'day'>('week');

  const load = useCallback(async () => {
    setError('');
    try {
      const s = await fetchTarget(target);
      setState(s);
      return s;
    } catch (e: any) { setError(e.message); return null; }
  }, [target]);

  const edit = useCallback(async (from: 'live' | 'empty' = 'live') => {
    setBusy('edit'); setProblem(null);
    try {
      const r = await startDraft(target, from);
      setDraft(r.draft); setEditing(true);
    } catch (e) {
      const err = e as ApiError;
      setProblem({ message: err.message, needsPeriods: !!err.body?.needsPeriodSettings });
    } finally { setBusy(''); }
  }, [target]);

  // First load per target (and open the editor when asked).
  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch
    load().then((s) => {
      if (!alive || !s) return;
      if (initialMode === 'edit') {
        if (s.draft) { setDraft(s.draft); setEditing(true); } else edit('live');
      }
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first load per target
  }, [target]);

  const teacherName = (id: string | null) => (id ? options?.teachers.find((t) => t.id === id)?.name || null : null);

  if (error) return <View style={{ gap: 12 }}><BackLink onBack={onBack} /><TTError message={error} onRetry={load} /></View>;
  if (!state) return <TTLoading label="Loading timetable…" />;

  if (editing && draft) {
    return (
      <View style={{ gap: 12 }}>
        <BackLink onBack={() => { setEditing(false); load(); }} label={`Back to ${state.label}`} />
        <DraftEditor draft={draft} label={state.label} options={options} liveVersionNo={state.live?.versionNo ?? null} today={state.today}
          onReload={async () => { const s = await load(); if (s?.draft) setDraft(s.draft); else setEditing(false); }}
          onDone={async (published, message) => { setEditing(false); setDraft(null); if (message) setSuccess(message); await load(); if (published || message) onChanged(); }} />
      </View>
    );
  }

  const live = state.live;
  const isTeacher = state.kind === 'teacher';
  const derived = isTeacher && !live && state.fromClasses && state.fromClasses.count > 0;
  const shownEntries = live ? live.entries : derived ? state.fromClasses!.lessons.map((l) => ({ ...l, classLabel: `${l.grade} ${l.section}`.trim() })) : [];
  const periods = live ? live.periodDefs : state.schedule?.periods || [];
  const days = live ? live.workingDays : state.schedule?.workingDays || [];
  // Derived lessons use their own class's period ids; place them on the school schedule by time.
  const placed = derived ? shownEntries.map((e: any) => {
    const p = periods.find((x) => x.start === e.start && x.end === e.end) || periods.find((x) => x.code === e.periodCode);
    return p ? { ...e, periodId: p.id } : e;
  }) : shownEntries;
  const status = state.draft ? 'draft' : state.scheduled.length && !live ? 'scheduled' : live ? 'published' : derived ? 'from_classes' : 'not_created';

  return (
    <View style={{ gap: 14 }} testID="tt-workspace">
      <BackLink onBack={onBack} />
      {!!success && <TTBanner tone="success" title="Done" onDismiss={() => setSuccess('')} testID="tt-success">{success}</TTBanner>}
      <TTCard style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', flexGrow: 1, flexBasis: 280 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
            {isTeacher ? <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 17, color: colors.navActiveText }}>{initials(state.label)}</Text> : <Feather name="layers" size={24} color={colors.primary} />}
          </View>
          <View style={{ flex: 1 }}>
            <TTText variant="h2">{state.label}</TTText>
            <TTText variant="small">
              {isTeacher ? [state.teacher?.email, (state.teacher?.subjects || []).join(', ')].filter(Boolean).join(' · ') || 'Teacher timetable'
                : [state.classInfo?.programme ? `IB ${state.classInfo.programme}` : null, `${state.classInfo?.students ?? 0} students`, state.classInfo?.classTeacherEmail ? `Class teacher ${state.classInfo.classTeacherEmail}` : null].filter(Boolean).join(' · ')}
            </TTText>
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <TTBadge tone={status === 'published' ? 'success' : status === 'draft' ? 'warning' : status === 'not_created' ? 'neutral' : 'info'} label={STATUS_LABEL[status as keyof typeof STATUS_LABEL]} testID="tt-target-status" />
          <TTText variant="small">{live ? `Version ${live.versionNo} · updated ${fmtDateTime(live.publishedAt)}` : 'Nothing published yet'}</TTText>
          {live?.effectiveFrom && <TTText variant="small">Effective from {fmtDate(live.effectiveFrom)}</TTText>}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <TTButton icon="refresh-cw" label="Update timetable" onPress={() => setChooser(true)} testID="tt-update" />
          <TTButton variant="secondary" icon="clock" label="Version history" onPress={() => setHistory(true)} disabled={state.versions === 0} testID="tt-history-open" />
        </View>
      </TTCard>

      {state.draft && (
        <TTBanner tone="warning" title="An unpublished draft is open" testID="tt-open-draft"
          action={(<>
            <TTButton size="sm" icon="edit-3" label="Continue editing" onPress={() => { setDraft(state.draft); setEditing(true); }} testID="tt-continue-draft" />
            <TTButton size="sm" variant="secondary" icon="x" label="Discard draft" loading={busy === 'discard'} onPress={async () => {
              setBusy('discard');
              try { await discardDraft(state.draft!.id, state.draft!.revision); setSuccess('Draft discarded. The published timetable did not change.'); await load(); onChanged(); } catch (e: any) { setProblem({ message: e.message }); } finally { setBusy(''); }
            }} />
          </>)}>
          {`Saved ${fmtDateTime(state.draft.updatedAt)}${state.draft.updatedBy ? ` by ${state.draft.updatedBy}` : ''}${state.draft.sourceFileName ? ` · from ${state.draft.sourceFileName}` : ''}. Teachers, students and parents still see the published version.`}
        </TTBanner>
      )}
      {state.scheduled.map((s) => (
        <TTBanner key={s.id} tone="info" title={`Version ${s.versionNo} starts on ${fmtDate(s.effectiveFrom)}`}>Until then the current timetable stays live.</TTBanner>
      ))}
      {problem && (
        <TTBanner tone="error" title="Not done" onDismiss={() => setProblem(null)} action={problem.needsPeriods ? <TTButton size="sm" label="Open Period Settings" onPress={onOpenPeriods} /> : undefined}>{problem.message}</TTBanner>
      )}

      <View style={{ flexDirection: isDesktop ? 'row' : 'column', gap: 16, alignItems: isDesktop ? 'flex-start' : 'stretch' }}>
        <TTCard style={{ flex: 1, minWidth: 0, gap: 12 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <Feather name="calendar" size={19} color={colors.primary} />
            <TTText variant="h3" style={{ flex: 1 }}>{live ? `Weekly timetable · ${state.label}` : derived ? 'Lessons from the class timetables' : 'Weekly timetable'}</TTText>
            {!isMobile && placed.length > 0 && <TTSegmented label="Layout" value={view} onChange={setView} options={[{ key: 'week', label: 'Week' }, { key: 'day', label: 'Day' }]} />}
          </View>
          {derived && (
            <TTText variant="small">{`${state.label} has no teacher timetable of their own. These ${state.fromClasses!.count} lessons come from the published class timetables; teachers see exactly this. Start one with Update Timetable to manage it separately.`}</TTText>
          )}
          {placed.length === 0 ? (
            <TTEmpty icon="calendar" title={isTeacher ? 'No timetable for this teacher yet' : 'No timetable for this class yet'}
              action={(<>
                <TTButton icon="upload" label="Upload file" onPress={() => onUpload(target)} />
                <TTButton variant="secondary" icon="edit-3" label="Create in the grid" onPress={() => edit('empty')} loading={busy === 'edit'} testID="tt-create-grid" />
              </>)}>
              {state.schedule ? 'Upload the filled template, or fill the grid by hand. Nothing is published until you check and publish it.' : 'Set up Period Settings first: the grid and template come from your bell schedule.'}
            </TTEmpty>
          ) : isMobile || view === 'day' ? (
            <DayAgenda periods={periods} days={days} entries={placed} perspective={state.kind} teacherName={teacherName} />
          ) : (
            <WeekGrid periods={periods} days={days} entries={placed} perspective={state.kind} teacherName={teacherName} testID="tt-live-grid" />
          )}
        </TTCard>
        <View style={{ width: isDesktop ? 340 : undefined, gap: 14 }}>
          <TTCard style={{ gap: 4 }}>
            <TTText variant="h3" style={{ marginBottom: 6 }}>Timetable actions</TTText>
            <Action icon="upload" label="Upload / replace (import file)" onPress={() => onUpload(target)} />
            <Action icon="edit-3" label={state.draft ? 'Continue the open draft' : 'Edit current timetable'} onPress={() => (state.draft ? (setDraft(state.draft), setEditing(true)) : edit(live ? 'live' : derived ? 'live' : 'empty'))} testID="tt-action-edit" />
            <Action icon="download" label="Download template (.xlsx)" onPress={async () => { try { await downloadTemplate(target, 'xlsx'); } catch (e: any) { setProblem({ message: e.message, needsPeriods: !!e.body?.needsPeriodSettings }); } }} />
            <Action icon="clock" label="Manage periods" onPress={onOpenPeriods} />
          </TTCard>
          <TTCard style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Feather name="shield" size={18} color={colors.primary} />
              <TTText variant="h3">Synchronization check</TTText>
            </View>
            <TTText variant="small">
              {isTeacher ? 'Before publishing we check that every lesson matches the class timetable (class, subject, time) and that no teacher or room is booked twice.'
                : 'Before publishing we check teacher and room double-bookings across all classes, and that teachers who have their own timetable agree with this class.'}
            </TTText>
          </TTCard>
        </View>
      </View>

      <TTModal visible={chooser} onClose={() => setChooser(false)} title={`Update timetable · ${state.label}`} width={720} testID="tt-update-chooser"
        subtitle="Either way you get a draft to check. The published timetable stays live until the new one is published.">
        <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 12 }}>
          <Method icon="upload" title="Import file" body="Upload a new Excel/CSV file made from the template. It replaces the timetable after you review and publish it."
            onPress={() => { setChooser(false); onUpload(target); }} testID="tt-method-import" />
          <Method icon="edit-3" title="Edit current timetable" body="Change subjects, teachers, classes, rooms or session types directly in the grid."
            onPress={() => { setChooser(false); if (state.draft) { setDraft(state.draft); setEditing(true); } else edit(live || derived ? 'live' : 'empty'); }} testID="tt-method-edit" />
        </View>
      </TTModal>
      <VersionHistoryModal visible={history} target={target} label={state.label} options={options} hasDraft={!!state.draft}
        onClose={() => setHistory(false)} onRestored={(d) => { setHistory(false); setDraft(d); setEditing(true); }} />
    </View>
  );
}

function BackLink({ onBack, label = 'Back to timetables' }: { onBack: () => void; label?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onBack} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 40 }} testID="tt-back">
      <Feather name="arrow-left" size={18} color={colors.primary} />
      <Text style={{ fontFamily: fonts.sans, fontWeight: '700', fontSize: 15, color: colors.primary }}>{label}</Text>
    </Pressable>
  );
}

function Action({ icon, label, onPress, testID }: { icon: any; label: string; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID}
      style={(s: any) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderColor, marginBottom: 6 }, s.hovered && { borderColor: colors.primary, backgroundColor: colors.cardHover }]}>
      <Feather name={icon} size={18} color={colors.primary} />
      <Text style={{ flex: 1, fontFamily: fonts.sans, fontWeight: '700', fontSize: 15, color: colors.textHeading }}>{label}</Text>
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

function Method({ icon, title, body, onPress, testID }: { icon: any; title: string; body: string; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} accessibilityLabel={`${title}. ${body}`}
      style={(s: any) => [{ flex: 1, gap: 8, padding: 18, borderRadius: radius.md, borderWidth: 2, borderColor: s.hovered ? colors.primary : colors.borderColor, backgroundColor: s.hovered ? colors.navActiveBg : colors.cardDark }]}>
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={{ fontFamily: fonts.serif, fontWeight: '800', fontSize: 18, color: colors.textHeading }}>{title}</Text>
      <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.textMuted, lineHeight: 20 }}>{body}</Text>
    </Pressable>
  );
}
