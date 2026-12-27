// The Aivorah tree logo: keeps the image's aspect ratio at any height and
// is shown as-is (no white tile) on both light and dark themes.
import React from 'react';
import fs from 'fs';
import path from 'path';
import { Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import BrandLogo, { BrandWordmark } from '../BrandLogo';

let mockIsDark = false;
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => ({ isDark: mockIsDark }),
}));

beforeEach(() => { mockIsDark = false; });

test('renders the tree logo at the requested height, keeping its aspect ratio', async () => {
  await render(<BrandLogo height={40} />);
  const img = screen.getByTestId('brand-logo-image');
  expect(StyleSheet.flatten(img.props.style)).toMatchObject({ height: 40, width: 40 });
  expect(StyleSheet.flatten(img.props.style).transform[0].translateY).toBeCloseTo(40 * 158 / 2048);
  expect(img.props.resizeMode).toBe('contain');
});

test('uses the same logo file as the homepage on web', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  try {
    await render(<BrandLogo height={28} />);
    const img = screen.getByTestId('brand-logo-image');
    expect(img.props.source).toEqual({ uri: '/brand/aivorah-tree-logo-512.webp' });
    expect(StyleSheet.flatten(img.props.style)).toMatchObject({ height: 28, width: 28 });
    expect(img.props.resizeMode).toBe('contain');
  } finally {
    platform.restore();
  }
});

test.each([false, true])('shows the logo with no background tile (dark theme: %s)', async (dark) => {
  mockIsDark = dark;
  await render(<BrandLogo height={30} />);
  const style = StyleSheet.flatten(screen.getByTestId('brand-logo').props.style) || {};
  expect(style.backgroundColor).toBeUndefined();
  expect(style.padding).toBeUndefined();
});

test('is hidden from screen readers (the wordmark names the brand)', async () => {
  await render(<BrandLogo testID="x" />);
  expect(screen.getByTestId('x-image').props.accessible).toBe(false);
});

test('the native splash and web logo share the official square asset', () => {
  const root = path.resolve(__dirname, '../../../..');
  const { expo } = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  expect(expo.splash.image).toBe('./public/brand/aivorah-tree-logo.png');
  const png = fs.readFileSync(path.join(root, expo.splash.image));
  expect(png.readUInt32BE(16)).toBe(2048);
  expect(png.readUInt32BE(20)).toBe(2048);
});

test.each([[false, '#A21B80', '#126481'], [true, '#F07BCB', '#65C9E4']] as const)(
  'uses a multicolor wordmark (dark theme: %s)', async (dark, first, last) => {
    mockIsDark = dark;
    await render(<BrandWordmark testID="wordmark">Aivorah Admin</BrandWordmark>);
    const wordmark = screen.getByTestId('wordmark');
    expect(screen.getByText('Aivorah Admin')).toBeTruthy();
    expect(wordmark.props.children[0][0].props.style.color).toBe(first);
    expect(wordmark.props.children[0][6].props.style.color).toBe(last);
  },
);
