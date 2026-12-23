import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import SCHOOL_ADMIN_SERVER_URL from '../../config/schoolAdminServerUrl';
import { isAdminEmail } from '../../constants/adminEmails';
import { SwitchProfile } from './SwitchProfile';
import Icon from './Icon';
import BrandLogo, { BrandWordmark } from './BrandLogo';

const STUDENT_NAV_ITEMS = [
  { label: 'Dashboard',        icon: 'layout-grid',         screen: 'Dashboard',          group: 'MENU',    premium: false },
  { label: 'Profile',          icon: 'circle-user-round',         screen: 'Profile',            group: 'MENU',    premium: false },
  { label: 'My Learning Paths',icon: 'book-open',    screen: 'LearningPaths',      group: 'MENU',    premium: false,
    // Screens reached FROM "My Learning Paths" (choose a subject → choose a
    // topic/chapter → open a lesson/quiz/tool) so the sidebar item stays
    // highlighted through that whole flow, not just on the landing screen
    // itself. This is a flat Drawer.Navigator (siblings, not a nested Stack),
    // so there's no parent/child relationship in the navigation state to
    // read back — this list is the only source of truth for "belongs to
    // Learning Paths." Keep in sync with AppNavigator.tsx's Drawer.Screen
    // list if a new topic-flow screen is added.
    childScreens: [
      'SubjectTopics', 'SubjectSyllabus', 'ChapterExercises', 'LessonScreen', 'PracticeSkill', 'TopicLesson',
      'VideoLesson', 'VideoPlayer', 'Quiz', 'Learn5E', 'MathHelper',
      'WordWizard', 'DrawingBuddy', 'AIStoryteller', 'NCERTChapters',
    ] },
  { label: 'AI Coach',         icon: 'message-circle',screen: 'AICoach',           group: 'MENU',    premium: false },
  { label: 'Messages', icon: 'message-square', screen: 'Messages', group: 'MENU', premium: false },
  { label: 'Schedule',         icon: 'calendar-days',     screen: 'Schedule',           group: 'MENU',    premium: false },
  { label: 'Attendance',       icon: 'calendar-check',    screen: 'StudentAttendance',  group: 'MENU',    premium: false },
  { label: 'Timetable', icon: 'clock', screen: 'Timetable', group: 'MENU', premium: false },
  { label: 'Resources', icon: 'folder-open', screen: 'Resources', group: 'MENU', premium: false },
  { label: 'Announcements',    icon: 'megaphone',     screen: 'Announcements',      group: 'MENU',    premium: false },
  // Current Affairs lives inside The World & You (its "Current Affairs" tab).
  { label: 'The World & You',  icon: 'earth',        screen: 'WorldAndYou',        group: 'MENU',    premium: false,
    childScreens: ['CurrentAffairs', 'CurrentAffairsStory', 'CurrentAffairsQuiz'] },
  { label: 'My Classes',       icon: 'school',       screen: 'MyClasses',          group: 'MENU',    premium: false },
  { label: 'Bedtime Stories',  icon: 'moon-star',         screen: 'BhagavathaStories',  group: 'MENU',    premium: false },
  { label: 'Daily Habits',     icon: 'sunrise',          screen: 'DailyHabits',        group: 'MENU',    premium: false },
  { label: 'Read Aloud',       icon: 'book-audio',          screen: 'ReadAloud',          group: 'MENU',    premium: false },
  { label: 'Assignments',      icon: 'clipboard-check', screen: 'Assignments',        group: 'FOCUS',   premium: false },
  { label: 'Skill Lessons', icon: 'lightbulb', screen: 'SkillLessons', group: 'FOCUS', premium: false },
  { label: 'Skill Check', icon: 'graduation-cap', screen: 'SkillCheck', group: 'FOCUS', premium: false },
  { label: 'Challenges',       icon: 'target',       screen: 'Challenges',         group: 'FOCUS',   premium: false },
  { label: 'Leaderboard',      icon: 'trophy',        screen: 'Leaderboard',        group: 'FOCUS',   premium: false },
  { label: 'Progress',         icon: 'chart-no-axes-column',  screen: 'Progress',           group: 'FOCUS',   premium: false },
  { label: 'Rewards',          icon: 'gift',         screen: 'Rewards',            group: 'FOCUS',   premium: false },
  { label: 'Plans & Billing',  icon: 'credit-card',  screen: 'Subscription',       group: 'SYSTEM',  premium: false },
  { label: 'Help Center',      icon: 'life-buoy',  screen: 'HelpCenter',         group: 'SYSTEM',  premium: false },
  { label: 'Settings',         icon: 'settings',     screen: 'Settings',           group: 'SYSTEM',  premium: false },
];

const TEACHER_NAV_ITEMS = [
  { label: 'Dashboard', icon: 'grid', screen: 'TeacherDashboard', group: 'MENU' },
  { label: 'Students', icon: 'users', screen: 'TeacherStudents', group: 'MENU' },
  { label: 'My Classes', icon: 'layers', screen: 'MyClasses', group: 'CLASS' },
  { label: 'Attendance', icon: 'clipboard', screen: 'TeacherAttendance', group: 'CLASS' },
  { label: 'Schedule', icon: 'calendar', screen: 'TeacherSchedule', group: 'CLASS' },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'CLASS' },
  // "School Policies" is the Resources page (Library), unchanged — only its menu label differs for teachers.
  { label: 'School Policies', icon: 'folder', screen: 'Resources', group: 'RESOURCES' },
  // Its own page (blank until a Portfolio feature exists).
  { label: 'Portfolio', icon: 'image', screen: 'TeacherPortfolio', group: 'RESOURCES' },
  { label: 'Assignments', icon: 'check-square', screen: 'TeacherAssignments', group: 'MANAGE', childScreens: ['TeacherPrepareWorksheet'] },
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

const PARENT_NAV_ITEMS = [
  { label: 'Dashboard',         icon: 'grid',           screen: 'ParentDashboard',    group: 'MENU',     premium: false },
  { label: 'Profile',           icon: 'user',           screen: 'ParentProfile',      group: 'MENU',     premium: false },
  { label: 'My Kids',           icon: 'users',          screen: 'ParentMyKids',       group: 'MENU',     premium: false },
  { label: 'Daily Tasks',       icon: 'check-square',   screen: 'ParentDailyTasks',   group: 'MENU',     premium: false },
  { label: 'Schedule',          icon: 'calendar',       screen: 'ParentSchedule',     group: 'MENU',     premium: false },
  { label: 'Attendance',        icon: 'clipboard',      screen: 'ParentAttendance',   group: 'MENU',     premium: false },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'MENU', premium: false },
  { label: 'Resources', icon: 'folder', screen: 'Resources', group: 'MENU', premium: false },
  { label: 'Learning',          icon: 'book-open',      screen: 'ParentLearning',     group: 'CHILDREN', premium: false },
  { label: 'Assignments',       icon: 'check-square',   screen: 'ParentAssignments',  group: 'CHILDREN', premium: false },
  { label: 'Progress',          icon: 'bar-chart-2',    screen: 'ParentProgress',     group: 'CHILDREN', premium: false },
  { label: 'Skill Results', icon: 'graduation-cap', screen: 'ParentSkillResults', group: 'CHILDREN', premium: false },
  { label: 'AI Progress Report',  icon: 'file-text',    screen: 'ParentAIReports',    group: 'CHILDREN', premium: false },
  { label: 'Challenges',        icon: 'target',         screen: 'ParentChallenges',   group: 'CHILDREN', premium: false },
  { label: 'Messages',          icon: 'message-square', screen: 'ParentMessages',     group: 'CHILDREN', premium: false },
  { label: 'Announcements',     icon: 'volume-2',       screen: 'ParentAnnouncements', group: 'CHILDREN', premium: false },
  { label: 'Parental Controls', icon: 'shield',         screen: 'ParentControls',     group: 'CHILDREN', premium: false },
  { label: 'Plans & Billing',   icon: 'credit-card',    screen: 'ParentSubscription', group: 'SYSTEM',   premium: false },
  { label: 'Help',              icon: 'help-circle',    screen: 'ParentHelp',         group: 'SYSTEM',   premium: false },
  { label: 'Settings',          icon: 'settings',       screen: 'ParentSettings',     group: 'SYSTEM',   premium: false },
];

const THEME_OPTIONS: { id: ThemeMode; icon: string; label: string }[] = [
  { id: 'dark', icon: 'moon', label: 'Dark' },
  { id: 'light', icon: 'sun', label: 'Light' },
  { id: 'auto', icon: 'monitor', label: 'Auto' },
];

interface SidebarProps {
  currentScreen: string;
  onNavigate: (screen: string, params?: Record<string, any>) => void;
}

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
  { label: 'Dashboard',          icon: 'grid',         screen: 'TeacherDashboard',   group: 'MENU'    },
  { label: 'Students',           icon: 'users',        screen: 'TeacherStudents',    group: 'MENU'    },
  { label: 'Attendance',          icon: 'clipboard',     screen: 'TeacherAttendance',    group: 'MENU'    },
  { label: 'Schedule',           icon: 'calendar',     screen: 'TeacherSchedule',    group: 'MENU'    },
  { label: 'Timetable', icon: 'columns', screen: 'Timetable', group: 'MENU' },
  { label: 'Resources', icon: 'folder', screen: 'Resources', group: 'MENU' },
  { label: 'Assignments',        icon: 'check-square', screen: 'TeacherAssignments', group: 'MANAGE'  },
  { label: 'Challenges',         icon: 'target',       screen: 'TeacherChallenges',  group: 'MANAGE'  },
  { label: 'Challenge Manager',  icon: 'shield',       screen: 'ChallengeManager',     group: 'MANAGE'  },
  { label: 'Staff Subjects',     icon: 'book-open',    screen: 'StaffSubjectMapping',  group: 'MANAGE'  },
  { label: 'Student Progress',   icon: 'bar-chart-2',  screen: 'TeacherProgress',      group: 'MANAGE'  },
  { label: 'Learning Paths',     icon: 'map',          screen: 'TeacherLearningPaths', group: 'MANAGE' },
  { label: 'Messages',           icon: 'message-square', screen: 'TeacherMessages',  group: 'MANAGE'  },
  { label: 'Announcements',      icon: 'volume-2',     screen: 'TeacherAnnouncements', group: 'MANAGE' },
  { label: 'Announcement Manager', icon: 'edit-3',     screen: 'AnnouncementManager',  group: 'MANAGE' },
  { label: 'Settings',           icon: 'settings',     screen: 'TeacherSettings',    group: 'SYSTEM'  },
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

const COLLAPSE_KEY = 'aivorah_sidebar_collapsed';

export default function Sidebar({ currentScreen, onNavigate }: SidebarProps) {
  const { logout, user, updateUser } = useAuth();
  const activeItemRef = useRef<any>(null);

  // Keep the active nav item visible when it changes (e.g. after navigating
  // via a deep link or programmatic navigation), only scrolling the sidebar's
  // own scroll container — never `Element.scrollIntoView()`, which walks up
  // *every* scrollable ancestor (including the outer page) and can drag the
  // whole app viewport down, exposing blank background beneath it. Setting
  // `scrollTop` directly on the sidebar scroller keeps the scroll contained,
  // and centering the item (instead of snapping to whichever edge is nearer)
  // gives it comfortable margin, matching VS Code/Slack-style sidebars.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = activeItemRef.current as HTMLElement | null | undefined;
    const scroller = node?.closest('[data-sidebar-scroll]') as HTMLElement | null | undefined;
    if (!node || !scroller || typeof node.getBoundingClientRect !== 'function') return;
    const itemRect = node.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const isVisible = itemRect.top >= scrollerRect.top && itemRect.bottom <= scrollerRect.bottom;
    if (isVisible) return;
    const itemOffsetWithinScroller = itemRect.top - scrollerRect.top + scroller.scrollTop;
    const targetScrollTop = itemOffsetWithinScroller - (scroller.clientHeight - node.clientHeight) / 2;
    const maxScrollTop = scroller.scrollHeight - scroller.clientHeight;
    scroller.scrollTop = Math.max(0, Math.min(targetScrollTop, maxScrollTop));
  }, [currentScreen]);
  // Collapsible, icon-only rail — like Google Admin's hamburger-collapsed nav.
  // Scoped to school_admin: that role now has the Overview tile launcher as
  // its primary navigation, so a permanently-open labeled sidebar is
  // redundant by default. Every other role keeps today's always-open sidebar
  // unchanged. The user's manual expand/collapse choice persists.
  const [collapsed, setCollapsed] = useState(() => {
    if (user?.role !== 'school_admin') return false;
    try {
      const saved = localStorage.getItem(COLLAPSE_KEY);
      return saved === null ? true : saved === '1';
    } catch { return true; }
  });
  const canCollapse = user?.role === 'school_admin';
  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch {}
      return next;
    });
  }
  const role = user?.role;
  const isAdmin = isAdminEmail(user?.email);

  // School branding card (school_admin only): fetch the school's real name so
  // the sidebar header matches the mobile drawer and the design.
  const isSchoolAdmin = role === 'school_admin';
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

  const NAV_ITEMS_ROLE = isAdmin ? ADMIN_NAV_ITEMS : role === 'super_admin' ? SUPER_ADMIN_NAV_ITEMS : role === 'school_admin' ? SCHOOL_ADMIN_NAV_ITEMS : role === 'teacher' ? TEACHER_NAV_ITEMS : role === 'parent' ? PARENT_NAV_ITEMS : STUDENT_NAV_ITEMS;
  // B2C vs B2B: independent (no schoolId) student/teacher/parent accounts don't
  // belong to a school org, so hide school-only features (class rosters,
  // attendance) rather than routing them to a dead-end. Mirrors DrawerContent.tsx.
  const isB2B = !!user?.schoolId;
  // 'AnnouncementManager' (Send Announcement) is B2B-only: a teacher's announcements
  // are school-scoped, so B2C teachers (no school) have no audience for it — hide it
  // rather than route to the "not assigned to a school" dead-end.
  const SCHOOL_ONLY_SCREENS = ['MyClasses', 'TeacherAttendance', 'ParentAttendance', 'StudentAttendance', 'AnnouncementManager', 'Timetable', 'Resources', 'TeacherStudentReport', 'TeacherPortfolio', 'TeacherSkillResults'];
  const NAV_ITEMS = ((!isB2B && (role === 'teacher' || role === 'parent' || role === 'student'))
    ? NAV_ITEMS_ROLE.filter((i) => !SCHOOL_ONLY_SCREENS.includes(i.screen))
    : NAV_ITEMS_ROLE).filter((i) => (i.screen !== 'ReadAloud' || hasReadAloudStories(user?.grade)) && (!['SkillCheck', 'SkillLessons'].includes(i.screen) || hasSkillChecks(user?.grade)));
  // The logo / brand name takes you to your own dashboard (the first item of
  // your menu). It used to ask "Leave to Home?" and sign you out.
  const homeItem = NAV_ITEMS[0];
  const goToDashboard = () => { if (homeItem) onNavigate(homeItem.screen, (homeItem as any).params); };
  const groups = isAdmin ? ['MENU'] : role === 'teacher' ? ['MENU', 'CLASS', 'RESOURCES', 'MANAGE', 'SYSTEM'] : role === 'super_admin' ? ['MENU', 'MANAGE', 'SYSTEM'] : role === 'school_admin' ? ['WORKSPACE', 'STUDENT MANAGEMENT', 'ACADEMIC STRUCTURE', 'PEOPLE', 'COMMUNICATION', 'ADMINISTRATION', 'SUPPORT'] : role === 'parent' ? ['MENU', 'CHILDREN', 'SYSTEM'] : ['MENU', 'FOCUS', 'SYSTEM'];
  const { colors, themeMode, setThemeMode, portal } = useTheme();
  // Redesigned portals (student, teacher) share these nav/header styles.
  const isStudentPortal = !!portal; // student, teacher or parent
  // Website Redesign, Phase 3: the Student Portal uses the text wordmark, Lucide
  // icons and keeps its theme switch in the header (Auto lives in Settings).
  const isStudentRole = !!portal; // every signed-in portal is redesigned (Phases 3–7)
  const { unreadCount, unreadAssignments, unreadChallenges } = useNotification();
  const { bannerAnnouncements } = useAnnouncements();
  const unreadAnnouncements = bannerAnnouncements.length;
  const styles = useMemo(() => makeStyles(colors, isStudentPortal, isStudentRole), [colors, isStudentPortal, isStudentRole]);
  const MESSAGE_SCREENS      = ['TeacherMessages', 'ParentMessages', 'Messages'];
  const ASSIGNMENT_SCREENS   = ['Assignments', 'ParentAssignments'];
  const CHALLENGE_SCREENS    = ['Challenges', 'ParentChallenges'];
  const ANNOUNCEMENT_SCREENS = ['Announcements', 'ParentAnnouncements', 'TeacherAnnouncements'];

  return (
    <View style={[styles.container, collapsed && styles.containerCollapsed]}>
      {/* Logo */}
      <View style={[styles.logoRow, collapsed && styles.logoRowCollapsed]}>
        <TouchableOpacity style={[styles.logo, collapsed && { paddingLeft: 0 }]} activeOpacity={0.7} onPress={goToDashboard} accessibilityRole="button" accessibilityLabel="Go to your dashboard" testID="logo-home">
          <BrandLogo height={Platform.OS === 'web' ? undefined : isStudentRole ? 40 : 34} />
          {!collapsed && <BrandWordmark style={isStudentRole ? styles.wordmark : styles.logoText}>Aivorah</BrandWordmark>}
        </TouchableOpacity>
        {canCollapse && (
          <TouchableOpacity
            onPress={toggleCollapsed}
            style={styles.collapseBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Feather name="menu" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* School branding card — school_admin only (mirrors the mobile drawer
          and the approved design's sidebar header). Shows the school's uploaded
          logo when one exists (from Workspace Settings); no monogram fallback
          here per request — just the school name + role when there's no logo. */}
      {isSchoolAdmin && schoolName && !collapsed && (
        <View style={styles.schoolCard}>
          {schoolLogoUrl && (
            <View style={styles.schoolBadge}>
              <Image source={{ uri: schoolLogoUrl }} style={styles.schoolBadgeImg} resizeMode="contain" />
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.schoolName} numberOfLines={2}>{schoolName}</Text>
            <Text style={styles.schoolRole}>School Administrator</Text>
          </View>
        </View>
      )}

      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} {...({ dataSet: { sidebarScroll: 'true' } } as any)}>
        {groups.map((group) => {
          const items = NAV_ITEMS.filter((i) => i.group === group);
          // A section with nothing to show (e.g. RESOURCES for a teacher with no school) gets no heading.
          if (!items.length) return null;
          return (
            <View key={group} style={styles.navGroup}>
              {!collapsed && <Text style={styles.navLabel}>{group}</Text>}
              {items.map((item) => {
                // A nav item is only ever "active" when its screen is a
                // distinct route (own route name in the navigator/URL — see
                // SchoolAdminArchivedStudents vs SchoolAdminStudents). Any
                // future item that instead reaches a shared screen via
                // runtime `params` must not get the persistent active
                // highlight, or every item pointing at that screen would
                // light up together.
                const childScreens: string[] | undefined = (item as any).childScreens;
                const isActive = !(item as any).params &&
                  (currentScreen === item.screen || (childScreens?.includes(currentScreen) ?? false));
                return (
                  <TouchableOpacity
                    key={`${item.screen}-${item.label}`}
                    ref={isActive ? activeItemRef : undefined}
                    style={[styles.navItem, isActive && styles.navItemActive, collapsed && styles.navItemCollapsed]}
                    onPress={() => onNavigate(item.screen, (item as any).params)}
                    activeOpacity={0.7}
                    accessibilityLabel={collapsed ? item.label : undefined}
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
                    {!collapsed && (
                      <Text style={[styles.navItemText, isActive && styles.navItemTextActive]}>
                        {item.label}
                      </Text>
                    )}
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
                    {CHALLENGE_SCREENS.includes(item.screen) && unreadChallenges > 0 && (
                      <View style={styles.navBadge}>
                        <Text style={styles.navBadgeText}>{unreadChallenges > 9 ? '9+' : unreadChallenges}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })}

      {/* User + Logout — inside the same scroll region as the nav list, so a
          short nav list packs the footer right below it instead of leaving a
          gap (flex:1 on a separate ScrollView always stretched to fill the
          remaining sidebar height regardless of content), while a long nav
          list still scrolls the whole sidebar together as one unit. */}
      <View style={styles.footer}>
        {!collapsed && !isStudentRole && (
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

        {/* Role switcher (dual-role) / "Also a parent?" hint (single-role
            teacher) — shared with DrawerContent.tsx via SwitchProfile.tsx so
            this logic exists in exactly one place. */}
        <SwitchProfile collapsed={collapsed} onNavigate={onNavigate} />

        {user && (
          <TouchableOpacity style={[styles.userRow, collapsed && styles.userRowCollapsed]} activeOpacity={0.75} onPress={() => {
            if (isAdmin) return; // no dedicated profile screen for this persona — their underlying role's Profile screen isn't registered in AdminNavigator
            if (role === 'school_admin') return onNavigate('SchoolAdminSettings');
            if (role === 'super_admin') return; // no dedicated profile screen for this role
            const profileScreen = role === 'parent' ? 'ParentProfile' : 'Profile';
            onNavigate(profileScreen);
          }}>
            <View style={styles.userAvatar}>
              {(user as any).photoUrl ? (
                <Image source={{ uri: (user as any).photoUrl }} style={styles.userAvatarImg} />
              ) : (user as any).avatarStyle ? (
                <LinearGradient
                  colors={getAvatarGradient((user as any).avatarStyle)}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={[styles.userAvatarImg, { alignItems: 'center', justifyContent: 'center' }]}
                >
                  <Feather name={getAvatarIcon((user as any).avatarStyle) as any} size={13} color="white" />
                </LinearGradient>
              ) : (
                <Feather name="user" size={13} color={colors.textMuted} />
              )}
            </View>
            {!collapsed && (
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>{user.name}</Text>
              <View style={styles.userMetaRow}>
                <Text style={styles.userRole}>{isAdmin ? 'Aivorah Admin' : roleLabel(user.role)}</Text>
                {/* PRO/FREE is a consumer subscription-plan badge — meaningless
                    for admin identities, so it's hidden for those roles. */}
                {!isAdmin && role !== 'school_admin' && role !== 'super_admin' && (
                  <View style={[
                    styles.planBadge,
                    (user as any).isPro
                      ? styles.planBadgePro
                      : styles.planBadgeFree,
                  ]}>
                    <Text style={[
                      styles.planBadgeText,
                      (user as any).isPro
                        ? styles.planBadgeTextPro
                        : styles.planBadgeTextFree,
                    ]}>
                      {(user as any).isPro ? 'PRO' : 'FREE'}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            )}
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.navItem, collapsed && styles.navItemCollapsed]}
          onPress={logout}
          activeOpacity={0.7}
          accessibilityLabel={collapsed ? 'Logout' : undefined}
        >
          {isStudentRole
            ? <Icon name="log-out" size={20} color={colors.accentRed} />
            : <Feather name="log-out" size={17} color={colors.accentRed} />}
          {!collapsed && <Text style={[styles.navItemText, { color: colors.accentRed }]}>Logout</Text>}
        </TouchableOpacity>
      </View>
      </ScrollView>

    </View>
  );
}

const makeStyles = (c: AppColors, s = false, st = false) => StyleSheet.create({
  container: {
    width: 260,
    backgroundColor: c.sidebarDark,
    borderRightWidth: 1,
    borderRightColor: c.borderColor,
    paddingHorizontal: spacing.lg,
    paddingTop: 32,
    paddingBottom: spacing.xl,
    flexShrink: 0,
  },
  containerCollapsed: {
    width: 72,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  logoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 36 },
  logoRowCollapsed: { flexDirection: 'column', gap: 10, marginBottom: 28 },
  collapseBtn: {
    width: 30, height: 30, borderRadius: radius.sm,
    alignItems: 'center', justifyContent: 'center',
    marginLeft: 'auto',
  },
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: spacing.md,
  },
  wordmark: {
    fontSize: 27, fontWeight: '600', color: c.textHeading, letterSpacing: -0.4, paddingLeft: 4,
    fontFamily: Platform.OS === 'web' ? '"Fraunces", Georgia, serif' : undefined,
  },
  logoText: {
    fontSize: s ? 20 : 18,
    fontWeight: '700',
    color: s ? c.textHeading : c.textMain,
    letterSpacing: -0.3,
    ...(s ? { fontFamily: fonts.nav } : null),
  },
  schoolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 24,
    padding: 12,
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
    overflow: 'hidden',
    flexShrink: 0,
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
  navGroup: { marginBottom: 28 },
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
    borderRadius: st ? 12 : radius.sm,
    marginBottom: 2,
    position: 'relative',
    ...(st ? { minHeight: 42 } : null),
  },
  navItemCollapsed: {
    justifyContent: 'center',
    paddingHorizontal: 0,
    width: 44,
  },
  navItemActive: { backgroundColor: s ? c.navActiveBg : c.accentYellow + '18' },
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
  navItemText: { fontSize: st ? 15 : 14, fontWeight: '500', color: s ? c.textMain : c.textMuted, flex: 1, ...(s ? { fontFamily: fonts.nav } : null) },
  navItemTextActive: { color: s ? c.navActiveText : c.accentYellow, ...(s ? { fontWeight: '700' as const } : null) },
  navBadge: {
    minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: c.accentRed,
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  navBadgeText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  premiumBadge: {
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6,
    backgroundColor: (s ? c.accentOrange : '#C5A56A') + '22', borderWidth: 1, borderColor: (s ? c.accentOrange : '#C5A56A') + '55',
  },
  premiumBadgeText: { fontSize: 9, fontWeight: '800', color: (s ? c.accentOrange : '#C5A56A'), letterSpacing: 0.4 },
  lockBadge: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: (s ? c.accentOrange : '#C5A56A') + '15',
    alignItems: 'center', justifyContent: 'center',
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
  freeBadge: {
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6,
    backgroundColor: '#93B0AC18', borderWidth: 1, borderColor: '#93B0AC40',
  },
  freeBadgeText: { fontSize: 9, fontWeight: '800', color: '#93B0AC', letterSpacing: 0.4 },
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
    backgroundColor: c.accentYellow + '18',
  },
  themeOptionText: {
    fontSize: 11,
    fontWeight: '600',
    color: c.textMuted,
  },
  themeOptionTextActive: {
    color: c.accentYellow,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  userRowCollapsed: { paddingHorizontal: 0, justifyContent: 'center' },
  userAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: c.borderColor,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  userAvatarImg: { width: 30, height: 30, borderRadius: 15 },
  userName: { fontSize: 13, fontWeight: '600', color: c.textMain },
  userRole: { fontSize: 11, color: c.textDim, textTransform: 'capitalize' },
  userMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 },
  planBadge: {
    paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, borderWidth: 1,
  },
  planBadgeFree: {
    backgroundColor: c.accentYellow + '18', borderColor: c.accentYellow + '40',
  },
  planBadgePro: {
    backgroundColor: (s ? c.accentOrange : '#C5A56A') + '22', borderColor: (s ? c.accentOrange : '#C5A56A') + '55',
  },
  planBadgeText: { fontSize: 8, fontWeight: '800', letterSpacing: 0.5 },
  planBadgeTextFree: { color: c.accentYellow },
  planBadgeTextPro: { color: (s ? c.accentOrange : '#C5A56A') },

  // Home confirm modal
});
