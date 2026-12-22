import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { radius } from '../../theme';
import type { AppColors } from '../../theme';

/** Help Center shortcut to Messages: help from a person at school, not from Aivorah. */
export default function MessagePeopleCard({ colors, text, onPress }: { colors: AppColors; text: string; onPress: () => void }) {
  const accent = colors.primary || colors.accentYellow;
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Message someone at school" activeOpacity={0.75} onPress={onPress}
      style={[styles.card, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]}>
      <Feather name="message-square" size={22} color={accent} />
      <View style={styles.copy}>
        <Text style={[styles.title, { color: colors.textMain }]}>Message someone at school</Text>
        <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
      </View>
      <Feather name="arrow-right" size={18} color={accent} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: radius.lg, padding: 16, marginTop: 12 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 15, fontWeight: '700' },
  text: { fontSize: 13, lineHeight: 19 },
});
