import { Platform } from 'react-native';

/**
 * Flex for a card inside a WRAPPING row (`flexWrap: 'wrap'`).
 *
 * `flex: 1` means flex-basis 0. Browsers handle that in a wrapping row, but
 * Yoga (Android / iOS) mis-measures the wrapped lines: cards stretch very tall
 * and the sections below draw over them (seen on Student Progress). On phones
 * the card starts from its content size and grows to fill the line instead;
 * keep the card's own minWidth to control how many fit per line.
 */
export const WRAP_FLEX = Platform.OS === 'web'
  ? ({ flex: 1 } as const)
  : ({ flexGrow: 1, flexShrink: 1, flexBasis: 'auto' } as const);
