import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import TeacherAnnouncementsWorkspace from '../../TeacherAnnouncementsWorkspace';
import { adminListAnnouncements, fetchInbox, markSeen } from '../../services/announcementsApi';
import type { Announcement } from '../../types';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
}));
jest.mock('../../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { email: 'teacher@school.test', schoolId: 'school-1', role: 'teacher' } }) }));
jest.mock('../../../../../context/ThemeContext', () => ({
  useTheme: () => ({ colors: jest.requireActual('../../../../../theme').lightColors }),
}));
jest.mock('../../../../../components/common/Header', () => () => null);
jest.mock('../../../../../components/common/ScreenLayout', () => ({ __esModule: true, default: ({ children }: any) => children }));
jest.mock('../../services/announcementsApi', () => ({
  fetchInbox: jest.fn(), adminListAnnouncements: jest.fn(), markSeen: jest.fn(),
}));
jest.mock('../../AnnouncementManagerScreen', () => ({
  ComposerModal: ({ editTarget, isTeacher }: any) => {
    const { Text } = require('react-native');
    return <Text>{isTeacher ? `Teacher composer · ${editTarget?.title || 'new'}` : 'Admin composer'}</Text>;
  },
}));

const base: Announcement = {
  id: 'school-update', title: 'Sports schedule', body: 'Bring your training shoes.', severity: 'warning',
  displayType: 'inbox', status: 'published', isDismissible: true, contentVersion: 1,
  createdBy: 'admin', createdByName: 'School office', createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z', startsAt: null, expiresAt: null, audienceRoles: [],
  audienceSchoolId: 'school-1', audienceSchoolName: 'Our school', attachments: [], isSeen: false, isDismissed: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchInbox).mockResolvedValue({ items: [base], total: 1, page: 1, limit: 50 });
  jest.mocked(adminListAnnouncements).mockResolvedValue([
    { ...base, id: 'draft', title: 'Private field trip draft', status: 'draft' },
    { ...base, id: 'future', title: 'Upcoming meeting', status: 'scheduled', startsAt: '2099-12-01T09:00:00Z' },
  ]);
  jest.mocked(markSeen).mockResolvedValue();
});

test('received announcements stay separate from drafts and scheduled items', async () => {
  await render(<TeacherAnnouncementsWorkspace navigation={{}} route={{}} />);
  expect(await screen.findByText(/Sports schedule/)).toBeTruthy();
  expect(screen.queryByText('Private field trip draft')).toBeNull();
  await fireEvent.press(screen.getByText(/Sports schedule/));
  await waitFor(() => expect(markSeen).toHaveBeenCalledWith('school-update', 'teacher@school.test'));
  const back = screen.queryByRole('button', { name: 'Back to Announcements' });
  if (back) await fireEvent.press(back);
  await fireEvent.press(screen.getByRole('tab', { name: 'Drafts' }));
  await fireEvent.press(await screen.findByText('Private field trip draft'));
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByText('Teacher composer · Private field trip draft')).toBeTruthy();
});

test('legacy Send Announcement links open the teacher composer', async () => {
  await render(<TeacherAnnouncementsWorkspace navigation={{}} route={{}} legacyComposer />);
  expect(await screen.findByText('Teacher composer · new')).toBeTruthy();
});
