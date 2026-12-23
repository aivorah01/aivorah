// Integration test for the real, refactored HelpSupportScreen: renders the
// full screen tree (hooks + components wired together) for both the
// Teacher and School Admin personas that share this screen, mocking only
// the network boundary (supportApi) and app-wide context/nav chrome.

import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { act, render, screen, userEvent, waitFor, fireEvent, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HelpSupportScreen from '../../HelpSupportScreen';
import * as supportApi from '../../../../../features/support/supportApi';
import { teacherDarkColors, teacherLightColors } from '../../../../../theme';

Platform.OS = 'web';
jest.setTimeout(90_000);

jest.mock('../../../../../hooks/usePollWhileFocused', () => ({ usePollWhileFocused: jest.fn() }));
jest.mock('../../../../../features/support/supportApi');

let mockUser = { email: 'teacher@example.com', name: 'Jane Doe', role: 'teacher' };
let mockColors = teacherLightColors;
let mockWidth = 1200;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true, default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));
jest.mock('../../../../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('../../../../../context/ThemeContext', () => ({
  useTheme: () => ({
    colors: mockColors,
  }),
}));

jest.mock('../../../../../components/common/Header', () => {
  const { View: RNView } = require('react-native');
  return { __esModule: true, default: () => <RNView testID="header-stub" /> };
});
jest.mock('../../../../../components/common/ScreenLayout', () => {
  const { View: RNView } = require('react-native');
  return { __esModule: true, default: ({ children }: any) => <RNView>{children}</RNView> };
});

const navigation = { openDrawer: jest.fn() };

beforeEach(() => AsyncStorage.clear()); // the chat is remembered between visits

describe('HelpSupportScreen — teacher persona', () => {
  beforeEach(() => {
    mockUser = { email: 'teacher@example.com', name: 'Jane Doe', role: 'teacher' };
    mockColors = teacherLightColors;
    mockWidth = 1200;
  });
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('renders the teacher FAQ list and hero search', async () => {
    await render(<HelpSupportScreen navigation={navigation} />);
    expect(screen.getByPlaceholderText('Search questions...')).toBeTruthy();
    expect(screen.getByText('How do I create an assignment for all students?')).toBeTruthy();
  });

  test('searching filters the FAQ list down to matching results', async () => {
    await render(<HelpSupportScreen navigation={navigation} />);

    await fireEvent.changeText(screen.getByPlaceholderText('Search questions...'), 'parents');

    expect(screen.getByText('Can I message parents directly?')).toBeTruthy();
    expect(screen.queryByText('How is student progress calculated?')).toBeNull();
  });

  test('filters by category and keeps the original answer tied to the accordion', async () => {
    await render(<HelpSupportScreen navigation={navigation} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Grading & Progress' }));
    expect(screen.queryByText('Can I message parents directly?')).toBeNull();
    const question = 'How is student progress calculated?';
    await fireEvent.press(screen.getByRole('button', { name: question, expanded: false }));
    expect(screen.getByText(/^Progress = completed topics/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: question, expanded: true }));
    expect(screen.queryByText(/^Progress = completed topics/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search help topics'), 'parents');
    expect(screen.getByText('No matching questions')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Can I message parents directly?')).toBeTruthy();
  });

  test('opening the chat and sending a message shows the reply from the service', async () => {
    (supportApi.sendChatMessage as jest.Mock).mockResolvedValueOnce('Here is how grading works.');
    await render(<HelpSupportScreen navigation={navigation} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Chat with AI' }));
    expect(screen.getByText('Connection not yet checked')).toBeTruthy();
    const input = screen.getByPlaceholderText('Ask about assignments, grading, students...');
    await fireEvent.changeText(input, 'How does grading work?');
    await fireEvent.press(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(screen.getByText('Here is how grading works.')).toBeTruthy());
    expect(supportApi.sendChatMessage).toHaveBeenCalledWith('How does grading work?', 'Jane', expect.objectContaining({ role: 'teacher' }));
    expect(screen.getByText('Connected on last reply')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close chat' }));
    expect(screen.queryByLabelText('Ask a question')).toBeNull();
  });

  test('sends a suggested question and shows a genuine connection failure', async () => {
    (supportApi.sendChatMessage as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await render(<HelpSupportScreen navigation={navigation} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Chat with AI' }));
    await fireEvent.press(screen.getByRole('button', { name: 'How does AI grading work?' }));
    expect(supportApi.sendChatMessage).toHaveBeenCalledWith('How does AI grading work?', 'Jane', expect.objectContaining({ role: 'teacher' }));
    expect(await screen.findByText('Could not reach support. Please try again.')).toBeTruthy();
    expect(screen.getByText('Connection failed')).toBeTruthy();
    expect(screen.getByLabelText('Ask a question')).toBeTruthy();
  });

  test('submitting a support ticket shows the inline success confirmation, not a native alert', async () => {
    (supportApi.submitTicket as jest.Mock).mockResolvedValueOnce(undefined);
    await render(<HelpSupportScreen navigation={navigation} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Submit Ticket' }));
    await fireEvent.changeText(screen.getByLabelText('Subject (required)'), 'Cannot log in');
    await fireEvent.changeText(screen.getByLabelText('Describe your issue (required)'), 'It just spins.');
    await fireEvent.press(within(screen.getByTestId('teacher-support-ticket')).getByRole('button', { name: 'Submit Ticket' }));

    await waitFor(() => expect(screen.getByText('Ticket Submitted!')).toBeTruthy());
    expect(supportApi.submitTicket).toHaveBeenCalledWith('teacher@example.com', 'Cannot log in', 'It just spins.');
  });

  test('a failed ticket submission shows the inline error instead of hanging or crashing', async () => {
    (supportApi.submitTicket as jest.Mock).mockRejectedValueOnce(new Error('Email service not configured.'));
    await render(<HelpSupportScreen navigation={navigation} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Submit Ticket' }));
    const submit = within(screen.getByTestId('teacher-support-ticket')).getByRole('button', { name: 'Submit Ticket' });
    await fireEvent.press(submit);
    expect(screen.getByText('Please enter a subject.')).toBeTruthy();
    expect(supportApi.submitTicket).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Subject (required)'), 'Cannot log in');
    await fireEvent.press(submit);
    expect(screen.getByText('Please describe your issue.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Describe your issue (required)'), 'It just spins.');
    await fireEvent.press(submit);

    await waitFor(() => expect(screen.getByText('Email service not configured.')).toBeTruthy());
  });

  test.each([[390, true], [768, false], [1200, false], [1920, false]])('selects responsive styles at %i px', async (width, compact) => {
    mockWidth = width;
    mockColors = compact ? teacherDarkColors : teacherLightColors;
    await render(<HelpSupportScreen navigation={navigation} />);
    expect(StyleSheet.flatten(screen.getByTestId('teacher-support-options').props.style).flexDirection).toBe(compact ? 'column' : 'row');
    const search = screen.getByLabelText('Search help topics');
    await fireEvent(search, 'focus');
    expect(StyleSheet.flatten(search.parent?.props.style).outlineColor).toBe(mockColors.accentOrange);
    await fireEvent.press(screen.getByRole('button', { name: 'Chat with AI' }));
    expect(StyleSheet.flatten(screen.getByTestId('teacher-support-chat').props.style)).toMatchObject({
      height: compact ? '100%' : 670, backgroundColor: mockColors.cardDark,
    });
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
  });

  test('guards pending ticket submission against repeated presses', async () => {
    let finish: () => void = () => {};
    (supportApi.submitTicket as jest.Mock).mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
    await render(<HelpSupportScreen navigation={navigation} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Submit Ticket' }));
    await fireEvent.changeText(screen.getByLabelText('Subject (required)'), 'Subject');
    await fireEvent.changeText(screen.getByLabelText('Describe your issue (required)'), 'Details');
    const dialog = within(screen.getByTestId('teacher-support-ticket'));
    await fireEvent.press(dialog.getByRole('button', { name: 'Submit Ticket' }));
    const sending = dialog.getByRole('button', { name: 'Submitting…' });
    expect(sending).toBeDisabled();
    await fireEvent.press(sending);
    expect(supportApi.submitTicket).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(dialog.getByText('Ticket Submitted!')).toBeTruthy();
  });
});

describe('HelpSupportScreen — school_admin persona', () => {
  beforeEach(() => {
    mockUser = { email: 'admin@example.com', name: 'Admin User', role: 'school_admin' };
  });
  afterEach(() => {
    jest.clearAllMocks();
  });

  test('renders the school-admin FAQ list instead of the teacher one', async () => {
    await render(<HelpSupportScreen navigation={navigation} />);
    expect(screen.getByText('How do I add a student?')).toBeTruthy();
    expect(screen.queryByText('How do I create an assignment for all students?')).toBeNull();
  });

  test('chat uses the school-admin placeholder and greeting', async () => {
    const user = userEvent.setup();
    await render(<HelpSupportScreen navigation={navigation} />);

    await user.press(screen.getByText('Aivorah 24/7'));
    expect(screen.getByPlaceholderText('Ask about students, teachers, imports...')).toBeTruthy();
  });
});
