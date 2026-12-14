/**
 * Teacher details → Classes & Subjects: the Home Class (homeroom) and the
 * Teaching Classes (other classes + subjects), each with its timetable status.
 * Add / change / remove teaching classes; change or remove the Home Class.
 * Removing a teaching class that has timetable periods explains the impact and
 * reassigns the periods or leaves them without a teacher (checked + published
 * in one step); nothing is deleted silently.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../../context/ThemeContext';
import { fonts, radius } from '../../../../theme';
import {
  TTBadge, TTBanner, TTButton, TTCard, TTEmpty, TTError, TTIconButton, TTLoading, TTModal, TTSectionTitle, TTSelect, TTText,
  TTSegmented, useTTLayout, useTones, type Tone,
} from '../../../../features/timetable/ui/TimetableUi';
import {
  AssignmentsError, TeacherAssignments, TeachingAssignment, RemovalImpact, addTeachingClass, changeTeachingSubject,
  endTeachingClassWithPeriods, fetchClassesWithTeachers, fetchRemovalImpact, fetchSubjects, fetchTeacherAssignments,
  removeTeachingClass, setHomeClassTeacher,
} from '../../../../features/teaching-classes/api';

const DAY: Record<string, string> = { MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun' };

export function timetableBadge(t: TeachingAssignment['timetable']): { tone: Tone; label: string; sub: string } {
  if (!t || t.status === 'none') return { tone: 'info', label: 'No periods yet', sub: 'Assign periods in Timetable' };
  if (t.status === 'scheduled') return { tone: 'success', label: 'Scheduled', sub: `${t.periodsPerWeek} period${t.periodsPerWeek === 1 ? '' : 's'} / week` };
  if (t.status === 'upcoming') return { tone: 'info', label: 'Starts soon', sub: `${t.upcomingPeriods} periods from ${t.upcomingFrom}` };
  return { tone: 'warning', label: 'In a draft', sub: `${t.draftPeriods} period${t.draftPeriods === 1 ? '' : 's'}, not published` };
}

export default function ClassAssignmentsPanel({ adminEmail, teacherId, onLoaded, onOpenTimetable }: {
  adminEmail: string; teacherId: string; onLoaded?: (d: TeacherAssignments) => void; onOpenTimetable?: (grade: string, section: string) => void;
}) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const [data, setData] = useState<TeacherAssignments | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<TeachingAssignment | null>(null);
  const [removing, setRemoving] = useState<TeachingAssignment | null>(null);
  const [homeModal, setHomeModal] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const d = await fetchTeacherAssignments(adminEmail, teacherId);
      setData(d);
      onLoaded?.(d);
    } catch (e: any) { setError(e.message); }
  }, [adminEmail, teacherId, onLoaded]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch
  useEffect(() => { load(); }, [load]);

  const done = (msg: string) => { setNotice(msg); load(); };

  if (error) return <TTError message={error} onRetry={load} />;
  if (!data) return <TTLoading label="Loading classes…" />;
  const inactive = ['archived', 'inactive', 'blocked'].includes(data.teacher.status);

  return (
    <View style={{ gap: 16 }} testID="teacher-class-assignments">
      {!!notice && <TTBanner tone="success" title="Saved" onDismiss={() => setNotice('')} testID="assignments-notice">{notice}</TTBanner>}
      {inactive && <TTBanner tone="warning" title={`This account is ${data.teacher.status}`}>Reactivate it before assigning classes. Existing assignments stay as they are.</TTBanner>}

      {/* Home Class */}
      <TTCard style={{ gap: 12 }}>
        <TTSectionTitle icon="home" title="Home Class" subtitle="The class this teacher is Class Teacher (homeroom) for: full class access — attendance, reports, sharing, class feed."
          right={<TTButton size="sm" variant="secondary" icon="edit-2" label={data.homeClasses.length ? 'Change' : 'Assign Home Class'} onPress={() => setHomeModal(true)} disabled={inactive} testID="home-class-change" />} />
        {data.homeClasses.length === 0 ? (
          <TTText variant="small">No Home Class. This teacher can still teach other classes below.</TTText>
        ) : data.homeClasses.map((h) => (
          <View key={h.label} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.sm, backgroundColor: colors.navActiveBg }}>
            <Feather name="home" size={20} color={colors.primary} />
            <View style={{ flex: 1, minWidth: 160 }}>
              <Text style={{ fontFamily: fonts.serif, fontSize: 18, fontWeight: '800', color: colors.textHeading }}>{h.label}</Text>
              <TTText variant="small">{h.studentCount} student{h.studentCount === 1 ? '' : 's'}</TTText>
            </View>
            <TTBadge tone={h.timetable.status === 'published' ? 'success' : h.timetable.status === 'none' ? 'info' : 'warning'}
              label={h.timetable.status === 'published' ? 'Timetable published' : h.timetable.status === 'none' ? 'No timetable yet' : h.timetable.status === 'upcoming' ? 'Timetable starts soon' : 'Timetable in a draft'} />
            {onOpenTimetable && <TTButton size="sm" variant="ghost" icon="calendar" label="View timetable" onPress={() => onOpenTimetable(h.grade, h.section)} />}
          </View>
        ))}
      </TTCard>

      {/* Teaching Classes */}
      <TTCard style={{ gap: 12 }}>
        <TTSectionTitle icon="book-open" title="Teaching Classes" subtitle="Other classes and subjects this teacher teaches. Gives subject-level access: roster, marks and progress for these subjects."
          right={<TTButton size="sm" icon="plus" label="Add Teaching Class" onPress={() => setAdding(true)} disabled={inactive} testID="add-teaching-class" />} />
        {data.teaching.length === 0 ? (
          <TTEmpty icon="book-open" title="No teaching classes yet">Add the classes and subjects this teacher teaches. Timetable periods are scheduled separately in Timetable.</TTEmpty>
        ) : (
          <View>
            {!isMobile && (
              <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle }}>
                {['Grade & Section', 'Subject', 'Timetable status', 'Actions'].map((h, i) => (
                  <Text key={h} style={[{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 13, color: colors.textDim }, COLS[i]]}>{h.toUpperCase()}</Text>
                ))}
              </View>
            )}
            {data.teaching.map((a) => {
              const b = timetableBadge(a.timetable);
              return (
                <View key={a.id} testID={`teaching-row-${a.label}-${a.subject}`}
                  style={{ flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center', gap: 8, padding: 12, borderBottomWidth: 1, borderColor: colors.borderColor }}>
                  <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, isMobile ? {} : COLS[0]]}>
                    <Feather name="layers" size={17} color={colors.primary} />
                    <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15.5, color: colors.textHeading }}>{a.label}</Text>
                    {a.archived && <TTBadge tone="neutral" label="Archived class" />}
                  </View>
                  <View style={isMobile ? {} : COLS[1]}>
                    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.tintBlue }}>
                      <Text style={{ fontFamily: fonts.sans, fontWeight: '700', color: colors.accentBlue }}>{a.subject}</Text>
                    </View>
                  </View>
                  <View style={[{ gap: 2 }, isMobile ? {} : COLS[2]]}>
                    <TTBadge tone={b.tone} label={b.label} icon={b.tone === 'success' ? 'check-circle' : b.tone === 'warning' ? 'clock' : 'info'} />
                    <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }}>{b.sub}</Text>
                  </View>
                  <View style={[{ flexDirection: 'row', gap: 6 }, isMobile ? {} : COLS[3]]}>
                    {onOpenTimetable && <TTIconButton icon="calendar" label={`View ${a.label} timetable`} onPress={() => onOpenTimetable(a.grade, a.section)} />}
                    <TTIconButton icon="edit-2" label={`Change subject for ${a.label}`} onPress={() => setEditing(a)} testID={`edit-${a.id}`} />
                    <TTIconButton icon="trash-2" tone="error" label={`Remove ${a.subject} in ${a.label}`} onPress={() => setRemoving(a)} testID={`remove-${a.id}`} />
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <TTBanner tone="info" title="Assigning is not scheduling">A teaching class shows up in the teacher&apos;s My Classes straight away. Its periods are added in Timetable; nothing is scheduled automatically.</TTBanner>
      </TTCard>

      <AddTeachingClassModal visible={adding} adminEmail={adminEmail} data={data} onClose={() => setAdding(false)}
        onDone={(msg) => { setAdding(false); done(msg); }} />
      <ChangeSubjectModal assignment={editing} adminEmail={adminEmail} teacherId={teacherId} onClose={() => setEditing(null)}
        onDone={(msg) => { setEditing(null); done(msg); }} />
      <RemoveAssignmentModal assignment={removing} adminEmail={adminEmail} teacherId={teacherId} teacherName={data.teacher.name}
        onClose={() => setRemoving(null)} onDone={(msg) => { setRemoving(null); done(msg); }} />
      <HomeClassModal visible={homeModal} adminEmail={adminEmail} data={data} onClose={() => setHomeModal(false)}
        onDone={(msg) => { setHomeModal(false); done(msg); }} />
    </View>
  );
}

const COLS: any[] = [{ flex: 1.4, minWidth: 160 }, { flex: 1.2, minWidth: 140 }, { flex: 1.4, minWidth: 160 }, { width: 150 }];

function Problem({ error }: { error: string }) {
  return error ? <TTBanner tone="error" title="Not saved">{error}</TTBanner> : null;
}

// ---------------------------------------------------------------- add
function AddTeachingClassModal({ visible, adminEmail, data, onClose, onDone }: {
  visible: boolean; adminEmail: string; data: TeacherAssignments; onClose: () => void; onDone: (msg: string) => void;
}) {
  const { colors } = useTheme();
  const [cls, setCls] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when opened
  useEffect(() => { if (visible) { setCls(''); setSubjects([]); setChosen([]); setError(''); } }, [visible]);
  useEffect(() => {
    if (!cls) return;
    const [grade, section] = cls.split('|');
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag for the fetch below
    setLoadingSubjects(true);
    fetchSubjects(adminEmail, grade, section)
      .then((r) => { if (alive) setSubjects(r.subjects); })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoadingSubjects(false); });
    return () => { alive = false; };
  }, [cls, adminEmail]);

  const taken = useMemo(() => new Set(data.teaching.filter((a) => `${a.grade}|${a.section}` === cls).map((a) => a.subject.toLowerCase())), [data, cls]);
  const options = data.classes.map((c) => ({ value: `${c.grade}|${c.section}`, label: c.label, sub: `${c.studentCount} students` }));
  const toggle = (s: string) => setChosen((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));
  const save = async () => {
    const [grade, section] = cls.split('|');
    setSaving(true); setError('');
    try {
      await addTeachingClass(adminEmail, data.teacher.id, { grade, section, subjects: chosen });
      onDone(`${data.teacher.name} now teaches ${chosen.join(', ')} in ${options.find((o) => o.value === cls)?.label}.`);
    } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  };

  return (
    <TTModal visible={visible} onClose={onClose} title="Add Teaching Class" subtitle={`For ${data.teacher.name}. Only this section, never the whole grade.`} testID="add-teaching-modal"
      footer={(<><TTButton variant="secondary" label="Cancel" onPress={onClose} /><TTButton icon="check" label="Add" onPress={save} loading={saving} disabled={!cls || !chosen.length} testID="add-teaching-save" /></>)}>
      <TTSelect label="Grade & Section *" value={cls} onChange={(v) => { setCls(v); setChosen([]); }} options={options} searchable placeholder="Choose the class" testID="add-teaching-class-select" />
      {cls && (
        <View style={{ gap: 8 }}>
          <TTText variant="label">Subjects *</TTText>
          {loadingSubjects ? <TTLoading label="Loading subjects…" /> : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {subjects.map((s) => {
                const already = taken.has(s.toLowerCase());
                const on = chosen.includes(s);
                return (
                  <Pressable key={s} onPress={() => !already && toggle(s)} disabled={already} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: already }}
                    testID={`subject-chip-${s}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1,
                      borderColor: on ? colors.primary : colors.borderColor, backgroundColor: on ? colors.primary : already ? colors.surfaceSubtle : colors.cardDark }}>
                    {on && <Feather name="check" size={14} color={colors.onPrimary} />}
                    <Text style={{ fontFamily: fonts.sans, fontWeight: '700', color: on ? colors.onPrimary : already ? colors.textDim : colors.textHeading }}>{s}{already ? ' (assigned)' : ''}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}
      <Problem error={error} />
    </TTModal>
  );
}

// ---------------------------------------------------------------- change subject
function ChangeSubjectModal({ assignment, adminEmail, teacherId, onClose, onDone }: {
  assignment: TeachingAssignment | null; adminEmail: string; teacherId: string; onClose: () => void; onDone: (msg: string) => void;
}) {
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!assignment) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when opened
    setSubject(assignment.subject); setError('');
    fetchSubjects(adminEmail, assignment.grade, assignment.section).then((r) => setSubjects(r.subjects)).catch((e) => setError(e.message));
  }, [assignment, adminEmail]);
  if (!assignment) return null;
  const hasPeriods = (assignment.timetable?.periodsPerWeek || 0) + (assignment.timetable?.draftPeriods || 0) + (assignment.timetable?.upcomingPeriods || 0) > 0;
  const save = async () => {
    setSaving(true); setError('');
    try {
      await changeTeachingSubject(adminEmail, teacherId, assignment.id, subject, assignment.revision);
      onDone(`${assignment.label}: subject changed to ${subject}.`);
    } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  };
  return (
    <TTModal visible onClose={onClose} title={`Change subject · ${assignment.label}`}
      footer={(<><TTButton variant="secondary" label="Cancel" onPress={onClose} /><TTButton icon="check" label="Save" onPress={save} loading={saving} disabled={hasPeriods || subject === assignment.subject} /></>)}>
      {hasPeriods ? (
        <TTBanner tone="warning" title="This subject has timetable periods">Change those periods in Timetable first, or remove this teaching class and add the new subject.</TTBanner>
      ) : (
        <TTSelect label="Subject" value={subject} onChange={setSubject} options={subjects.map((s) => ({ value: s, label: s }))} searchable />
      )}
      <Problem error={error} />
    </TTModal>
  );
}

// ---------------------------------------------------------------- remove
function RemoveAssignmentModal({ assignment, adminEmail, teacherId, teacherName, onClose, onDone }: {
  assignment: TeachingAssignment | null; adminEmail: string; teacherId: string; teacherName: string; onClose: () => void; onDone: (msg: string) => void;
}) {
  const { colors } = useTheme();
  const tones = useTones();
  const [impact, setImpact] = useState<RemovalImpact | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'reassign' | 'unassign'>('unassign');
  const [toTeacher, setToTeacher] = useState('');
  const [warnings, setWarnings] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!assignment) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset + load impact when opened
    setImpact(null); setError(''); setWarnings(null); setToTeacher('');
    fetchRemovalImpact(adminEmail, teacherId, assignment.id).then((r) => {
      setImpact(r);
      setMode(r.eligibleTeachers.length ? 'reassign' : 'unassign');
    }).catch((e) => setError(e.message));
  }, [assignment, adminEmail, teacherId]);
  if (!assignment) return null;

  const run = async (acknowledge = false) => {
    setBusy(true); setError('');
    try {
      if (!impact?.hasPeriods) {
        await removeTeachingClass(adminEmail, teacherId, assignment.id, assignment.revision);
        onDone(`${teacherName} no longer teaches ${assignment.subject} in ${assignment.label}.`);
      } else {
        const r = await endTeachingClassWithPeriods(adminEmail, assignment.id, {
          action: mode, toTeacherId: mode === 'reassign' ? toTeacher : undefined, revision: assignment.revision, acknowledgeWarnings: acknowledge,
        });
        const who = impact.eligibleTeachers.find((t) => t.id === toTeacher)?.name;
        onDone(mode === 'reassign'
          ? `${r.periodsChanged} period${r.periodsChanged === 1 ? '' : 's'} moved to ${who} and published. ${teacherName} no longer teaches ${assignment.subject} in ${assignment.label}.`
          : `${r.periodsChanged} period${r.periodsChanged === 1 ? '' : 's'} kept without a teacher and published. Assign a teacher to them in Timetable.`);
      }
    } catch (e) {
      const err = e as AssignmentsError;
      if (err.body?.needsAcknowledge) setWarnings((err.body.validation?.warnings || []).map((w: any) => w.message));
      else if (err.body?.validation?.errors?.length) setError(`${err.message} ${err.body.validation.errors.slice(0, 3).map((x: any) => x.message).join(' ')}`);
      else setError(err.message);
    } finally { setBusy(false); }
  };

  return (
    <TTModal visible onClose={onClose} title="Remove teaching assignment?" testID="remove-assignment-modal"
      footer={(<>
        <TTButton variant="secondary" label="Cancel" onPress={onClose} />
        {warnings ? <TTButton variant="danger" label="Confirm anyway" onPress={() => run(true)} loading={busy} testID="remove-confirm-anyway" />
          : <TTButton variant="danger" icon="trash-2" label={impact?.hasPeriods ? (mode === 'reassign' ? 'Reassign and remove' : 'Remove, keep periods') : 'Remove assignment'}
            onPress={() => run(false)} loading={busy} disabled={!impact || (impact.hasPeriods && mode === 'reassign' && !toTeacher)} testID="remove-confirm" />}
      </>)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderColor }}>
        <Feather name="layers" size={18} color={colors.primary} />
        <Text style={{ fontFamily: fonts.sans, fontWeight: '800', color: colors.textHeading, flex: 1 }}>{assignment.label}</Text>
        <Text style={{ fontFamily: fonts.sans, color: colors.textMuted }}>{assignment.subject}</Text>
      </View>
      {!impact && !error ? <TTLoading label="Checking what this affects…" /> : impact && (
        <View style={{ gap: 12 }}>
          <View style={{ padding: 12, borderRadius: radius.sm, backgroundColor: tones.error.bg, borderWidth: 1, borderColor: tones.error.border, gap: 4 }}>
            <Text style={{ fontFamily: fonts.sans, fontWeight: '800', color: tones.error.fg }}>This will affect:</Text>
            {impact.hasPeriods && <TTText variant="small">• {impact.periodsPerWeek} scheduled period{impact.periodsPerWeek === 1 ? '' : 's'} a week{impact.periods.length ? `: ${impact.periods.map((p) => `${DAY[p.day] || p.day} ${p.periodCode}${p.start ? ` ${p.start}` : ''}`).join(', ')}` : ''}</TTText>}
            {impact.accessLost.map((x) => <TTText key={x} variant="small">• {teacherName} loses {x}</TTText>)}
          </View>
          {impact.hasPeriods && (
            <View style={{ gap: 8 }}>
              <TTText variant="h3">What happens to the periods?</TTText>
              <TTSegmented label="Periods" value={mode} onChange={setMode}
                options={[...(impact.eligibleTeachers.length ? [{ key: 'reassign' as const, label: 'Reassign' }] : []), { key: 'unassign' as const, label: 'Leave without a teacher' }]} />
              {mode === 'reassign' ? (
                <TTSelect label="New teacher (assigned to this class and subject)" value={toTeacher} onChange={setToTeacher}
                  options={impact.eligibleTeachers.map((t) => ({ value: t.id, label: t.name }))} placeholder="Choose a teacher" testID="reassign-teacher" />
              ) : (
                <TTText variant="small">The periods stay in the timetable without a teacher until you choose one in Timetable.{impact.eligibleTeachers.length ? '' : ' No other teacher is assigned this class and subject yet; to reassign, add one first.'}</TTText>
              )}
              <TTText variant="small">The class timetable{impact.periodsPerWeek ? ' and the teachers’ own timetables' : ''} are checked for conflicts and published together with this change.</TTText>
            </View>
          )}
          {warnings && <TTBanner tone="warning" title="Check these warnings">{warnings.map((w) => `• ${w}`).join('\n')}</TTBanner>}
        </View>
      )}
      <Problem error={error} />
    </TTModal>
  );
}

// ---------------------------------------------------------------- home class
function HomeClassModal({ visible, adminEmail, data, onClose, onDone }: {
  visible: boolean; adminEmail: string; data: TeacherAssignments; onClose: () => void; onDone: (msg: string) => void;
}) {
  const [classes, setClasses] = useState<{ grade: string; section: string; label: string; classTeacherEmail: string | null; classTeacherName: string | null }[] | null>(null);
  const [cls, setCls] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset + load when opened
    setCls(''); setError('');
    fetchClassesWithTeachers(adminEmail).then((r) => setClasses(r.classes.map((c) => ({ ...c, label: `${c.grade} ${c.section}`.trim() })))).catch((e) => setError(e.message));
  }, [visible, adminEmail]);
  const me = data.teacher.email.toLowerCase();
  const target = classes?.find((c) => `${c.grade}|${c.section}` === cls) || null;
  const replaces = target?.classTeacherEmail && target.classTeacherEmail.toLowerCase() !== me ? (target.classTeacherName || target.classTeacherEmail) : null;

  const assign = async () => {
    if (!target) return;
    setBusy(true); setError('');
    try {
      await setHomeClassTeacher(adminEmail, target.grade, target.section, data.teacher.email, target.classTeacherEmail || null);
      onDone(`${data.teacher.name} is now the Home Class teacher of ${target.label}.${replaces ? ` ${replaces} no longer has homeroom access there.` : ''}`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = async (h: { grade: string; section: string; label: string }) => {
    setBusy(true); setError('');
    try {
      await setHomeClassTeacher(adminEmail, h.grade, h.section, null, data.teacher.email);
      onDone(`${data.teacher.name} is no longer the Home Class teacher of ${h.label}. Homeroom access ended.`);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <TTModal visible={visible} onClose={onClose} title="Home Class" subtitle="One teacher per class. Changing it ends the previous teacher's homeroom access."
      footer={(<><TTButton variant="secondary" label="Close" onPress={onClose} /><TTButton icon="check" label="Make Home Class" onPress={assign} loading={busy} disabled={!target} testID="home-class-save" /></>)}>
      {data.homeClasses.map((h) => (
        <View key={h.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TTText style={{ flex: 1 }}>Current: {h.label}</TTText>
          <TTButton size="sm" variant="dangerOutline" label="Remove" onPress={() => remove(h)} disabled={busy} />
        </View>
      ))}
      {!classes ? <TTLoading /> : (
        <TTSelect label="Make Home Class teacher of" value={cls} onChange={setCls} searchable placeholder="Choose a class" testID="home-class-select"
          options={classes.map((c) => ({ value: `${c.grade}|${c.section}`, label: c.label, sub: c.classTeacherEmail ? `Home Class teacher: ${c.classTeacherName || c.classTeacherEmail}` : 'No Home Class teacher' }))} />
      )}
      {replaces && <TTBanner tone="warning" title={`Replaces ${replaces}`}>{`${replaces} loses homeroom access (attendance, full reports, sharing) to ${target?.label} at once.`}</TTBanner>}
      <Problem error={error} />
    </TTModal>
  );
}
