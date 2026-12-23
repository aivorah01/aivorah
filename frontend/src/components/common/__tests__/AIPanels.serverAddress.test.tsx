// The AI panels ask the live services for the class and the children. They used an old
// address that no longer exists, so a teacher with students saw "0 students".
import React from 'react';
import { Platform } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import AI_COACH_SERVER_URL from '../../../config/aiCoachServerUrl';
import STUDENTS_SERVER_URL from '../../../config/studentsServerUrl';
import TEACHER_DASHBOARD_SERVER_URL from '../../../config/teacherDashboardServerUrl';
import ParentAIPanel from '../ParentAIPanel';
import TeacherAIPanel from '../TeacherAIPanel';

const mockUser = { email: 'a@b.com' };
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: require('../../../theme').darkColors, isDark: true }),
}));

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'web' as any);
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => [] }) as any;
});
afterEach(() => jest.restoreAllMocks());

test.each([
  ['teacher', TeacherAIPanel, `${TEACHER_DASHBOARD_SERVER_URL}/student/by-teacher/a%40b.com`],
  ['parent', ParentAIPanel, `${STUDENTS_SERVER_URL}/parent/a%40b.com/children`],
])('the %s panel loads from the live service', async (_who, Panel, url) => {
  await render(<Panel />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(url));
  expect([url, AI_COACH_SERVER_URL].join()).not.toContain('//aivorah.ai');
});
