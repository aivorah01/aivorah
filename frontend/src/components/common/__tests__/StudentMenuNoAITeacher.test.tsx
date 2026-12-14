// AI Teacher lives inside each topic's Ask Aivorah tab (My Learning Paths →
// subject → chapter → topic), so the student menus have no AI Teacher item.
import React from 'react';
import { Platform } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import Sidebar from '../Sidebar';
import DrawerContent from '../DrawerContent';

let mockUser: any;
afterEach(() => jest.restoreAllMocks()); // undoes the drawer test's Platform.OS switch
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, logout: jest.fn(), updateUser: jest.fn(), switchRole: jest.fn(), beginAddParentProfile: jest.fn() }),
}));
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: require('../../../theme').darkColors, themeMode: 'dark', setThemeMode: jest.fn(), isDark: true }),
}));
jest.mock('../../../context/NotificationContext', () => ({
  useNotification: () => ({ unreadCount: 0, unreadAssignments: 0, unreadChallenges: 0 }),
}));
jest.mock('../../../screens/shared/announcements/context/AnnouncementProvider', () => ({
  useAnnouncements: () => ({ bannerAnnouncements: [] }),
}));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../SwitchProfile', () => ({ SwitchProfile: () => null }));

const STUDENT = { email: 's@x.com', role: 'student', roles: ['student'], grade: 'Grade 6' };

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn(() => Promise.resolve({ ok: false, json: async () => ({}) })) as any;
});

test('sidebar: no AI Teacher item; My Learning Paths and AI Coach are still there', async () => {
  mockUser = STUDENT;
  await render(<Sidebar currentScreen="Dashboard" onNavigate={jest.fn()} />);
  expect(screen.queryByText('AI Teacher')).toBeNull();
  expect(screen.getByText('My Learning Paths')).toBeTruthy();
  expect(screen.getByText('AI Coach')).toBeTruthy();
});

test.each(['web', 'android'] as const)('drawer (%s): no AI Teacher item', async (os) => {
  jest.replaceProperty(Platform, 'OS', os);
  mockUser = STUDENT;
  const navigation = { navigate: jest.fn(), closeDrawer: jest.fn() };
  await render(<DrawerContent state={{ routes: [{ name: 'Dashboard' }], index: 0 }} navigation={navigation} />);
  expect(screen.queryByText('AI Teacher')).toBeNull();
  expect(screen.getByText('AI Coach')).toBeTruthy();
});
