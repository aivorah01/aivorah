/**
 * Practice This Skill as its own page. A Test Report's "Explain This Question" / "Practise This
 * Skill" open the lesson's Ask Aivorah tab; this page shows the same coach (TopicPractice →
 * QuestionCoach) when the lesson isn't known (after a page refresh) and for saved links.
 * Back returns to that exact Test Report.
 */
import React, { useMemo } from 'react';
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../../context/ThemeContext';
import Header from '../../../../components/common/Header';
import ScreenLayout from '../../../../components/common/ScreenLayout';
import { fonts, radius, spacing } from '../../../../theme';
import TopicPractice, { type CoachRequest } from './components/TopicPractice';

export default function PracticeSkillScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const p = route?.params || {};
  const { subject = '', grade = '', topicName = '', topicId, chapterIndex, chapterTitle, lessonText } = p;
  const request = useMemo<CoachRequest | null>(() => (p.attemptId && Number.isInteger(Number(p.questionIndex)) && (p.coachMode === 'explain' || p.coachMode === 'practice')
    ? { attemptId: String(p.attemptId), questionIndex: Number(p.questionIndex), mode: p.coachMode, nonce: p.followupNonce }
    : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [p.attemptId, p.questionIndex, p.coachMode, p.followupNonce]);

  // Back to the Test Report this came from (Quiz reopens it by attempt id, so its results stay).
  const backToReport = (attemptId?: string) => {
    const back = p.followupReturn?.params;
    const id = attemptId || request?.attemptId;
    if (back && id) navigation.navigate('Quiz', { ...back, openAttemptId: id, openNonce: Date.now() });
    else navigation.goBack();
  };

  const unit = chapterIndex != null && chapterIndex !== '' ? `Unit ${Number(chapterIndex) + 1}` : '';
  const context = [unit, chapterTitle || topicName].filter(Boolean).join(' · ');
  const pad = width < 768 ? spacing.md : spacing.xl;

  return (
    <ScreenLayout>
      <View style={{ flex: 1, backgroundColor: colors.bgDark }}>
        <Header
          title="Practice This Skill"
          subtitle="Learn from your mistakes and master the concept."
          compactMobileTitle
          showBack
          onBack={() => backToReport()}
          onMenuPress={() => navigation.openDrawer?.()}
        />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: pad, gap: spacing.lg, flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            testID="practice-skill-scroll"
          >
            <View style={{ width: '100%', maxWidth: 1280, alignSelf: 'center', gap: spacing.lg }}>
              {!!(grade || subject) && (
                <View testID="practice-skill-context" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.lg, borderColor: colors.borderColor, backgroundColor: colors.cardDark }}>
                  <Feather name="layers" size={20} color={colors.primary} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ color: colors.textHeading, fontSize: 15, fontWeight: '700' }}>{[grade, subject].filter(Boolean).join(' · ')}</Text>
                    {!!context && <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 13, marginTop: 2 }}>{context}</Text>}
                  </View>
                </View>
              )}
              {/* The existing Practice This Skill coach, unchanged, now page-wide */}
              <View style={{ width: '100%', gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.lg, borderColor: colors.borderColor, backgroundColor: colors.cardDark }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Feather name="target" size={18} color={colors.primary} />
                  <Text accessibilityRole="header" style={{ color: colors.textHeading, fontFamily: fonts.title, fontSize: 19, fontWeight: '700', flexShrink: 1 }}>Practice This Skill with Aivorah</Text>
                </View>
                <TopicPractice
                  request={request}
                  topicName={topicName}
                  subject={subject}
                  topicId={topicId}
                  lessonText={typeof lessonText === 'string' ? lessonText : undefined}
                  colors={colors}
                  onBackToReport={(id) => backToReport(id)}
                />
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenLayout>
  );
}
