import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../../../context/AuthContext';
import type { AppColors } from '../../../../../theme';
import { fonts, radius, spacing } from '../../../../../theme';
import { teacherAvatar } from '../../../ai-teacher/utils/buddyAvatar';

// The student's own Learning Buddy at the top of the wrong-question coach. The buddy that talks is the
// AI Teacher further down the Ask Aivorah tab; "Talk to …" goes there.
export default function CoachBuddy({ colors, onTalk }: { colors: AppColors; onTalk: () => void }) {
  const { user } = useAuth();
  const buddy = teacherAvatar((user as any)?.learningBuddy);
  return (
    <View testID="coach-buddy" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceSubtle }}>
      <Image source={buddy.source} accessibilityLabel={`${buddy.name}, your Learning Buddy`} resizeMode="contain" style={{ width: 96, height: 96 }} />
      <View style={{ flex: 1, gap: spacing.sm, alignItems: 'flex-start' }}>
        <Text style={{ color: colors.textHeading, fontFamily: fonts.title, fontSize: 17, fontWeight: '700' }}>{buddy.name}, your Learning Buddy</Text>
        <Text style={{ color: colors.textMain, fontSize: 15, lineHeight: 22 }}>Let’s work on this question together. You can also ask me about this topic out loud.</Text>
        <TouchableOpacity onPress={onTalk} accessibilityRole="button" testID="coach-buddy-talk"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: 999, borderWidth: 1, borderColor: colors.primary }}>
          <Feather name="mic" size={16} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '700' }}>Talk to {buddy.name}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
