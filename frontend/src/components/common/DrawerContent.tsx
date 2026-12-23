import React, { useMemo, useState, useCallback } from 'react';
import { hasReadAloudStories } from '../../screens/student/read-aloud/utils/gradeAccess';
import { hasSkillChecks } from '../../features/assessment/words';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { spacing, radius, typography, fonts } from '../../theme';
import type { AppColors } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import type { ThemeMode } from '../../context/ThemeContext';
import { useNotification } from '../../context/NotificationContext';
import { useAnnouncements } from '../../screens/shared/announcements/context/AnnouncementProvider';
import { getAvatarGradient, getAvatarIcon } from '../../constants/avatarStyles';
import { roleLabel } from '../../constants/roleLabels';
import { SwitchProfile } from './SwitchProfile';
import Icon from './Icon';
import BrandLogo, { BrandWordmark } from './BrandLogo';
import { useFocusEffect } from '@react-navigation/native';
import SCHOOL_ADMIN_SERVER_URL from '../../config/schoolAdminServerUrl';
import { isAdminEmail } from '../../constants/adminEmails';

function schoolInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'A';
  return words.slice(0, 3).map((w) => w[0].toUpperCase()).join('');
}

const STUDENT_NAV_ITEMS = [
  { label: 'Dashboard', icon: 'layout-grid', screen: 'Dashboard', group: 'MENU' },
  { label: 'Profile', icon: 'circle-user-round', screen: 'Profile', group: 'MENU' },
  { label: 'My Learning Paths', icon: 'book-open', screen: 'LearningPaths', group: 'MENU',
    childScreens: [
      'SubjectTopics', 'SubjectSyllabus', 'ChapterExercises', 'LessonScreen', 'PracticeSkill', 'TopicLesson',
      'VideoLesson', 'VideoPlayer', 'Quiz', 'Learn5E', 'MathHelper',
      'WordWizard', 'DrawingBuddy', 'AIStoryteller', 'NCERTChapters',
    ] },
  { label: 'AI Coach', icon: 'message-circle', screen: 'AICoach', group: 'MENU' },
  { label: 'Messages', icon: 'message-square', screen: 'Messages', group: 'MENU' },
  { label: 'Schedule', icon: 'calendar-days', screen: 'Schedule', group: 'MENU' },
  { label: 'Attendance', icon: 'calendar-check', screen: 'StudentAttendance', group: 'MENU' },
  { label: 'Timetable', icon: 'clock', screen: 'Timetable', group: 'MENU' },
  { label: 'Resources', icon: 'folder-open', screen: 'Resources', group: 'MENU' },
  { label: 'Announcements', icon: 'megaphone', screen: 'Announcements', group: 'MENU' },
  { label: 'The World & You', icon: 'earth', screen: 'WorldAndYou', group: 'MENU',
    childScreens: ['CurrentAffairs', 'CurrentAffairsStory', 'CurrentAffairsQuiz'] },
  { label: 'Bedtime Stories', icon: 'moon-star', screen: 'BhagavathaStories', group: 'MENU', premium: false },
  { label: 'Daily Habits', icon: 'sunrise', screen: 'DailyHabits', group: 'MENU' },
  { label: 'Read Aloud', icon: 'book-audio', screen: 'ReadAloud', group: 'MENU' },
  { label: 'My Classes', icon: 'school', screen: 'MyClasses', group: 'MENU' },
  { label: 'Assignments', icon: 'clipboard-check', screen: 'Assignments', group: 'FOCUS', premium: false },
  { label: 'Skill Lessons', icon: 'lightbulb', screen: 'SkillLessons', group: 'FOCUS' },
  { label: 'Skill Check', icon: 'graduation-cap', screen: 'SkillCheck', group: 'FOCUS' },
  { label: 'Challenges', icon: 'target', screen: 'Challenges', group: 'FOCUS', premium: false },
  { label: 'Leaderboard', icon: 'trophy', screen: 'Leaderboard', group: 'FOCUS' },
  { label: 'Progress', icon: 'chart-no-axes-column', screen: 'Progress', group: 'FOCUS' },
  { label: 'Rewards', icon: 'gift', screen: 'Rewards', group: 'FOCUS' },
  { label: 'Help Center', icon: 'life-buoy', screen: 'HelpCenter', group: 'SYSTEM' },
  { label: 'Settings', icon: 'settings', screen: 'Settings', group: 'SYSTEM' },
];

const PARENT_NAV_ITEMS = [
  { label: 'Dashboard',        icon: 'grid',         screen: 'ParentDashboard',   group: 'MENU' },
  { label: 'Profile',          icon: 'user',         screen: 'ParentProfile',     group: 'MENU' },
  { label: 'My Kids',          icon: 'users',        screen: 'ParentMyKids',      group: 'MENU' },
  { label: 'Daily Tasks',      icon: 'check-square', screen: 'ParentDailyTasks',  group: 'MENU' },
  { label: 'Schedule',         icon: 'calendar',     screen: 'ParentSchedule',    group: 'MENU' },
  { label: 'Attendance',       icon: 'clipboard',    screen: 'ParentAttendance',  group: 'MENU' },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'MENU' },
  { label: 'Resources', icon: 'folder', screen: 'Resources', group: 'MENU' },
  { label: 'Messages',         icon: 'message-square', screen: 'ParentMessages',  group: 'MENU' },
  { label: 'Announcements',    icon: 'volume-2',     screen: 'ParentAnnouncements', group: 'MENU' },
  { label: 'Learning',         icon: 'book-open',    screen: 'ParentLearning',    group: 'CHILDREN' },
  { label: 'Assignments',      icon: 'check-square', screen: 'ParentAssignments', group: 'CHILDREN' },
  { label: 'Challenges',       icon: 'target',       screen: 'ParentChallenges',  group: 'CHILDREN' },
  { label: 'Progress',         icon: 'bar-chart-2',  screen: 'ParentProgress',    group: 'CHILDREN' },
  { label: 'Skill Results', icon: 'graduation-cap', screen: 'ParentSkillResults', group: 'CHILDREN' },
  { label: 'Parental Controls',icon: 'shield',       screen: 'ParentControls',    group: 'SYSTEM' },
  { label: 'Plans & Billing',  icon: 'credit-card',  screen: 'ParentSubscription', group: 'SYSTEM' },
  { label: 'Settings',         icon: 'settings',     screen: 'ParentSettings',    group: 'SYSTEM' },
  { label: 'Help Centre',      icon: 'help-circle',  screen: 'ParentHelp',        group: 'SYSTEM' },
];

const TEACHER_NAV_ITEMS = [
  { label: 'Dashboard', icon: 'grid', screen: 'TeacherDashboard', group: 'MENU' },
  { label: 'Students', icon: 'users', screen: 'TeacherStudents', group: 'MENU' },
  { label: 'My Classes', icon: 'layers', screen: 'MyClasses', group: 'CLASS' },
  { label: 'Attendance', icon: 'clipboard', screen: 'TeacherAttendance', group: 'CLASS' },
  { label: 'Schedule', icon: 'calendar', screen: 'TeacherSchedule', group: 'CLASS' },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'CLASS' },
  // Same as Sidebar.tsx: "School Policies" is the Resources page, unchanged.
  { label: 'School Policies', icon: 'folder', screen: 'Resources', group: 'RESOURCES' },
  { label: 'Portfolio', icon: 'image', screen: 'TeacherPortfolio', group: 'RESOURCES' },
  { label: 'Assignments', icon: 'check-square', screen: 'TeacherAssignments', group: 'MANAGE' },
  { label: 'Challenges', icon: 'target', screen: 'TeacherChallenges', group: 'MANAGE' },
  { label: 'Curriculum Upload', icon: 'upload-cloud', screen: 'TeacherCurriculumLearningPath', group: 'MANAGE' },
  { label: 'Learning Paths', icon: 'map', screen: 'TeacherClassLearningPaths', group: 'MANAGE' },
  { label: 'Messages', icon: 'message-square', screen: 'TeacherMessages', group: 'MANAGE' },
  { label: 'Professional Development', icon: 'briefcase', screen: 'TeacherLearningPaths', group: 'MANAGE' },
  { label: 'Skill Results', icon: 'graduation-cap', screen: 'TeacherSkillResults', group: 'MANAGE' },
  { label: 'Announcements', icon: 'volume-2', screen: 'TeacherAnnouncements', group: 'MANAGE' },
  { label: 'Help Center', icon: 'help-circle', screen: 'TeacherHelp', group: 'SYSTEM' },
  { label: 'Settings', icon: 'settings', screen: 'TeacherSettings', group: 'SYSTEM' },
];

const THEME_OPTIONS: { id: ThemeMode; icon: string; label: string }[] = [
  { id: 'dark', icon: 'moon', label: 'Dark' },
  { id: 'light', icon: 'sun', label: 'Light' },
  { id: 'auto', icon: 'monitor', label: 'Auto' },
];

const ADMIN_NAV_ITEMS = [
  { label: 'Platform Overview', icon: 'bar-chart-2', screen: 'PlatformOverview', group: 'MENU' },
  { label: 'Users', icon: 'users', screen: 'AdminUsers', group: 'MENU' },
  { label: 'Map to Teacher', icon: 'user-round-check', screen: 'MapToTeacher', group: 'MENU' },
  { label: 'Bulk Import', icon: 'upload-cloud', screen: 'BulkImport', group: 'MENU' },
  { label: 'LLM Usage', icon: 'cpu', screen: 'LlmUsage', group: 'MENU' },
  { label: 'Current Affairs', icon: 'newspaper', screen: 'CurrentAffairsAdmin', group: 'MENU' },
  { label: 'Skill Lessons', icon: 'lightbulb', screen: 'SkillLessonsAdmin', group: 'MENU' },
  { label: 'Skill Checks', icon: 'graduation-cap', screen: 'AssessmentAdmin', group: 'MENU' },
  { label: 'Support', icon: 'life-buoy', screen: 'SupportTickets', group: 'MENU' },
];

const SUPER_ADMIN_NAV_ITEMS = [
  { label: 'Dashboard',         icon: 'grid',           screen: 'TeacherDashboard',    group: 'MENU' },
  { label: 'Student Manager',   icon: 'users',          screen: 'SuperAdminStudents',  group: 'MENU' },
  { label: 'Attendance',        icon: 'clipboard',      screen: 'TeacherAttendance',   group: 'MENU' },
  { label: 'Assignments',       icon: 'check-square',   screen: 'TeacherAssignments',  group: 'MENU' },
  { label: 'Challenges',        icon: 'target',         screen: 'TeacherChallenges',   group: 'MENU' },
  { label: 'Challenge Manager', icon: 'shield',         screen: 'ChallengeManager',    group: 'MENU' },
  { label: 'Staff Subjects',    icon: 'book-open',      screen: 'StaffSubjectMapping', group: 'MENU' },
  { label: 'Content Review',    icon: 'clipboard',      screen: 'ContentReviewDashboard', group: 'MENU' },
  { label: 'Schedule',          icon: 'calendar',       screen: 'TeacherSchedule',     group: 'MENU' },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'MENU' },
  { label: 'Resources', icon: 'folder', screen: 'Resources', group: 'MENU' },
  { label: 'Student Progress',  icon: 'bar-chart-2',    screen: 'TeacherProgress',     group: 'MENU' },
  { label: 'Messages',          icon: 'message-square', screen: 'TeacherMessages',     group: 'MENU' },
  { label: 'Announcement Manager', icon: 'edit-3',      screen: 'AnnouncementManager', group: 'MENU' },
  { label: 'Learning Paths',    icon: 'map',            screen: 'TeacherLearningPaths',group: 'SYSTEM' },
  { label: 'Settings',          icon: 'settings',       screen: 'TeacherSettings',     group: 'SYSTEM' },
];

const SCHOOL_ADMIN_NAV_ITEMS: { label: string; icon: string; screen: string; group: string; params?: Record<string, any> }[] = [
  { label: 'Overview',           icon: 'grid',          screen: 'SchoolAdminDashboard',    group: 'WORKSPACE' },
  { label: 'Students',           icon: 'users',         screen: 'SchoolAdminStudents',      group: 'STUDENT MANAGEMENT' },
  { label: 'Grades & Sections',  icon: 'list',          screen: 'SchoolAdminGradesSections', group: 'ACADEMIC STRUCTURE' },
  { label: 'Classes',            icon: 'layers',        screen: 'SchoolAdminClasses',       group: 'ACADEMIC STRUCTURE' },
  { label: 'Attendance',         icon: 'clipboard',     screen: 'SchoolAdminAttendance',    group: 'ACADEMIC STRUCTURE' },
  { label: 'Skill Results', icon: 'graduation-cap', screen: 'SchoolAdminSkillResults', group: 'ACADEMIC STRUCTURE' },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'ACADEMIC STRUCTURE' },
  { label: 'Teachers',           icon: 'user',          screen: 'SchoolAdminTeachers',      group: 'PEOPLE' },
  { label: 'Parents',            icon: 'heart',         screen: 'SchoolAdminParents',       group: 'PEOPLE' },
  { label: 'Messages',           icon: 'message-square', screen: 'Messages',                group: 'COMMUNICATION' },
  { label: 'Announcements',      icon: 'edit-3',        screen: 'AnnouncementManager',      group: 'COMMUNICATION' },
  { label: 'Resources', icon: 'folder', screen: 'Resources', group: 'COMMUNICATION' },
  { label: 'Import History',     icon: 'clock',         screen: 'SchoolAdminImportHistory', group: 'ADMINISTRATION' },
  { label: 'Workspace Settings', icon: 'settings',      screen: 'SchoolAdminSettings',      group: 'ADMINISTRATION' },
  { label: 'Help & Support',     icon: 'help-circle',   screen: 'TeacherHelp',              group: 'SUPPORT' },
];

export default function DrawerContent(props: any) {
  const { state, navigation } = props;
  const currentRoute = state.routes[state.index]?.name;
  const { logout, user, updateUser } = useAuth();
  const { colors, themeMode, setThemeMode, portal } = useTheme();
  // Redesigned portals (student, teacher) share these nav/header styles.
  const isStudentPortal = !!portal; // student, teacher or parent
  // Website Redesign, Phase 3: Student Portal wordmark, Lucide icons, close button;
  // the theme switch sits in the header and Auto lives in Settings.
  const isStudentRole = !!portal; // every signed-in portal is redesigned (Phases 3–7)
  const styles = useMemo(() => makeStyles(colors, isStudentPortal, isStudentRole), [colors, isStudentPortal, isStudentRole]);

  const isAdmin = isAdminEmail(user?.email);
  const isSuperAdmin = user?.role === 'super_admin';
  const isSchoolAdmin = user?.role === 'school_admin';
  const [schoolName, setSchoolName] = useState<string | null>(null);
  const [schoolLogoUrl, setSchoolLogoUrl] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (!isSchoolAdmin || !user?.email) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${SCHOOL_ADMIN_SERVER_URL}/school-admin/overview?adminEmail=${encodeURIComponent(user.email)}`);
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok) {
          setSchoolName(data?.school?.name || null);
          setSchoolLogoUrl(data?.school?.logoUrl || null);
        }
      } catch { /* silent — sidebar still renders without the school card */ }
    })();
    return () => { cancelled = true; };
  }, [isSchoolAdmin, user]));
  const isStudent = user?.role === 'student';
  const isTeacher = user?.role === 'teacher';
  const isParent = user?.role === 'parent';
  const NAV_ITEMS_ROLE = isAdmin ? ADMIN_NAV_ITEMS : isSuperAdmin ? SUPER_ADMIN_NAV_ITEMS : isSchoolAdmin ? SCHOOL_ADMIN_NAV_ITEMS : isTeacher ? TEACHER_NAV_ITEMS : isParent ? PARENT_NAV_ITEMS : STUDENT_NAV_ITEMS;

  // ── B2C vs B2B: hide school-only features for independent (self-registered)
  // accounts. A user with no schoolId isn't linked to a school org, so class
  // rosters and attendance are dead-ends for them — remove those nav items
  // instead of routing to an error screen. Admin roles are always school-bound,
  // so this only applies to student/teacher/parent.
  const isB2B = !!user?.schoolId;
  const SCHOOL_ONLY_SCREENS = ['MyClasses', 'TeacherAttendance', 'ParentAttendance', 'StudentAttendance', 'AnnouncementManager', 'Timetable', 'Resources', 'TeacherStudentReport', 'TeacherPortfolio', 'TeacherSkillResults'];
  const NAV_ITEMS_BASE = (!isB2B && (isTeacher || isParent || (!isSuperAdmin && !isSchoolAdmin)))
    ? NAV_ITEMS_ROLE.filter((i) => !SCHOOL_ONLY_SCREENS.includes(i.screen))
    : NAV_ITEMS_ROLE;

  // ── Mobile app = focused four-portal companion ─────────────────────────────
  // On native (the mobile app) show only the founder-approved modules per portal.
  // Web keeps the full menu untouched. (Other screens stay registered for deep nav.)
  const MOBILE_STUDENT_SCREENS = ['Dashboard', 'Profile', 'LearningPaths', 'AICoach', 'Schedule', 'Assignments', 'Challenges', 'Leaderboard', 'Progress', 'Rewards', 'Messages', 'HelpCenter', 'Settings', 'Subscription'];
  const MOBILE_TEACHER_SCREENS = ['TeacherDashboard', 'TeacherStudents', 'TeacherAttendance', 'TeacherAssignments', 'TeacherSchedule', 'TeacherProgress', 'TeacherMessages', 'TeacherSettings', 'TeacherHelp', 'TeacherStudentReport', 'TeacherPortfolio', 'Resources', 'TeacherClassLearningPaths'];
  const MOBILE_PARENT_SCREENS  = ['ParentDashboard', 'ParentMyKids', 'ParentDailyTasks', 'ParentSchedule', 'ParentProgress', 'ParentMessages', 'ParentControls', 'ParentSettings', 'ParentHelp', 'ParentSubscription'];
  const MOBILE_SCHOOL_ADMIN_SCREENS = ['SchoolAdminDashboard', 'SchoolAdminStudents', 'SchoolAdminTeachers', 'SchoolAdminParents', 'SchoolAdminAttendance', 'Timetable', 'Resources', 'Messages', 'SchoolAdminSettings', 'TeacherHelp'];
  // Not for Platform Admin: their menu is ADMIN_NAV_ITEMS even when the underlying role is teacher/parent.
  // Platform Admin is explicitly out of mobile scope this phase.
  const mobileAllow = Platform.OS !== 'web' && !isAdmin
    ? (isStudent ? MOBILE_STUDENT_SCREENS
      : isTeacher ? MOBILE_TEACHER_SCREENS
      : isParent ? MOBILE_PARENT_SCREENS
      : isSchoolAdmin ? MOBILE_SCHOOL_ADMIN_SCREENS
      : null)
    : null;
  const NAV_ITEMS = (mobileAllow ? NAV_ITEMS_BASE.filter((i) => mobileAllow.includes(i.screen)) : NAV_ITEMS_BASE)
    .filter((i) => (i.screen !== 'ReadAloud' || hasReadAloudStories(user?.grade)) && (!['SkillCheck', 'SkillLessons'].includes(i.screen) || hasSkillChecks(user?.grade)));
  // The logo / brand name takes you to your own dashboard (the first item of
  // your menu). It used to ask "Leave to Home?" and sign you out.
  const homeItem = NAV_ITEMS[0];
  const closeMenu = () => navigation.closeDrawer?.();
  const openItem = (item: { screen: string; params?: Record<string, unknown> }) => {
    navigation.navigate(item.screen, item.params);
    closeMenu();
  };
  const goToDashboard = () => { if (homeItem) openItem(homeItem); };
  const groups = isAdmin ? ['MENU'] : isTeacher ? ['MENU', 'CLASS', 'RESOURCES', 'MANAGE', 'TEACHING DEVELOPMENT', 'SYSTEM'] : isSuperAdmin ? ['MENU', 'TEACHING DEVELOPMENT', 'SYSTEM'] : isSchoolAdmin ? ['WORKSPACE', 'STUDENT MANAGEMENT', 'ACADEMIC STRUCTURE', 'PEOPLE', 'COMMUNICATION', 'ADMINISTRATION', 'SUPPORT'] : isParent ? ['MENU', 'CHILDREN', 'SYSTEM'] : ['MENU', 'FOCUS', 'SYSTEM'];
  const { unreadCount, unreadAssignments, unreadChallenges } = useNotification();
  const { bannerAnnouncements } = useAnnouncements();
  const unreadAnnouncements = bannerAnnouncements.length;
  const MESSAGE_SCREENS      = ['TeacherMessages', 'ParentMessages', 'Messages'];
  const ASSIGNMENT_SCREENS   = ['Assignments', 'ParentAssignments'];
  const CHALLENGE_SCREENS    = ['Challenges', 'ParentChallenges'];
  const ANNOUNCEMENT_SCREENS = ['Announcements', 'ParentAnnouncements', 'TeacherAnnouncements'];

  return (
    <View style={styles.container}>
      {/* Logo */}
      <View style={isStudentRole ? styles.logoRow : null}>
      <TouchableOpacity style={styles.logo} activeOpacity={0.7} onPress={goToDashboard} accessibilityRole="button" accessibilityLabel="Go to your dashboard" testID="logo-home">
          <BrandLogo height={Platform.OS === 'web' ? 28 : isStudentRole ? 40 : 34} />
        <BrandWordmark style={isStudentRole ? styles.wordmark : styles.logoText}>Aivorah</BrandWordmark>
      </TouchableOpacity>
      {isStudentRole && (
        <TouchableOpacity
          onPress={closeMenu}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          testID="drawer-close"
        >
          <Icon name="x" size={22} color={colors.textHeading} />
        </TouchableOpacity>
      )}
      </View>

      {isSchoolAdmin && schoolName && (
        <View style={styles.schoolCard}>
          <View style={styles.schoolBadge}>
            {schoolLogoUrl ? (
              <Image source={{ uri: schoolLogoUrl }} style={styles.schoolBadgeImg} resizeMode="contain" />
            ) : (
              <Text style={styles.schoolBadgeText}>{schoolInitials(schoolName)}</Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.schoolName} numberOfLines={2}>{schoolName}</Text>
            <Text style={styles.schoolRole}>School Administrator</Text>
          </View>
        </View>
      )}

      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
        {groups.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          // A section with nothing to show (e.g. on the phone app) gets no heading.
          if (!items.length) return null;
          return (
            <View key={group} style={styles.navGroup}>
              <Text style={styles.navLabel}>{group}</Text>
              {items.map((item) => {
                // Same fix as Sidebar.tsx: a nav item is only "active" when
                // its screen is a distinct route (own route name/URL). An
                // item that instead reaches a shared screen via runtime
                // `params` must not get the persistent active highlight.
                const childScreens: string[] | undefined = (item as any).childScreens;
                const isActive = !(item as any).params &&
                  (currentRoute === item.screen || (childScreens?.includes(currentRoute) ?? false));
                return (
                  <TouchableOpacity
                    key={`${item.screen}-${item.label}`}
                    style={[styles.navItem, isActive && styles.navItemActive]}
                    onPress={() => openItem(item)}
                    activeOpacity={0.7}
                  >
                    {isActive && !isStudentPortal && <View style={styles.activeBar} />}
                    {isStudentRole ? (
                      <Icon name={item.icon} size={20} color={isActive ? colors.navActiveText : colors.textMuted} />
                    ) : (
                      <Feather
                        name={item.icon as any}
                        size={17}
                        color={isActive ? (isStudentPortal ? colors.navActiveText : colors.accentYellow) : colors.textMuted}
                      />
                    )}
                    <Text
                      style={[
                        styles.navItemText,
                        isActive && styles.navItemTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {MESSAGE_SCREENS.includes(item.screen) && unreadCount > 0 && (
                      <View style={styles.navBadge}>
                        <Text style={styles.navBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                      </View>
                    )}
                    {ASSIGNMENT_SCREENS.includes(item.screen) && unreadAssignments > 0 && (
                      <View style={styles.navBadge}>
                        <Text style={styles.navBadgeText}>{unreadAssignments > 9 ? '9+' : unreadAssignments}</Text>
                      </View>
                    )}
                    {CHALLENGE_SCREENS.includes(item.screen) && unreadChallenges > 0 && (
                      <View style={styles.navBadge}>
                        <Text style={styles.navBadgeText}>{unreadChallenges > 9 ? '9+' : unreadChallenges}</Text>
                      </View>
                    )}
                    {ANNOUNCEMENT_SCREENS.includes(item.screen) && unreadAnnouncements > 0 && (
                      <View style={styles.navBadge}>
                        <Text style={styles.navBadgeText}>{unreadAnnouncements > 9 ? '9+' : unreadAnnouncements}</Text>
                      </View>
                    )}
                    {(item as any).premium && (
                      <View style={styles.premiumIndicator}>
                        {!(user as any)?.isPro && (
                          <Feather name="lock" size={9} color={isStudentPortal ? colors.accentOrange : '#C5A56A'} style={{ marginRight: 3 }} />
                        )}
                        {(user as any)?.isPro && (
                          <Feather name="star" size={9} color={isStudentPortal ? colors.accentOrange : '#C5A56A'} style={{ marginRight: 3 }} />
                        )}
                        <Text style={styles.premiumIndicatorText}>PRO</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      {/* User + Logout */}
      <View style={styles.footer}>
        {!isStudentRole && (
        <View style={styles.themeBlock}>
          <Text style={styles.themeLabel}>Theme</Text>
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map((opt) => {
              const isActive = themeMode === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.themeOption, isActive && styles.themeOptionActive]}
                  onPress={() => setThemeMode(opt.id)}
                  activeOpacity={0.7}
                >
                  <Feather name={opt.icon as any} size={12} color={isActive ? colors.accentYellow : colors.textMuted} />
                  <Text style={[styles.themeOptionText, isActive && styles.themeOptionTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        )}

        <SwitchProfile testIDPrefix="drawer" onNavigate={(screen) => { try { navigation.navigate(screen); } catch (_) {} }} />

        {user && (
          <View style={styles.userRow}>
            <View style={styles.userAvatar}>
              {(user as any).photoUrl ? (
                <Image source={{ uri: (user as any).photoUrl }} style={styles.userAvatarImg} />
              ) : (user as any).avatarStyle ? (
                <LinearGradient
                  colors={getAvatarGradient((user as any).avatarStyle)}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[styles.userAvatarImg, { alignItems: 'center', justifyContent: 'center' }]}
                >
                  <Feather name={getAvatarIcon((user as any).avatarStyle) as any} size={14} color="white" />
                </LinearGradient>
              ) : (
                <Feather name="user" size={14} color={colors.textMuted} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>{user.name}</Text>
              <Text style={styles.userRole}>{isAdmin ? 'Aivorah Admin' : roleLabel(user.role)}</Text>
            </View>
          </View>
        )}
        <TouchableOpacity style={styles.navItem} onPress={logout} activeOpacity={0.7}>
          {isStudentRole
            ? <Icon name="log-out" size={20} color={colors.accentRed} />
            : <Feather name="log-out" size={17} color={colors.accentRed} />}
          <Text style={[styles.navItemText, { color: colors.accentRed }]}>Logout</Text>
        </TouchableOpacity>
      </View>

    </View>
  );
}

const makeStyles = (c: AppColors, s = false, st = false) => StyleSheet.create({
  logoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  wordmark: {
    fontSize: 26, fontWeight: '600', color: c.textHeading, letterSpacing: -0.4,
    fontFamily: Platform.OS === 'web' ? '"Fraunces", Georgia, serif' : undefined,
  },
  container: {
    flex: 1,
    backgroundColor: c.sidebarDark,
    paddingHorizontal: spacing.lg,
    paddingTop: 56,
    paddingBottom: spacing.xl,
    borderRightWidth: 1,
    borderRightColor: c.borderColor,
  },
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 36,
    paddingLeft: spacing.md,
  },
  logoText: {
    fontSize: s ? 20 : 18,
    fontWeight: '700',
    color: s ? c.textHeading : 'white',
    letterSpacing: -0.3,
    ...(s ? { fontFamily: fonts.nav } : null),
  },
  schoolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: spacing.md,
    marginBottom: 24,
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderColor,
    backgroundColor: c.cardDark,
  },
  schoolBadge: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: `${c.accentYellow}22`,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  schoolBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: c.accentYellow,
  },
  schoolBadgeImg: {
    width: '100%',
    height: '100%',
    borderRadius: radius.sm,
  },
  schoolName: {
    fontSize: 13,
    fontWeight: '700',
    color: c.textMain,
    lineHeight: 16,
  },
  schoolRole: {
    fontSize: 11,
    color: c.textDim,
    marginTop: 2,
  },
  navGroup: {
    marginBottom: 28,
  },
  navLabel: {
    ...typography.label,
    ...(s ? { fontFamily: fonts.nav } : null),
    color: c.textDim,
    marginBottom: spacing.md,
    paddingLeft: spacing.md,
    textTransform: 'uppercase',
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    marginBottom: 2,
    position: 'relative',
  },
  navItemActive: {
    backgroundColor: s ? c.navActiveBg : c.accentYellow + '12',
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 6,
    bottom: 6,
    width: 3,
    backgroundColor: s ? c.accent : c.accentYellow,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  navItemText: {
    fontSize: 14,
    fontWeight: '500',
    color: s ? c.textMain : c.textMuted,
    ...(s ? { fontFamily: fonts.nav } : null),
  },
  navItemTextActive: {
    color: s ? c.navActiveText : c.accentYellow,
    fontWeight: '700',
  },
  navBadge: {
    marginLeft: 'auto',
    backgroundColor: c.accentYellow,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  navBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  premiumIndicator: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8,
    backgroundColor: (s ? c.accentOrange : '#C5A56A') + '18', borderWidth: 1, borderColor: (s ? c.accentOrange : '#C5A56A') + '40',
    marginLeft: 'auto',
  },
  premiumIndicatorText: {
    fontSize: 8, fontWeight: '800', color: (s ? c.accentOrange : '#C5A56A'),
    letterSpacing: 0.6,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  userAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: c.borderColor,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  userAvatarImg: { width: 32, height: 32, borderRadius: 16 },
  userName: { fontSize: 13, fontWeight: '600', color: c.textMain },
  userRole: { fontSize: 11, color: c.textDim, textTransform: 'capitalize' },
  footer: {
    borderTopWidth: 1,
    borderTopColor: c.borderColor,
    paddingTop: spacing.lg,
    marginTop: spacing.lg,
  },
  themeBlock: {
    marginBottom: spacing.md,
  },
  themeLabel: {
    ...typography.smallBold,
    color: c.textMuted,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  themeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: c.borderColor,
    backgroundColor: c.cardDark,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  themeOptionActive: {
    borderColor: c.accentYellow,
    backgroundColor: c.accentYellow + '12',
  },
  themeOptionText: {
    fontSize: 11,
    fontWeight: '600',
    color: c.textMuted,
  },

  themeOptionTextActive: {
    color: c.accentYellow,
    fontWeight: '700',
  },
});
