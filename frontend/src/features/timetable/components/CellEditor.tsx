/**
 * Edit one cell of a draft: session type, subject, teacher (class timetable)
 * or grade/section (teacher timetable), room and notes; or clear it. Options
 * come from the school's real teachers, classes, subjects and rooms. Changes
 * only go into the draft (the caller saves it).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Entry, ManageOptions, PeriodDef, SessionType, TimetableKind, Issue } from '../types';
import { DAY_LONG, SESSION_LABEL, classLabel } from '../utils';
import { TTModal, TTSelect, TTField, TTButton, TTBanner, TTText } from '../ui/TimetableUi';

const TYPES: SessionType[] = ['class', 'sports', 'library', 'activity', 'assembly', 'meeting', 'free'];

export default function CellEditor({ visible, kind, day, period, entries, options, issues, onApply, onClose, classOf }: {
  visible: boolean; kind: TimetableKind; day: string; period: PeriodDef | null; entries: Entry[]; options: ManageOptions | null;
  /** The class of a class timetable (for eligible teachers in empty cells). */
  classOf?: { grade: string; section: string } | null;
  issues: Issue[]; onApply: (entries: Entry[]) => void; onClose: () => void;
}) {
  const first = entries[0];
  const [type, setType] = useState<SessionType>(first?.type || 'class');
  const [subject, setSubject] = useState(first?.subject || '');
  const [teacherId, setTeacherId] = useState(first?.teacherId || '');
  const [cls, setCls] = useState(first ? `${first.grade}|${first.section}` : '');
  const [room, setRoom] = useState(first?.room || '');
  const [notes, setNotes] = useState(first?.notes || '');
  const [error, setError] = useState('');

  // Reset the form to the cell's lesson each time the editor opens.
  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- form reset on open
    setType(first?.type || 'class');
    setSubject(first?.subject || '');
    setTeacherId(first?.teacherId || '');
    setCls(first && first.grade ? `${first.grade}|${first.section}` : '');
    setRoom(first?.room || '');
    setNotes(first?.notes || '');
    setError('');
  }, [visible, first]);

  // Eligible teachers (assigned this class + subject, Teaching Classes) first; others are marked.
  const cellClass = classOf ? `${classOf.grade}|${classOf.section}` : entries[0] ? `${entries[0].grade}|${entries[0].section}` : '';
  const teacherOpts = useMemo(() => {
    const [g, s] = cellClass.split('|');
    const assigned = (options?.assignments || []).filter((a) => a.grade.toLowerCase() === (g || '').toLowerCase() && a.section.toLowerCase() === (s || '').toLowerCase());
    const eligible = (id: string) => assigned.some((a) => a.teacherId === id && a.subject.toLowerCase() === subject.trim().toLowerCase());
    const inClass = (id: string) => assigned.some((a) => a.teacherId === id);
    const list = (options?.teachers || []).map((t) => ({
      value: t.id, label: t.name, rank: eligible(t.id) ? 0 : inClass(t.id) ? 1 : 2,
      sub: eligible(t.id) ? `Eligible: assigned ${subject.trim()} in this class`
        : inClass(t.id) ? `Teaches ${assigned.filter((a) => a.teacherId === t.id).map((a) => a.subject).join(', ')} here; not ${subject.trim() || 'this subject'}`
          : (kind === 'class' && options?.assignments ? 'Not assigned to this class' : [t.email, (t.subjects || []).join(', ')].filter(Boolean).join(' · ')),
    })).sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
    return [{ value: '', label: 'No teacher' }, ...list.map(({ rank, ...o }) => o)];
  }, [options, cellClass, subject, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const classOpts = useMemo(() => (options?.classes || []).map((c) => ({ value: `${c.grade}|${c.section}`, label: c.label, sub: c.programme || undefined })), [options]);
  const subjectOpts = useMemo(() => {
    const own = teacherId ? (options?.teachers.find((t) => t.id === teacherId)?.subjects || []) : [];
    const all = [...new Set([...own, ...(options?.subjects || [])])];
    return all.map((s) => ({ value: s, label: s, sub: own.includes(s) ? 'Taught by this teacher' : undefined }));
  }, [options, teacherId]);
  const roomOpts = useMemo(() => [{ value: '', label: 'No room' }, ...(options?.rooms || []).map((r) => ({ value: r, label: r }))], [options]);

  if (!period) return null;
  const apply = () => {
    if (type === 'class' && !subject.trim()) { setError('Choose or type a subject.'); return; }
    if (kind === 'teacher' && ['class', 'sports', 'library', 'activity', 'assembly'].includes(type) && !cls) { setError('Choose the class (grade and section).'); return; }
    const [grade, section] = cls ? cls.split('|') : ['', ''];
    const next: Entry = {
      ...(first || {}),
      id: first?.id || '',
      day, periodId: period.id, periodCode: period.code, type,
      subject: subject.trim() || (type === 'free' ? '' : SESSION_LABEL[type]),
      teacherId: kind === 'class' ? (teacherId || null) : (first?.teacherId || null),
      grade: kind === 'teacher' ? grade : (first?.grade || ''),
      section: kind === 'teacher' ? section : (first?.section || ''),
      room: room.trim(), notes: notes.trim(),
    } as Entry;
    // Extra lessons in the same cell (a clash) are dropped when the cell is edited.
    onApply([next]);
  };

  return (
    <TTModal
      visible={visible}
      onClose={onClose}
      title={`${DAY_LONG[day] || day} · ${period.code}${period.start ? ` (${period.start}–${period.end})` : ''}`}
      subtitle="Changes go into the draft. Nothing is published until you press Publish."
      testID="tt-cell-editor"
      footer={(
        <>
          {entries.length > 0 && <TTButton variant="dangerOutline" icon="trash-2" label="Clear cell" onPress={() => onApply([])} testID="tt-cell-clear" />}
          <View style={{ flex: 1 }} />
          <TTButton variant="secondary" label="Cancel" onPress={onClose} />
          <TTButton icon="check" label="Apply" onPress={apply} testID="tt-cell-apply" />
        </>
      )}
    >
      {issues.map((i, n) => (
        <TTBanner key={n} tone={i.severity === 'error' ? 'error' : 'warning'} title={i.severity === 'error' ? 'Must fix' : 'Warning'}>{i.message}</TTBanner>
      ))}
      {entries.length > 1 && (
        <TTBanner tone="error" title={`${entries.length} lessons in this cell`}>
          {`${entries.map((e) => e.subject || SESSION_LABEL[e.type]).join(', ')}. Applying keeps only the lesson below.`}
        </TTBanner>
      )}
      <TTSelect label="Session type" value={type} onChange={(v) => setType(v as SessionType)} options={TYPES.map((t) => ({ value: t, label: SESSION_LABEL[t] }))} testID="tt-cell-type" />
      {kind === 'class' ? (
        <TTSelect label="Teacher" value={teacherId} onChange={setTeacherId} options={teacherOpts} searchable testID="tt-cell-teacher" />
      ) : (
        <TTSelect label="Class (grade and section)" value={cls} onChange={setCls} options={classOpts} searchable placeholder="Choose the class" testID="tt-cell-class" />
      )}
      {type !== 'free' && (
        <TTSelect label={type === 'class' ? 'Subject' : 'Name (optional)'} value={subject} onChange={setSubject} options={subjectOpts} searchable allowCustom placeholder={type === 'class' ? 'Choose a subject' : SESSION_LABEL[type]} testID="tt-cell-subject" />
      )}
      <TTSelect label="Room" value={room} onChange={setRoom} options={roomOpts} searchable allowCustom placeholder="No room" testID="tt-cell-room" />
      <TTField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="e.g. bring lab coats" />
      {kind === 'teacher' && cls && <TTText variant="small">This lesson must also be in {classLabel(...(cls.split('|') as [string, string]))}’s class timetable; the checks will tell you if it isn’t.</TTText>}
      {!!error && <TTBanner tone="error" title="Can't apply yet">{error}</TTBanner>}
    </TTModal>
  );
}
