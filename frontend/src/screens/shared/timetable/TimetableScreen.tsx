/**
 * Timetable (sidebar entry for every role, and the Timetable tab inside the
 * Student / Teacher Schedule screens):
 *   school admin / super admin -> Timetable Management (teacher + class
 *                                 timetables, Period Settings, versions)
 *   teacher                    -> My Timetable + homeroom class
 *   student / parent           -> the class timetable (parent: per linked child)
 * Portals only ever see published timetables. Data: aivorah-timetable-resources-service.
 *
 * embedded: rendered inside another screen (Schedule's Timetable tab), which
 * already draws the page layout and header.
 */
import React from 'react';
import { View, ScrollView } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { useAuth } from '../../../context/AuthContext';
import SchoolAdminTimetableScreen from '../../school-admin/timetable/SchoolAdminTimetableScreen';
import { ClassTimetableView, TeacherTimetableView } from '../../../features/timetable/components/PortalTimetable';
import { TTEmpty, useTTLayout } from '../../../features/timetable/ui/TimetableUi';

export default function TimetableScreen({ navigation, route, embedded = false }: any) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { isMobile } = useTTLayout();
  const role = user?.role;

  if ((role === 'school_admin' || role === 'super_admin') && !embedded) {
    return <SchoolAdminTimetableScreen navigation={navigation} route={route} />;
  }

  const content = role === 'teacher' ? <TeacherTimetableView school={user?.school} />
    : role === 'student' || role === 'parent' ? (
      <ClassTimetableView role={role} school={user?.school} onAddChild={role === 'parent' ? () => navigation?.navigate?.('ParentMyKids') : undefined} />
    ) : <TTEmpty title="No timetable for this account" icon="calendar">Timetables are for students, parents, teachers and school admins.</TTEmpty>;

  const body = (
    <ScrollView contentContainerStyle={{ padding: isMobile ? 12 : 24, paddingBottom: 60, gap: 16, width: '100%', maxWidth: 1600, alignSelf: 'center' }}>
      {content}
    </ScrollView>
  );
  if (embedded) return <View style={{ flex: 1 }}>{body}</View>;
  return (
    <ScreenLayout>
      <View style={{ flex: 1, backgroundColor: colors.bgDark }}>
        <Header title="Timetable" subtitle={role === 'teacher' ? 'Your weekly teaching timetable' : 'Weekly class timetable'} onMenuPress={() => navigation?.openDrawer?.()} />
        {body}
      </View>
    </ScreenLayout>
  );
}
