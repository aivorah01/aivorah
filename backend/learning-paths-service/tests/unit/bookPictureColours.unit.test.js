const { storedAsInk, convertArgs } = require('../../scripts/lib/bookPictures.cjs');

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
  test('a JPEG 2000 print-colour picture keeps its black ink; other pictures are converted directly', () => {
    const jp2 = convertArgs({ ext: 'jp2', cmyk: true, negate: true }, 'a.jp2', 'a.png').join(' ');
    expect(jp2).toContain('-separate +channel -set colorspace CMYK -combine');
    expect(jp2).not.toContain('-negate');
    expect(convertArgs({ ext: 'jpg', cmyk: true, negate: true }, 'a.jpg', 'a.png').join(' ')).toMatch(/^a.jpg -negate -colorspace sRGB/);
    expect(convertArgs({ ext: 'jpg', cmyk: false, negate: false }, 'a.jpg', 'a.png').join(' ')).toMatch(/^a.jpg -colorspace sRGB/);
  });
});
