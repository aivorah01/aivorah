/**
 * Timetable Management → Teaching Assignments: per class, the Home Class
 * teacher and who is assigned which subject (Teaching Classes), with periods a
 * week, plus lessons that have no teacher or a teacher not assigned there.
 * Assigning happens on the teacher's page (Teachers → Classes & Subjects).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import { fetchAssignmentsOverview, type AssignmentsOverviewClass } from '../api';
import { TTBadge, TTButton, TTCard, TTEmpty, TTError, TTLoading, TTSectionTitle, TTSelect, TTText, useTTLayout } from '../ui/TimetableUi';

export default function TeachingAssignmentsPanel({ onOpenClass, refreshKey }: { onOpenClass: (grade: string, section: string) => void; refreshKey: number }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const [rows, setRows] = useState<AssignmentsOverviewClass[] | null>(null);
  const [error, setError] = useState('');
  const [grade, setGrade] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setRows((await fetchAssignmentsOverview()).classes); } catch (e: any) { setError(e.message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch
  useEffect(() => { load(); }, [load, refreshKey]);
  const grades = useMemo(() => [...new Set((rows || []).map((r) => r.grade))], [rows]);

  if (error) return <TTError message={error} onRetry={load} />;
  if (!rows) return <TTLoading label="Loading teaching assignments…" />;
  const shown = rows.filter((r) => !grade || r.grade === grade);

  return (
    <View style={{ gap: 14 }} testID="tt-teaching-assignments">
      <TTCard style={{ gap: 12 }}>
        <TTSectionTitle icon="users" title="Teaching Assignments" subtitle="Who teaches what in each class. A teacher must be assigned a class and subject before their periods can be published."
          right={<View style={{ minWidth: 200 }}><TTSelect label="Grade" compact value={grade} onChange={setGrade} options={[{ value: '', label: 'All grades' }, ...grades.map((g) => ({ value: g, label: g }))]} /></View>} />
        <TTText variant="small">To add or remove a teaching class, open the teacher in Teachers → Classes &amp; Subjects.</TTText>
      </TTCard>
      {shown.length === 0 ? <TTEmpty icon="layers" title="No classes">Add grades and sections first.</TTEmpty> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {shown.map((c) => (
            <TTCard key={c.label} style={{ flexGrow: 1, flexBasis: isMobile ? '100%' as any : 420, gap: 10 }} testID={`tt-assign-class-${c.label}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Feather name="layers" size={18} color={colors.primary} />
                <Text style={{ flex: 1, fontFamily: fonts.serif, fontSize: 18, fontWeight: '800', color: colors.textHeading }}>{c.label}</Text>
                <TTBadge tone={c.published ? 'success' : 'neutral'} label={c.published ? `${c.periodsPerWeek} periods / week` : 'No timetable yet'} />
              </View>
              <Row icon="home" label="Home Class teacher" value={c.homeClassTeacher?.name || 'Not set'} ok={!!c.homeClassTeacher} />
              <Row icon="users" label="Teaching assignments" value={`${c.assignments.length} (${c.teachers} teacher${c.teachers === 1 ? '' : 's'})`} ok={c.assignments.length > 0} />
              {c.assignments.length > 0 && (
                <View style={{ gap: 4, padding: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle }}>
                  {c.assignments.map((a) => (
                    <View key={a.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <Text style={{ flex: 1, fontFamily: fonts.sans, fontWeight: '700', color: colors.textHeading }}>{a.subject}</Text>
                      <Text style={{ flex: 1, fontFamily: fonts.sans, color: colors.textMuted }}>{a.teacherName}</Text>
                      <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: a.periodsPerWeek ? colors.textMuted : colors.accentBlue }}>{a.periodsPerWeek ? `${a.periodsPerWeek}/week` : 'No periods yet'}</Text>
                    </View>
                  ))}
                </View>
              )}
              {(c.lessonsWithoutTeacher > 0 || c.lessonsNotAssigned > 0) && (
                <View style={{ gap: 2 }}>
                  {c.lessonsWithoutTeacher > 0 && <TTText variant="small">⚠ {c.lessonsWithoutTeacher} lesson{c.lessonsWithoutTeacher === 1 ? '' : 's'} without a teacher</TTText>}
                  {c.lessonsNotAssigned > 0 && <TTText variant="small">⚠ {c.lessonsNotAssigned} lesson{c.lessonsNotAssigned === 1 ? '' : 's'} with a teacher not assigned there</TTText>}
                </View>
              )}
              <View style={{ flexDirection: 'row' }}><TTButton size="sm" variant="secondary" icon="calendar" label="Open timetable" onPress={() => onOpenClass(c.grade, c.section)} /></View>
            </TTCard>
          ))}
        </View>
      )}
    </View>
  );
}

function Row({ icon, label, value, ok }: { icon: any; label: string; value: string; ok: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Feather name={icon} size={15} color={colors.textMuted} />
      <Text style={{ flex: 1, fontFamily: fonts.sans, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: fonts.sans, fontWeight: '700', color: colors.textHeading }}>{value}</Text>
      <Feather name={ok ? 'check-circle' : 'alert-circle'} size={15} color={ok ? colors.accentGreen : colors.accentOrange} />
    </View>
  );
}
