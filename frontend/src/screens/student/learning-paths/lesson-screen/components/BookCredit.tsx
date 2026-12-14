import React from 'react';
import { Text, Linking } from 'react-native';
import type { AppColors } from '../../../../../theme';

/**
 * Credit line for an openly licensed book (for example an OpenStax chapter shown for an ISC lesson). The licence
 * (CC BY) asks that every view of the book names its source and licence, so this sits with each book view.
 * Renders nothing for books without a credit (NCERT books, the ICSE study book, a teacher's book).
 */
export default function BookCredit({ topic, colors }: { topic: any; colors: AppColors }) {
  if (!topic?.bookCredit) return null;
  const open = (url?: string) => () => { if (url) Linking.openURL(url).catch(() => {}); };
  return (
    <Text testID="book-credit" style={{ fontSize: 11, lineHeight: 16, color: colors.textMuted }}>
      {topic.bookCredit}
      {topic.bookCreditUrl ? (
        <Text style={{ color: colors.primary, fontWeight: '700' }} onPress={open(topic.bookCreditUrl)} accessibilityRole="link">
          {' '}Source
        </Text>
      ) : null}
      {topic.bookLicenceUrl ? (
        <Text style={{ color: colors.primary, fontWeight: '700' }} onPress={open(topic.bookLicenceUrl)} accessibilityRole="link">
          {' '}· Licence
        </Text>
      ) : null}
    </Text>
  );
}
