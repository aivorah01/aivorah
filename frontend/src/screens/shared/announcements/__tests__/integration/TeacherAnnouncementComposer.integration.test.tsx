import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ComposerModal } from '../../AnnouncementManagerScreen';
import { adminCreateAnnouncement } from '../../services/announcementsApi';
import { lightColors } from '../../../../../theme';

jest.mock('../../services/announcementsApi', () => ({ adminCreateAnnouncement: jest.fn() }));
jest.mock('../../../../../components/common/Header', () => () => null);
jest.mock('../../../../../components/common/ScreenLayout', () => () => null);
jest.mock('../../../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'teacher' } }) }));
jest.mock('../../../../../components/common/DatePicker', () => {
  const { TextInput } = require('react-native');
  return { __esModule: true, default: ({ onChange, value }: any) => <TextInput accessibilityLabel="Date" value={value} onChangeText={onChange} /> };
});
jest.mock('../../../../../components/common/TimePicker', () => () => null);

test.each([
  ['Save draft', 'draft'],
  ['Schedule', 'scheduled'],
  ['Publish now', 'published'],
])('teacher composer can %s through the existing API', async (button, status) => {
  jest.clearAllMocks();
  const saved = jest.fn();
  await render(<ComposerModal colors={lightColors} adminEmail="teacher@school.test" schools={[]} editTarget={null}
    isTeacher onClose={jest.fn()} onSaved={saved} />);
  expect(screen.getByText('This goes to the parents of your students only.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Announcement title'), 'Library hours');
  await fireEvent.changeText(screen.getByLabelText('Announcement message'), 'The library opens at 9.');
  if (status === 'scheduled') await fireEvent.changeText(screen.getAllByLabelText('Date')[0], '2099-12-01');
  await fireEvent.press(screen.getByText(button));
  await waitFor(() => expect(adminCreateAnnouncement).toHaveBeenCalledWith('teacher@school.test',
    expect.objectContaining({ title: 'Library hours', body: 'The library opens at 9.', status, targets: [] })));
  expect(saved).toHaveBeenCalled();
});
