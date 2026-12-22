import React from 'react';
import { render, screen, waitFor, userEvent, fireEvent } from '@testing-library/react-native';
import { Platform } from 'react-native';
import MessagesScreen from '../../MessagesScreen';

let mockRouteParams: { familyStudentId?: string } = {};
let mockRole = 'school_admin';
const mockSetParams = jest.fn((params) => { mockRouteParams = { ...mockRouteParams, ...params }; });
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), setParams: mockSetParams }),
  useRoute: () => ({ key: 'Messages', name: 'Messages', params: mockRouteParams }),
}));

jest.mock('../../../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Admin User', email: 'admin@school.test', role: mockRole } }),
}));

jest.mock('../../../../../context/NotificationContext', () => ({
  useNotification: () => ({ refresh: jest.fn() }),
}));
jest.mock('../../../../../components/common/Header', () => () => null);
jest.mock('../../components/MessageComposer', () => ({ __esModule: true, default: ({ inputText, setInputText, sendMessage, sendError }: any) => {
  const { Text, TextInput, TouchableOpacity } = require('react-native');
  return <><TextInput accessibilityLabel="Message" value={inputText} onChangeText={setInputText} />
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Send message" onPress={sendMessage}><Text>Send</Text></TouchableOpacity><Text>{sendError}</Text></>;
} }));

jest.mock('../../../../../context/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      bgDark: '#0B0B0B', cardDark: '#141414', cardHover: '#1A1A1A', borderColor: 'rgba(245,243,238,0.14)',
      textMain: '#F5F3EE', textMuted: '#A9B0AC', textDim: '#6E736B', textHeading: '#F5F3EE',
      accentYellow: '#BAA467', accentGreen: '#4CAF50', accentRed: '#C98A8A',
    },
  }),
}));

jest.mock('../../../../../features/channels/api/channelsApi', () => ({
  fetchChannels: jest.fn(() => Promise.resolve([])),
  fetchMyStudents: jest.fn(),
  createFamilyChannel: jest.fn(),
  createChannel: jest.fn(),
  fetchGradesSections: jest.fn().mockResolvedValue({ grades: [], myHomerooms: [] }),
  searchPeople: jest.fn().mockResolvedValue([]),
  fetchChannelMessages: jest.fn().mockResolvedValue({ channel: {}, messages: [], canPost: true }),
  fetchChannelMembers: jest.fn().mockResolvedValue([]),
  fmtChannelTime: () => '',
  markChannelRead: jest.fn(),
  sendChannelMessage: jest.fn(),
}));

jest.mock('../../services/messagesService', () => ({
  fetchConversations: jest.fn(),
  fetchContacts: jest.fn(),
  fetchThread: jest.fn(() => Promise.resolve({ json: async () => [] })),
  markThreadRead: jest.fn(),
  editMessage: jest.fn(),
  deleteMessageApi: jest.fn(),
  reactToMessage: jest.fn(),
  sendMessageApi: jest.fn(),
  triggerAivorahReply: jest.fn(),
  uploadAttachment: jest.fn(),
}));

const { fetchConversations, fetchContacts, sendMessageApi } = require('../../services/messagesService');
const { fetchChannels, fetchMyStudents, createFamilyChannel, fetchChannelMessages, createChannel, fetchGradesSections, searchPeople } = require('../../../../../features/channels/api/channelsApi');

const CONVO_A = { otherEmail: 'teacher.a@x.com', otherName: 'Teacher A', otherRole: 'teacher', lastMessage: 'Hi there', lastMessageAt: new Date().toISOString(), unreadCount: 2 };

function mockConvosResponse(data: any[] = []) {
  return Promise.resolve({ json: async () => data });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = {};
  mockRole = 'school_admin';
  (fetchConversations as jest.Mock).mockReturnValue(mockConvosResponse([]));
  (fetchContacts as jest.Mock).mockReturnValue(mockConvosResponse([]));
  (fetchChannels as jest.Mock).mockResolvedValue([]);
});

test('Teacher web separates conversations and opens searchable New Chat directly', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  mockRole = 'teacher';
  fetchConversations.mockReturnValue(mockConvosResponse([CONVO_A]));
  fetchChannels.mockResolvedValue([{ id: 'group', name: 'Science families', category: 'class', memberCount: 5, unread: 0, canPost: true }]);
  fetchContacts.mockReturnValue(mockConvosResponse([
    { id: 'p1', name: 'Madhuri Das', email: 'md@test.example', role: 'parent', context: 'Grade 8' },
    { id: 'p2', name: 'Kavya Shah', email: 'ks@test.example', role: 'parent', context: 'Grade 8' },
  ]));
  try {
    await render(<MessagesScreen />);
    expect(await screen.findByText('Teacher A')).toBeTruthy();
    expect(screen.queryByText('Science families')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Group Messages' }));
    expect(await screen.findByText('Science families')).toBeTruthy();
    expect(screen.queryByText('Teacher A')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'New Chat' }));
    await fireEvent.changeText(await screen.findByLabelText('Search eligible contacts'), 'Madhuri');
    expect(await screen.findByText('Madhuri Das')).toBeTruthy();
    expect(screen.queryByText('Kavya Shah')).toBeNull();
    await fireEvent.press(screen.getByTestId('messages-contact-md@test.example'));
    expect(screen.queryByTestId('messages-contacts-modal')).toBeNull();
    sendMessageApi.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'm1', body: 'Hello', createdAt: new Date().toISOString() }) });
    await fireEvent.changeText(await screen.findByLabelText('Message'), 'Hello');
    await fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(sendMessageApi).toHaveBeenCalledWith(expect.objectContaining({
      recipientEmail: 'md@test.example', content: 'Hello',
    })));
  } finally { platform.restore(); }
}, 120_000);

test('Teacher web New Group opens the channel with the selected eligible members', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  mockRole = 'teacher';
  const room = { id: 'group-8', name: 'Science families', category: 'class', memberCount: 3, unread: 0, canPost: true };
  fetchGradesSections.mockResolvedValue({ grades: [{ name: 'Grade 8', sections: ['A'] }], myHomerooms: [{ grade: 'Grade 8', section: 'A' }] });
  fetchMyStudents.mockResolvedValue([]);
  searchPeople.mockResolvedValue([
    { email: 'madhuri@test.example', name: 'Madhuri', roleLabel: 'Parent' },
    { email: 'esha@test.example', name: 'Esha', roleLabel: 'Student' },
  ]);
  createChannel.mockImplementationOnce(async () => {
    fetchChannels.mockResolvedValue([room]);
    return room;
  });
  try {
    await render(<MessagesScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'New Group' }));
    await fireEvent.changeText(await screen.findByLabelText('Group name'), room.name);
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'Madhuri · Parent' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Esha · Student' }));
    await fireEvent.press(screen.getByTestId('messages-create-group-submit'));
    await waitFor(() => expect(fetchChannelMessages).toHaveBeenCalledWith('admin@school.test', room.id));
    expect(createChannel).toHaveBeenCalledWith(expect.objectContaining({ name: room.name, members: [
      { email: 'madhuri@test.example', roleLabel: 'Parent' }, { email: 'esha@test.example', roleLabel: 'Student' },
    ] }));
  } finally { platform.restore(); }
});

describe('MessagesScreen — integration (school_admin)', () => {
  test('confirms and opens the family room for the student ID from the roster', async () => {
    mockRouteParams = { familyStudentId: 'student-2' };
    fetchMyStudents.mockResolvedValue([{ id: 'student-1', name: 'Aarav' }, { id: 'student-2', name: 'Bela' }]);
    createFamilyChannel.mockResolvedValue({ id: 'family-2', memberCount: 2 });
    fetchChannels.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { id: 'family-2', name: 'Family of Bela', category: 'class', memberCount: 2, unread: 0, canPost: true },
    ]);
    const user = userEvent.setup();
    await render(<MessagesScreen />);
    expect(await screen.findByText('Bela')).toBeTruthy();
    expect(createFamilyChannel).not.toHaveBeenCalled();
    await user.press(screen.getByText('Open family room'));
    await waitFor(() => expect(fetchChannelMessages).toHaveBeenCalledWith('admin@school.test', 'family-2'));
    expect(createFamilyChannel).toHaveBeenCalledWith('admin@school.test', 'student-2');
    expect(mockSetParams).toHaveBeenCalledWith({ familyStudentId: undefined });
  }, 60000);

  test('loads and shows the empty state when there are no conversations', async () => {
    await render(<MessagesScreen />);
    expect(await screen.findByText('No messages yet')).toBeTruthy();
    expect(fetchConversations).toHaveBeenCalledWith('admin@school.test', 'school_admin');
  });

  test('shows conversation rows once loaded', async () => {
    (fetchConversations as jest.Mock).mockReturnValue(mockConvosResponse([CONVO_A]));
    await render(<MessagesScreen />);
    expect(await screen.findByText('Teacher A')).toBeTruthy();
    expect(screen.getByText('Hi there')).toBeTruthy();
  });

  test('New opens the chooser menu (school_admin can create DM or channel)', async () => {
    const user = userEvent.setup();
    await render(<MessagesScreen />);
    await screen.findByText('No messages yet');

    await user.press(screen.getByTestId('messages-new-button'));

    expect(await screen.findByTestId('messages-new-dm-option')).toBeTruthy();
    expect(screen.getByTestId('messages-new-channel-option')).toBeTruthy();
  });

  test('New direct message opens the contacts modal and loads contacts', async () => {
    (fetchContacts as jest.Mock).mockReturnValue(mockConvosResponse([{ id: 'c1', email: 'parent.a@x.com', name: 'Parent A', role: 'parent' }]));
    const user = userEvent.setup();
    await render(<MessagesScreen />);
    await screen.findByText('No messages yet');

    await user.press(screen.getByTestId('messages-new-button'));
    await user.press(await screen.findByTestId('messages-new-dm-option'));

    expect(await screen.findByText('Parent A')).toBeTruthy();
    expect(fetchContacts).toHaveBeenCalledWith('admin@school.test', 'school_admin');
  });

  test('search filters the conversation list by name', async () => {
    const CONVO_B = { ...CONVO_A, otherEmail: 'teacher.b@x.com', otherName: 'Teacher B' };
    (fetchConversations as jest.Mock).mockReturnValue(mockConvosResponse([CONVO_A, CONVO_B]));
    const user = userEvent.setup();
    await render(<MessagesScreen />);
    await screen.findByText('Teacher A');

    await user.type(screen.getByTestId('messages-search-input'), 'Teacher B');

    await waitFor(() => {
      expect(screen.queryByText('Teacher A')).toBeNull();
      expect(screen.getByText('Teacher B')).toBeTruthy();
    });
  });
});

describe('MessagesScreen — student', () => {
  const CLASSMATE = { id: 's2', name: 'Bala', email: 'bala@s.test', role: 'student', context: 'Classmate' };

  test('starts a chat with a classmate without seeing their email, and a message that is not saved is given back', async () => {
    mockRole = 'student';
    fetchContacts.mockReturnValue(Promise.resolve({ ok: true, json: async () => [CLASSMATE] }));
    await render(<MessagesScreen />);
    await fireEvent.press(await screen.findByTestId('messages-new-button'));
    expect(await screen.findByText('Bala')).toBeTruthy();
    expect(screen.queryByText('bala@s.test')).toBeNull();
    await fireEvent.press(screen.getByTestId('messages-contact-bala@s.test'));

    sendMessageApi.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: 'You can only message people at your school.' }) });
    await fireEvent.changeText(await screen.findByLabelText('Message'), 'Hello');
    await fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Your message was not sent. You can only message people at your school.')).toBeTruthy();
    expect(screen.getByDisplayValue('Hello')).toBeTruthy();

    sendMessageApi.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'm1' }) });
    await fireEvent.press(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(screen.queryByDisplayValue('Hello')).toBeNull());
    expect(screen.queryByText(/was not sent/)).toBeNull();
  });
});

test.each(['teacher', 'parent', 'student', 'school_admin'])('a %s keeps every conversation the server returns, whatever the other role', async (role) => {
  mockRole = role;
  fetchConversations.mockReturnValue(mockConvosResponse(['student', 'teacher', 'parent', 'school_admin'].map((r) => ({
    ...CONVO_A, otherEmail: `${r}@x.com`, otherName: `Some ${r}`, otherRole: r,
  }))));
  await render(<MessagesScreen />);
  for (const r of ['student', 'teacher', 'parent', 'school_admin']) expect(await screen.findByText(`Some ${r}`)).toBeTruthy();
});
