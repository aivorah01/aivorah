const { storedAsInk } = require('../../scripts/lib/bookPictures.cjs');

describe('book picture colours', () => {
  test('print-colour pictures are turned back, or they show as black negatives', () => {
    expect(storedAsInk('<< /Filter /DCTDecode /ColorSpace /DeviceCMYK >>', 'DeviceCMYK')).toBe(true);
    expect(storedAsInk('<< /Filter /JPXDecode /Decode[0 1 0 1 0 1 0 1] >>', 'DeviceCMYK')).toBe(true);
  });
  test('pictures already stored reversed, and ordinary RGB or gray ones, are left alone', () => {
    expect(storedAsInk('<< /Decode [1 0 1 0 1 0 1 0] >>', 'DeviceCMYK')).toBe(false);
    expect(storedAsInk('<< /Decode [1.0 0.0 1.0 0.0] >>', 'DeviceCMYK')).toBe(false);
    expect(storedAsInk('<< >>', 'DeviceRGB')).toBe(false);
    expect(storedAsInk('<< >>', 'DeviceGray')).toBe(false);
  });
});
