/**
 * Timetables in the Student, Parent and Teacher portals. Only the published,
 * effective version is ever shown (drafts and scheduled versions stay hidden).
 *
 *   ClassTimetableView   student: own class; parent: a linked child (selector
 *                        when there are several)
 *   TeacherTimetableView teacher: own week (teaching / free / break / lunch /
 *                        meeting / activity look different) + homeroom classes
 *
 * Desktop/tablet: the weekly grid with today highlighted. Phones: a day view
 * with a Day / Week switch. A missing timetable is an empty state, never an error.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { Entry, LinkedChild, PeriodDef, PortalClassView, PortalTeacherView } from '../types';
import { fetchChildren, fetchClassView, fetchMyTeacherView, ApiError } from '../api';
import { fmtDate, fmtDateTime, toLegacyTimetable } from '../utils';
import { downloadTimetablePdf } from '../../../screens/shared/timetable/utils/timetablePdf';
import { saveSlot, fetchSchoolTeachers, type SchoolTeacher } from '../../../screens/shared/timetable/services/timetableApi';
import WeekGrid, { DayAgenda } from './WeekGrid';
import {
  TT_SCOPE, TTBanner, TTButton, TTCard, TTEmpty, TTError, TTField, TTLoading, TTModal, TTSegmented, TTSelect, TTTabs, TTText,
  useTTFocusStyles, useTTLayout,
} from '../ui/TimetableUi';

type Layout = 'day' | 'week';

// fn must be memoised by the caller (useCallback): a new fn reloads.
function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await fn()); } catch (e: any) { setError(e?.message || 'Could not load the timetable'); } finally { setLoading(false); }
  }, [fn]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { data, error, loading, reload: load };
}

/** Grid on wide screens; Day view (with a Week option) on phones. */
export function PortalGrid({ periods, days, entries, perspective, onCellPress, testID }: {
  periods: PeriodDef[]; days: string[]; entries: Entry[]; perspective: 'class' | 'teacher';
  onCellPress?: (day: string, period: PeriodDef, list: Entry[]) => void; testID?: string;
}) {
  const { isMobile } = useTTLayout();
  const [layout, setLayout] = useState<Layout>(isMobile ? 'day' : 'week');
  // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the screen size
  useEffect(() => { setLayout(isMobile ? 'day' : 'week'); }, [isMobile]);
  return (
    <View style={{ gap: 12 }} testID={testID}>
      <TTSegmented label="Timetable layout" value={layout} onChange={setLayout} options={[{ key: 'day', label: 'Day' }, { key: 'week', label: 'Week' }]} />
      {layout === 'day'
        ? <DayAgenda periods={periods} days={days} entries={entries} perspective={perspective} onCellPress={onCellPress} />
        : <WeekGrid periods={periods} days={days} entries={entries} perspective={perspective} onCellPress={onCellPress} />}
    </View>
  );
}

async function printPdf(title: string, label: string, school: string | undefined, periods: PeriodDef[], days: string[], entries: Entry[]) {
  await downloadTimetablePdf({
    tt: toLegacyTimetable(title, periods, days, entries) as any,
    classLabel: label, schoolName: school || 'Aivorah', studentSubtitle: title,
  });
}

// ------------------------------------------------------------ student / parent
export function ClassTimetableView({ role, school, onAddChild }: { role: 'student' | 'parent'; school?: string; onAddChild?: () => void }) {
  useTTFocusStyles();
  const [children, setChildren] = useState<LinkedChild[] | null>(role === 'parent' ? null : []);
  const [childId, setChildId] = useState('');
  const [childError, setChildError] = useState('');
  const loadKids = useCallback(async () => {
    if (role !== 'parent') return;
    setChildError('');
    try {
      const kids = await fetchChildren();
      setChildren(kids);
      setChildId((cur) => (kids.some((k) => k.id === cur) ? cur : kids[0]?.id || ''));
    } catch (e: any) { setChildError(e.message); }
  }, [role]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- load linked children once
  useEffect(() => { loadKids(); }, [loadKids]);

  const ready = role === 'student' || (children !== null && (children.length === 0 || !!childId));
  const noKids = role === 'parent' && children?.length === 0;
  const fetchView = useCallback(
    () => (ready && !noKids ? fetchClassView(role === 'parent' ? { childId, as: 'parent' } : {}) : Promise.resolve(null)),
    [ready, noKids, role, childId],
  );
  const { data, error, loading, reload } = useLoad<PortalClassView | null>(fetchView);
  const [downloading, setDownloading] = useState(false);

  if (childError) return <TTError message={childError} onRetry={loadKids} />;
  if (role === 'parent' && children === null) return <TTLoading />;
  if (role === 'parent' && children!.length === 0) {
    return (
      <TTEmpty icon="users" title="No child linked yet" testID="timetable-parent-no-child"
        action={onAddChild ? <TTButton icon="plus" label="Add child" onPress={onAddChild} /> : undefined}>
        Link your child to see their class timetable.
      </TTEmpty>
    );
  }

  const child = children?.find((k) => k.id === childId);
  return (
    <View style={{ gap: 14 }} {...TT_SCOPE} testID="tt-portal-class">
      {role === 'parent' && children!.length > 1 && (
        <View style={{ maxWidth: 360 }}>
          <TTSelect label="Child" value={childId} onChange={setChildId} testID="tt-child-select"
            options={children!.map((k) => ({ value: k.id, label: k.name, sub: k.label || 'No class yet' }))} />
        </View>
      )}
      {error ? <TTError message={error} onRetry={reload} /> : loading && !data ? <TTLoading label="Loading the timetable…" /> : !data ? null : data.empty ? (
        <TTEmpty icon="calendar" testID="tt-portal-empty"
          title={data.reason === 'no_class' ? `${role === 'parent' ? `${child?.name || 'Your child'} is` : 'You are'} not in a class yet` : 'No timetable published yet'}>
          {data.reason === 'no_class'
            ? 'The school adds students to a grade and section; the timetable appears after that.'
            : `${data.label || 'This class'}'s timetable appears here when the school publishes it.${data.upcoming ? ` A new timetable starts on ${fmtDate(data.upcoming.effectiveFrom)}.` : ''}`}
        </TTEmpty>
      ) : (
        <TTCard style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <TTText variant="h2">{role === 'parent' && data.child ? `${data.child.name} · ${data.label}` : `${data.label} timetable`}</TTText>
              <TTText variant="small">Updated {fmtDateTime(data.version?.publishedAt)}{data.version?.effectiveFrom ? ` · since ${fmtDate(data.version.effectiveFrom)}` : ''}</TTText>
            </View>
            {Platform.OS === 'web' && (
              <TTButton variant="secondary" icon="download" label="Download PDF" loading={downloading}
                onPress={async () => { setDownloading(true); try { await printPdf(`${data.label} Timetable`, data.label || '', school, data.periodDefs!, data.workingDays!, data.entries!); } finally { setDownloading(false); } }} />
            )}
          </View>
          {data.upcoming && <TTBanner tone="info" title={`New timetable from ${fmtDate(data.upcoming.effectiveFrom)}`}>This one stays in use until then.</TTBanner>}
          <PortalGrid periods={data.periodDefs!} days={data.workingDays!} entries={data.entries!} perspective="class" testID="tt-portal-grid" />
        </TTCard>
      )}
    </View>
  );
}

// ------------------------------------------------------------------ teacher
export function TeacherTimetableView({ school }: { school?: string }) {
  useTTFocusStyles();
  const [tab, setTab] = useState('mine');
  const mine = useLoad<PortalTeacherView>(fetchMyTeacherView);
  const homerooms = mine.data?.homerooms || [];
  const tabs = [{ key: 'mine', label: 'My Timetable', icon: 'user' as const }, ...homerooms.map((h) => ({ key: `${h.grade}|${h.section}`, label: `Homeroom ${h.label}`, icon: 'home' as const }))];
  const [downloading, setDownloading] = useState(false);

  return (
    <View style={{ gap: 14 }} {...TT_SCOPE} testID="tt-portal-teacher">
      {homerooms.length > 0 && <TTTabs tabs={tabs} value={tab} onChange={setTab} testIDPrefix="tt-teacher-tab" />}
      {tab === 'mine' ? (
        mine.error ? <TTError message={mine.error} onRetry={mine.reload} /> : mine.loading && !mine.data ? <TTLoading label="Loading your timetable…" /> : !mine.data ? null : mine.data.empty ? (
          <TTEmpty icon="calendar" title="No lessons in your timetable yet" testID="tt-teacher-empty">
            Your timetable appears when the school publishes a timetable with your lessons.
          </TTEmpty>
        ) : (
          <TTCard style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 200 }}>
                <TTText variant="h2">My Timetable</TTText>
                <TTText variant="small">
                  {mine.data.source === 'teacher' ? 'Your published teacher timetable' : 'Your lessons from the published class timetables'}
                  {mine.data.version?.publishedAt ? ` · updated ${fmtDateTime(mine.data.version.publishedAt)}` : ''}
                </TTText>
              </View>
              {Platform.OS === 'web' && (
                <TTButton variant="secondary" icon="download" label="Download PDF" loading={downloading}
                  onPress={async () => { setDownloading(true); try { await printPdf(`${mine.data!.teacherName || 'My'} Timetable`, 'My Timetable', school, mine.data!.periodDefs, mine.data!.workingDays, mine.data!.entries); } finally { setDownloading(false); } }} />
              )}
            </View>
            {mine.data.clashes.length > 0 && (
              <TTBanner tone="warning" title="You are in two classes at once">
                {`${mine.data.clashes.map((c) => `${c.day} ${c.periodCode} (${c.classes.join(', ')})`).join('; ')}. Ask your school admin to fix the timetable.`}
              </TTBanner>
            )}
            <PortalGrid periods={mine.data.periodDefs} days={mine.data.workingDays} entries={mine.data.entries} perspective="teacher" testID="tt-teacher-grid" />
          </TTCard>
        )
      ) : (
        <HomeroomTimetable key={tab} grade={tab.split('|')[0]} section={tab.split('|')[1] || ''} />
      )}
    </View>
  );
}

/**
 * The homeroom class's published timetable. Homeroom teachers keep their
 * existing right to change a period (subject, room, teacher): the change is
 * published as a new, conflict-checked version, and refused while the school
 * admin has a draft open for the class.
 */
function HomeroomTimetable({ grade, section }: { grade: string; section: string }) {
  const fetchView = useCallback(() => fetchClassView({ grade, section }), [grade, section]);
  const view = useLoad<PortalClassView>(fetchView);
  const [cell, setCell] = useState<{ day: string; period: PeriodDef; entry: Entry | null } | null>(null);
  const [teachers, setTeachers] = useState<SchoolTeacher[]>([]);
  const [subject, setSubject] = useState('');
  const [room, setRoom] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => { fetchSchoolTeachers().then(setTeachers).catch(() => {}); }, []);
  const teacherOpts = useMemo(() => [{ value: '', label: 'No teacher' }, ...teachers.map((t) => ({ value: t.id, label: t.name }))], [teachers]);

  const open = (day: string, period: PeriodDef, list: Entry[]) => {
    const e = list[0] || null;
    setCell({ day, period, entry: e });
    setSubject(e?.subject || ''); setRoom(e?.room || ''); setTeacherId(e?.teacherId || ''); setProblem('');
  };
  const save = async (clear = false) => {
    if (!cell) return;
    setSaving(true); setProblem('');
    try {
      await saveSlot({ grade, section, day: cell.day, periodCode: cell.period.code, subject: clear ? '' : subject.trim(), room: room.trim(), teacherId: teacherId || null });
      setCell(null);
      setSaved(clear ? 'Period cleared and published.' : 'Change published. Students and parents see it now.');
      view.reload();
    } catch (e: any) {
      setProblem((e as ApiError)?.message || e?.message || 'Could not save');
    } finally { setSaving(false); }
  };

  const d = view.data;
  if (view.error) return <TTError message={view.error} onRetry={view.reload} />;
  if (!d) return <TTLoading />;
  if (d.empty) return <TTEmpty icon="calendar" title="No timetable published for your homeroom yet">The school admin publishes class timetables in Timetable Management.</TTEmpty>;
  return (
    <TTCard style={{ gap: 12 }}>
      <TTText variant="h2">{d.label} timetable</TTText>
      <TTText variant="small">As homeroom teacher you can change a period; it is checked for clashes and published at once.</TTText>
      {!!saved && <TTBanner tone="success" title="Saved" onDismiss={() => setSaved('')}>{saved}</TTBanner>}
      <PortalGrid periods={d.periodDefs!} days={d.workingDays!} entries={d.entries!} perspective="class" onCellPress={open} testID="tt-homeroom-grid" />
      <TTModal visible={!!cell} onClose={() => setCell(null)} title={`${cell?.day || ''} · ${cell?.period.code || ''}`} subtitle={`${d.label} · ${cell?.period.start || ''}–${cell?.period.end || ''}`}
        footer={(<>
          {cell?.entry && <TTButton variant="dangerOutline" icon="trash-2" label="Clear period" onPress={() => save(true)} loading={saving} />}
          <TTButton variant="secondary" label="Cancel" onPress={() => setCell(null)} />
          <TTButton icon="check" label="Publish change" onPress={() => save(false)} loading={saving} disabled={!subject.trim()} />
        </>)}>
        <TTField label="Subject" value={subject} onChangeText={setSubject} placeholder="e.g. Mathematics" />
        <TTSelect label="Teacher" value={teacherId} onChange={setTeacherId} options={teacherOpts} searchable />
        <TTField label="Room" value={room} onChangeText={setRoom} placeholder="e.g. R-101" />
        {!!problem && <TTBanner tone="error" title="Not saved">{problem}</TTBanner>}
      </TTModal>
    </TTCard>
  );
}

