import React from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../../theme';
import { spacing } from '../../../../../theme';
import AITeacherPanel from '../../../ai-teacher/components/AITeacherPanel';
import { makeStyles } from '../styles';

// Ask Aivorah: only the AI Teacher card, across the full content width. Practice This Skill
// has its own page (PracticeSkillScreen) and the book stays in the View in Book tab.
export default function AskTab({
  topic,
  chapter,
  grade,
  subject,
  chapterIndex,
  colors,
  styles,
}: {
  topic: any;
  chapter: any;
  grade: string;
  subject: string;
  curriculum: string;
  chapterIndex: number;
  colors: AppColors;
  styles: ReturnType<typeof makeStyles>;
}) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.dualPane}>
      <View style={styles.leftPaneFull}>
        <ScrollView
          style={styles.leftScroll}
          contentContainerStyle={{ padding: width < 768 ? spacing.md : spacing.xl, flexGrow: 1, gap: spacing.lg }}
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="handled"
          testID="ask-tab-scroll"
        >
        <View style={[styles.contextPill, { backgroundColor: colors.primary + '18', maxWidth: '100%' }]}>
          <Feather name="zap" size={11} color={colors.primary} />
          <Text style={[styles.contextPillText, { color: colors.primary, flexShrink: 1 }]}>
            Context loaded: {grade} · {subject} · Unit {chapterIndex + 1} · {topic.name}
          </Text>
        </View>
        {/* AI Teacher: typed or spoken questions about this topic, answered aloud on a teaching board.
            Keyed by topic so a new topic starts a fresh conversation. Capped so it stays readable on TVs. */}
        <View style={{ width: '100%', maxWidth: 1280, alignSelf: 'center' }}>
          <AITeacherPanel
            key={`${subject}|${chapter?.title || ''}|${topic.name}`}
            context={{ subject, chapter: chapter?.title || undefined, topic: topic.name }}
            colors={colors}
          />
        </View>
        </ScrollView>
      </View>
    </View>
  );
}
