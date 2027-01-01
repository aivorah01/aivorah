// Create Assignment popup: the options in the client's priority order, Prepare Worksheet first.
import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Platform } from 'react-native';

// Preparing a worksheet is a website feature; the component reads the platform when it loads.
jest.replaceProperty(Platform, 'OS', 'web' as any);
// eslint-disable-next-line @typescript-eslint/no-require-imports -- must load after the platform is set
const { CreationModeSelector } = require('../../components/CreationModeSelector') as typeof import('../../components/CreationModeSelector');

// Prepare Worksheet is web-only (the phone app shows a "use the web app" alert),
// so this file renders the web build. See CreationModeSelector.tsx (IS_WEB).
jest.mock('react-native/Libraries/Utilities/Platform', () => ({
  __esModule: true,
  default: { OS: 'web', select: (obj: any) => obj.web ?? obj.default ?? obj.ios },
  OS: 'web',
  select: (obj: any) => obj.web ?? obj.default ?? obj.ios,
}));

const colors: any = { textDim: '#999', textMain: '#111' };

test('options are Prepare Worksheet, Upload Worksheet, Generate AI Assignment, Bulk Upload; Prepare Worksheet opens its page', async () => {
  const onPrepareWorksheet = jest.fn();
  const setCreateMode = jest.fn();
  const user = userEvent.setup();
  await render(
    <CreationModeSelector
      isIBPYP={false} gold="#c90" colors={colors}
      setCreateMode={setCreateMode} setType={jest.fn()} setUploadStep={jest.fn()}
      uploadScrollRef={{ current: null }} setBulkPhase={jest.fn()} setBulkItems={jest.fn()}
      onPrepareWorksheet={onPrepareWorksheet}
    />,
  );
  const titles = screen.getAllByText(/^(Generate AI Assignment|Upload Worksheet \(PDF \/ Image\)|Bulk Upload \(Multiple Worksheets\)|Prepare Worksheet)$/)
    .map((t) => t.props.children);
  expect(titles).toEqual(['Prepare Worksheet', 'Upload Worksheet (PDF / Image)', 'Generate AI Assignment', 'Bulk Upload (Multiple Worksheets)']);
  expect(screen.getByText('Create and edit a worksheet in a Word-style editor, then assign it to students.')).toBeTruthy();

  await user.press(screen.getByTestId('create-mode-prepare-worksheet'));
  expect(onPrepareWorksheet).toHaveBeenCalledTimes(1);
  expect(setCreateMode).not.toHaveBeenCalled();
});
