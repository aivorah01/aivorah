/**
 * School Admin → Teachers → a teacher's details.
 *   Classes & Subjects  Home Class + Teaching Classes with timetable status
 *                       (features/teaching-classes, school-admin service)
 *   Subject profile     what the teacher can teach (curriculum / grade /
 *                       subjects); grants no class access by itself
 *   Timetable           opens the teacher's timetable in Timetable Management
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { useAuth } from '../../../context/AuthContext';
import { fonts } from '../../../theme';
import { useToast } from '../../../components/common/Toast';
import { useEditTeacherState, EditTeacherParam } from './hooks/useEditTeacherState';
import TeachingEntriesEditor from './components/TeachingEntriesEditor';
import ClassAssignmentsPanel from './components/ClassAssignmentsPanel';
import type { TeacherAssignments } from '../../../features/teaching-classes/api';
import {
  TT_SCOPE, TTBadge, TTBanner, TTButton, TTCard, TTChip, TTTabs, TTText, useTTFocusStyles, useTTLayout,
} from '../../../features/timetable/ui/TimetableUi';

type Tab = 'classes' | 'profile' | 'timetable';
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

export default function SchoolAdminEditTeacherScreen({ navigation, route }: any) {
  useTTFocusStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { isMobile, isTV } = useTTLayout();
  const { showToast, ToastComponent } = useToast();
  const teacher: EditTeacherParam | undefined = route?.params?.teacher;
  const [tab, setTab] = useState<Tab>(route?.params?.tab === 'profile' ? 'profile' : 'classes');
  const [details, setDetails] = useState<TeacherAssignments | null>(null);

  const goToTeachers = useCallback(() => navigation?.navigate?.('SchoolAdminTeachers'), [navigation]);
  const onSaved = useCallback((teacherName: string) => {
    showToast({ title: 'Subject profile saved', subtitle: `${teacherName}'s subjects were saved.`, type: 'success' });
  }, [showToast]);
  const { entries, setEntries, openDropdown, setOpenDropdown, saving, formError, schoolCurriculumBase, canSubmit, save } =
    useEditTeacherState(teacher, user?.email, onSaved);

  useEffect(() => { if (!teacher) goToTeachers(); }, [teacher, goToTeachers]);
  const onLoaded = useCallback((d: TeacherAssignments) => setDetails(d), []);
  const openTimetable = useCallback((params: { grade?: string; section?: string; teacherId?: string }) => navigation?.navigate?.('Timetable', params), [navigation]);
  const subjects = useMemo(() => [...new Set([...(details?.teaching || []).map((a) => a.subject), ...(details?.teacher.profileSubjects || [])])], [details]);

  if (!teacher) return null;
  const status = details?.teacher.status || 'active';

  return (
    <ScreenLayout>
      <View style={{ flex: 1, backgroundColor: colors.bgDark }} {...TT_SCOPE}>
        <Header title="Teacher details" subtitle="Home Class, teaching classes and subjects" onMenuPress={() => navigation?.openDrawer?.()} />
        <ScrollView contentContainerStyle={{ padding: isMobile ? 12 : isTV ? 32 : 24, paddingBottom: 60, gap: 16, width: '100%', maxWidth: 1400, alignSelf: 'center' }}>
          <TTButton variant="ghost" icon="arrow-left" label="Back to teachers" onPress={goToTeachers} style={{ alignSelf: 'flex-start' }} />

          <TTCard style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 }} testID="teacher-header">
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.serif, fontSize: 22, fontWeight: '800', color: colors.navActiveText }}>{initials(teacher.name)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 220, gap: 6 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <TTText variant="h1">{teacher.name}</TTText>
                <TTBadge tone={status === 'active' ? 'success' : status === 'invited' ? 'warning' : 'neutral'} label={status.charAt(0).toUpperCase() + status.slice(1)} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name="mail" size={15} color={colors.textMuted} />
                <TTText variant="small">{teacher.email}</TTText>
              </View>
              {subjects.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{subjects.slice(0, 8).map((s) => <TTChip key={s} label={s} />)}</View>}
            </View>
            {details && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
                <Fact icon="home" label="Home Class" value={details.homeClasses.map((h) => h.label).join(', ') || 'None'} />
                <Fact icon="book-open" label="Teaching classes" value={String(new Set(details.teaching.map((a) => a.label)).size)} />
                {details.academicYear ? <Fact icon="calendar" label="Academic year" value={details.academicYear} /> : null}
              </View>
            )}
          </TTCard>

          <TTTabs value={tab} onChange={setTab} testIDPrefix="teacher-tab" tabs={[
            { key: 'classes', label: 'Classes & Subjects', icon: 'layers' },
            { key: 'profile', label: 'Subject profile', icon: 'user' },
            { key: 'timetable', label: 'Timetable', icon: 'calendar' },
          ]} />

          {tab === 'classes' && user?.email && (
            <ClassAssignmentsPanel adminEmail={user.email} teacherId={teacher.id} onLoaded={onLoaded}
              onOpenTimetable={(grade, section) => openTimetable({ grade, section })} />
          )}

          {tab === 'profile' && (
            <TTCard style={[{ gap: 12 }, openDropdown ? { zIndex: 30 } : null]}>
              <TTText variant="h2">Subject profile</TTText>
              <TTText variant="small">What this teacher can teach, per curriculum and grade. It suggests subjects but gives no class access: classes come from the Home Class and Teaching Classes.</TTText>
              <TeachingEntriesEditor entries={entries} onChange={setEntries} schoolCurriculumBase={schoolCurriculumBase} colors={colors}
                openDropdown={openDropdown} setOpenDropdown={setOpenDropdown} />
              {!!formError && <TTBanner tone="error" title="Not saved">{formError}</TTBanner>}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <TTButton icon="save" label="Save subject profile" onPress={save} loading={saving} disabled={!canSubmit} testID="save-profile-subjects" />
              </View>
            </TTCard>
          )}

          {tab === 'timetable' && (
            <TTCard style={{ gap: 12 }}>
              <TTText variant="h2">Timetable</TTText>
              <TTText variant="small">The teacher&apos;s weekly timetable, its version history and updates are in Timetable Management.</TTText>
              <View style={{ flexDirection: 'row' }}>
                <TTButton icon="calendar" label="Open teacher timetable" onPress={() => openTimetable({ teacherId: teacher.id })} testID="open-teacher-timetable" />
              </View>
            </TTCard>
          )}
        </ScrollView>
      </View>
      {ToastComponent}
    </ScreenLayout>
  );
}

function Fact({ icon, label, value }: { icon: any; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Feather name={icon} size={18} color={colors.primary} />
      <View>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textDim, fontWeight: '700' }}>{label}</Text>
        <Text style={{ fontFamily: fonts.sans, fontSize: 15, color: colors.textHeading, fontWeight: '700' }}>{value}</Text>
      </View>
    </View>
  );
}
