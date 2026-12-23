// Skill Check is in the student menu for Grades 3 to 5 only; adults get Skill Results.
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import Sidebar from '../Sidebar';

let mockUser: any;
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, logout: jest.fn(), updateUser: jest.fn(), switchRole: jest.fn(), beginAddParentProfile: jest.fn() }),
}));
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: require('../../../theme').darkColors, themeMode: 'dark', setThemeMode: jest.fn(), isDark: true }),
}));
jest.mock('../../../context/NotificationContext', () => ({ useNotification: () => ({ unreadCount: 0, unreadAssignments: 0, unreadChallenges: 0 }) }));
jest.mock('../../../screens/shared/announcements/context/AnnouncementProvider', () => ({ useAnnouncements: () => ({ bannerAnnouncements: [] }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('../SwitchProfile', () => ({ SwitchProfile: () => null }));

test.each([['Grade 3', true], ['5', true], ['Grade 6', false], ['Grade 10', false], [undefined, false]])('student in %s', async (grade, shown) => {
  mockUser = { email: 's@x.com', role: 'student', roles: ['student'], grade };
  await render(<Sidebar currentScreen="Dashboard" onNavigate={jest.fn()} />);
  expect(!!screen.queryByText('Skill Check')).toBe(shown);
  expect(!!screen.queryByText('Skill Lessons')).toBe(shown);
});

test.each([
  ['teacher', { schoolId: 's1' }, 'TeacherSkillResults'],
  ['parent', {}, 'ParentSkillResults'],
])('%s opens Skill Results', async (role, more, route) => {
  mockUser = { email: 'a@x.com', role, roles: [role], ...more };
  const onNavigate = jest.fn();
  await render(<Sidebar currentScreen="X" onNavigate={onNavigate} />);
  fireEvent.press(screen.getByText('Skill Results'));
  expect(onNavigate).toHaveBeenCalledWith(route, undefined);
});

test('a teacher without a school has no Skill Results', async () => {
  mockUser = { email: 't@x.com', role: 'teacher', roles: ['teacher'], schoolId: null };
  await render(<Sidebar currentScreen="X" onNavigate={jest.fn()} />);
  expect(screen.queryByText('Skill Results')).toBeNull();
});
