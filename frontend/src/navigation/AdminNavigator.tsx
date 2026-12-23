/**
 * Aivorah Admin — its own persona/navigator, not embedded inside Student/
 * Teacher/Parent/School Admin/Super Admin. An allowed email (ADMIN_EMAILS,
 * same list the backend re-checks) always lands here regardless of their
 * underlying users.role — see App.tsx's role-routing.
 */
import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { useTheme, CompanyAdminThemeProvider } from '../context/ThemeContext';

import DrawerContent from '../components/common/DrawerContent';
import PlatformOverviewScreen from '../screens/aivorah-admin/overview/PlatformOverviewScreen';
import { createLazyScreenGroup, useRoleWarmup } from './lazyScreens';
import { PLATFORM_ADMIN_SERVICES } from '../config/roleServices';

// Every screen below loads from its own chunk on first open (lazyScreens.tsx);
// PlatformOverviewScreen stays in the main bundle so the home page needs no extra download.
const screens = createLazyScreenGroup();
const AdminUsersScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/users/AdminUsersScreen'));
const MapToTeacherScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/map-to-teacher/MapToTeacherScreen'));
const BulkImportScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/bulk-import/BulkImportScreen'));
const LlmUsageScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/llm-usage/LlmUsageScreen'));
const CurrentAffairsAdminScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/current-affairs/CurrentAffairsAdminScreen'));
const SupportTicketsScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/support/SupportTicketsScreen'));
const SkillLessonsAdminScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/skill-lessons/SkillLessonsAdminScreen'));
const AssessmentAdminScreen = screens.lazyScreen(() => import('../screens/aivorah-admin/assessment/AssessmentAdminScreen'));

export type AdminDrawerParamList = {
  PlatformOverview: undefined;
  AdminUsers: undefined;
  MapToTeacher: undefined;
  BulkImport: undefined;
  LlmUsage: undefined;
  CurrentAffairsAdmin: undefined;
  AssessmentAdmin: undefined;
  SkillLessonsAdmin: undefined;
  SupportTickets: undefined;
};

const Drawer = createDrawerNavigator<AdminDrawerParamList>();

// Refresh keeps the admin on the page in the URL (old /AdminUsers-style links too).
const ROUTE_BY_PATH: Record<string, keyof AdminDrawerParamList> = {
  'admin-users': 'AdminUsers', adminusers: 'AdminUsers',
  'admin-map-to-teacher': 'MapToTeacher', maptoteacher: 'MapToTeacher',
  'admin-bulk-import': 'BulkImport', bulkimport: 'BulkImport',
  'admin-llm-usage': 'LlmUsage', llmusage: 'LlmUsage',
  'admin-current-affairs': 'CurrentAffairsAdmin', currentaffairsadmin: 'CurrentAffairsAdmin',
  'admin-skill-lessons': 'SkillLessonsAdmin', skilllessonsadmin: 'SkillLessonsAdmin',
  'admin-skill-checks': 'AssessmentAdmin', assessmentadmin: 'AssessmentAdmin',
  'admin-support': 'SupportTickets', supporttickets: 'SupportTickets',
};

export function adminRouteFromPath(path: string): keyof AdminDrawerParamList {
  const seg = String(path || '').split('?')[0].replace(/^\/+|\/+$/g, '').toLowerCase();
  return ROUTE_BY_PATH[seg] || 'PlatformOverview';
}

export default function AdminNavigator() {
  return (
    <CompanyAdminThemeProvider>
      <CompanyAdminNavigator />
    </CompanyAdminThemeProvider>
  );
}

function CompanyAdminNavigator() {
  // Wake this role's services and, on a good connection, prefetch its screens.
  useRoleWarmup(screens, PLATFORM_ADMIN_SERVICES);
  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const { colors } = useTheme();
  const [initialRoute] = React.useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' ? adminRouteFromPath(window.location.pathname) : 'PlatformOverview');

  return (
    <Drawer.Navigator
      initialRouteName={initialRoute}
      backBehavior="history"
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: isLargeScreen ? 'permanent' : 'slide',
        drawerStyle: isLargeScreen
          ? { width: 0, opacity: 0, pointerEvents: 'none' as const }
          : { width: 260, backgroundColor: colors.sidebarDark },
        overlayColor: 'rgba(0,0,0,0.5)',
        swipeEnabled: !isLargeScreen,
        sceneContainerStyle: { backgroundColor: colors.bgDark },
        animationEnabled: false,
      } as any}
    >
      <Drawer.Screen name="PlatformOverview" component={PlatformOverviewScreen} />
      <Drawer.Screen name="AdminUsers" component={AdminUsersScreen} />
      <Drawer.Screen name="MapToTeacher" component={MapToTeacherScreen} />
      <Drawer.Screen name="BulkImport" component={BulkImportScreen} />
      <Drawer.Screen name="LlmUsage" component={LlmUsageScreen} />
      <Drawer.Screen name="CurrentAffairsAdmin" component={CurrentAffairsAdminScreen} />
      <Drawer.Screen name="AssessmentAdmin" component={AssessmentAdminScreen} />
      <Drawer.Screen name="SkillLessonsAdmin" component={SkillLessonsAdminScreen} />
      <Drawer.Screen name="SupportTickets" component={SupportTicketsScreen} />
    </Drawer.Navigator>
  );
}
