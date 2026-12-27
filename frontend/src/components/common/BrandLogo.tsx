import React from 'react';
import { Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { StyleProp, TextProps, ViewStyle } from 'react-native';
import { useTheme } from '../../context/ThemeContext';

// Both platforms show the same official artwork; the website loads a smaller copy of it (70 KB, not 4.5 MB).
const WEB_LOGO = { uri: '/brand/aivorah-tree-logo-512.webp' };
const NATIVE_LOGO = require('../../../public/brand/aivorah-tree-logo.png');

// The visible artwork spans rows 24 through 1707 of the 2048px square canvas.
const LOGO_OFFSET = (2048 - 24 - 1708) / (2 * 2048);
const lightInk = ['#A21B80', '#AE2555', '#AC3F1E', '#A84D09', '#88630B', '#267343', '#126481'];
const darkInk = ['#F07BCB', '#FB88A3', '#FB9873', '#FFB055', '#F5CD62', '#83D398', '#65C9E4'];

interface Props {
  /** Rendered size of the square logo canvas in px. */
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function BrandLogo({ height, style, testID = 'brand-logo' }: Props) {
  const { width: viewport } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const responsiveHeight = viewport < 768 ? 28 : viewport < 1024 ? 34 : viewport < 1920 ? 38 : 44;
  const size = height ?? (isWeb ? responsiveHeight : 32);
  return (
    <View testID={testID} style={[styles.logo, style]}>
      <Image
        testID={`${testID}-image`}
        source={isWeb ? WEB_LOGO : NATIVE_LOGO}
        style={{ width: size, height: size, transform: [{ translateY: size * LOGO_OFFSET }] }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
        // Decorative: the "Aivorah" text next to it (or the parent button's
        // label) already names the brand for screen readers.
        accessible={false}
      />
    </View>
  );
}

export function BrandLockup({ children, height, style }: Pick<Props, 'height' | 'style'> & { children: React.ReactNode }) {
  return (
    <View style={[styles.lockup, style]}>
      <BrandLogo height={height} />
      {children}
    </View>
  );
}

export function BrandWordmark({ children = 'Aivorah', dark, style, ...props }: Omit<TextProps, 'children'> & {
  children?: string;
  dark?: boolean;
}) {
  const { isDark } = useTheme();
  const ink = (dark ?? isDark) ? darkInk : lightInk;
  const name = children.slice(0, 7);
  return (
    <Text {...props} style={[styles.wordmark, style]}>
      {Array.from(name, (letter, index) => <Text key={index} style={{ color: ink[index] }}>{letter}</Text>)}
      {children.slice(name.length)}
    </Text>
  );
}

const styles = StyleSheet.create({
  logo: { flexShrink: 0 },
  lockup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wordmark: { includeFontPadding: false },
});
