// Phone app: Prepare Worksheet is web-only, so tapping it explains that instead of opening the editor.
import React from 'react';
import { Alert } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';
import { CreationModeSelector } from '../../components/CreationModeSelector';

const colors: any = { textDim: '#999', textMain: '#111' };

test('on the phone, Prepare Worksheet shows the web-only message and does not open the page', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const onPrepareWorksheet = jest.fn();
  const user = userEvent.setup();
  await render(
    <CreationModeSelector
      isIBPYP={false} gold="#c90" colors={colors}
      setCreateMode={jest.fn()} setType={jest.fn()} setUploadStep={jest.fn()}
      uploadScrollRef={{ current: null }} setBulkPhase={jest.fn()} setBulkItems={jest.fn()}
      onPrepareWorksheet={onPrepareWorksheet}
    />,
  );
  await user.press(screen.getByTestId('create-mode-prepare-worksheet'));
  expect(onPrepareWorksheet).not.toHaveBeenCalled();
  expect(alertSpy).toHaveBeenCalledWith('Prepare Worksheet', 'This feature is available on the Aivorah web app.', expect.any(Array));
  alertSpy.mockRestore();
});
