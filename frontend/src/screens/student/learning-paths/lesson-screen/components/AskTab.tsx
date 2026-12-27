import React, { useRef } from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../../theme';
import { fonts, radius, spacing } from '../../../../../theme';
import AITeacherPanel from '../../../ai-teacher/components/AITeacherPanel';
import CoachBuddy from './CoachBuddy';
import { makeStyles } from '../styles';
import TopicPractice, { lessonTextOf, type CoachRequest } from '../../practice-followup/components/TopicPractice';

// Ask Aivorah: the AI Teacher card, across the full content width. Opened from a Test Report's
// "Explain This Question" / "Practise This Skill", the coach for that wrong question is above it.
// The book stays in the View in Book tab.
export default function AskTab({
  coachRequest,
  onBackToReport,
  topicId,
  topic,
  chapter,
  grade,
  subject,
  chapterIndex,
  colors,
  styles,
}: {
  coachRequest?: CoachRequest | null;
  onBackToReport?: (attemptId: string) => void;
  topicId?: string;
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
  const scroller = useRef<ScrollView>(null);
  const teacherTop = useRef(0);
  return (
    <View style={styles.dualPane}>
      <View style={styles.leftPaneFull}>
        <ScrollView
          ref={scroller}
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
        {!!coachRequest && (
          <View style={{ width: '100%', maxWidth: 1280, gap: spacing.md, alignSelf: 'center', padding: spacing.md, borderWidth: 1, borderRadius: radius.lg, borderColor: colors.borderColor, backgroundColor: colors.cardDark }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Feather name="target" size={18} color={colors.primary} />
              <Text accessibilityRole="header" style={{ color: colors.textHeading, fontFamily: fonts.title, fontSize: 19, fontWeight: '700', flexShrink: 1 }}>Practice This Skill</Text>
            </View>
            <CoachBuddy colors={colors} onTalk={() => scroller.current?.scrollTo({ y: teacherTop.current, animated: true })} />
            <TopicPractice
              request={coachRequest}
              topicName={topic.name}
              subject={subject}
              topicId={topicId}
              lessonText={lessonTextOf(topic)}
              colors={colors}
              onBackToReport={(id) => onBackToReport?.(id)}
            />
          </View>
        )}
        {/* AI Teacher: typed or spoken questions about this topic, answered aloud on a teaching board.
            Keyed by topic so a new topic starts a fresh conversation. Capped so it stays readable on TVs. */}
        <View onLayout={(e) => { teacherTop.current = e.nativeEvent.layout.y; }} style={{ width: '100%', maxWidth: 1280, alignSelf: 'center' }}>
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
