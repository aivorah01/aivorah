/**
 * ChapterExercisesScreen - a chapter's practice, opened from the chapter card once every topic of the chapter is
 * done. Four parts: the Question bank (the questions printed at the end of the chapter; the student types or picks
 * an answer and Aivorah checks it), Illustrations (the chapter's worked examples), FAQs and the Assessment rubric.
 * Data: aivorah-learning-paths-service GET /chapter-exercises/:pdfFile, POST /chapter-exercises/:pdfFile/check.
 */
import React, { useMemo, useState, type ReactNode } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import Header from '../../../../components/common/Header';
import ScreenLayout from '../../../../components/common/ScreenLayout';
import { useTheme } from '../../../../context/ThemeContext';
import { makeStyles } from './styles';
import { useChapterExercises } from './hooks/useChapterExercises';
import ExerciseQuestion from './components/ExerciseQuestion';
import { Illustrations, Faqs, RubricView } from './components/PracticeParts';
import type { ChapterExercisesParams } from './types';

export default function ChapterExercisesScreen({ navigation, route }: any) {
  const params = (route?.params || {}) as ChapterExercisesParams;
  const { pdfFile, subject, grade, curriculum } = params;
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data, loading, error, answers, checks, check, retry } = useChapterExercises(pdfFile);
  const [tab, setTab] = useState<'questions' | 'illustrations' | 'faqs' | 'rubric'>('questions');
  const isIcse = /^(icse|isc|cisce)$/i.test(String(data?.curriculum || curriculum || ''));

  const chapterNo = data?.chapterNo ?? params.chapterNo;
  const chapterTitle = data?.chapterTitle ?? params.chapterTitle ?? '';
  const title = chapterNo ? `Chapter ${chapterNo} practice` : 'Chapter practice';
  const back = () => navigation.navigate('SubjectSyllabus', { subject, grade, curriculum, chapterTitle: params.chapterTitle });
  const total = data?.sections.reduce((n, s) => n + s.questions.length, 0) ?? 0;
  const answered = data ? data.sections.reduce((n, s, si) => n + s.questions.filter((q) =>
    Object.keys(answers).some((k) => k === `${si}:${q.number}` || k.startsWith(`${si}:${q.number}(`))).length, 0) : 0;

  const body = (mobileTitle?: ReactNode) => {
    if (loading) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
    if (error || !data) {
      return (
        <View style={styles.center} testID={error?.notReady ? 'exercises-not-ready' : 'exercises-error'}>
          <Feather name={error?.notReady ? 'book' : 'alert-circle'} size={34} color={colors.textMuted} />
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>{error?.message || 'Could not load the exercises.'}</Text>
          {!error?.notReady && (
            <TouchableOpacity style={[styles.btn, { backgroundColor: colors.primary }]} onPress={retry}>
              <Text style={styles.btnText}>Try again</Text>
            </TouchableOpacity>
          )}
        </View>
      );
    }
    const tabs = [
      { key: 'questions' as const, label: 'Question bank', count: total },
      { key: 'illustrations' as const, label: 'Illustrations', count: data.illustrations?.length || 0 },
      { key: 'faqs' as const, label: 'FAQs', count: data.faqs?.length || 0 },
      { key: 'rubric' as const, label: 'Assessment rubric', count: data.rubric?.criteria?.length ? null : 0 },
    ];
    return (
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {mobileTitle}
        <View style={[styles.intro, { borderColor: colors.borderColor, backgroundColor: colors.cardDark }]}>
          <Text style={[styles.introTitle, { color: colors.textMain }]}>
            {chapterTitle ? `Chapter ${chapterNo}: ${chapterTitle}` : title}
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {data.noBook ? 'Practice questions on the lessons of this chapter' : data.reworded ? 'The exercises of this chapter in your CBSE handbook, in simple words' : isIcse ? 'Practice from your ICSE study material' : 'The questions from the end of this chapter in your NCERT textbook'}{data.pageFrom ? ` (pages ${data.pageFrom}${data.pageTo && data.pageTo !== data.pageFrom ? `-${data.pageTo}` : ''} of the chapter)` : ''}. Write your answer and Aivorah will check it.
          </Text>
          <Text testID="exercises-progress" style={[styles.meta, { color: colors.textMuted }]}>{answered} of {total} answered</Text>
        </View>
        <View testID="practice-tabs" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {tabs.map((t) => {
            const on = tab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                testID={`practice-tab-${t.key}`}
                onPress={() => setTab(t.key)}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1,
                  borderColor: on ? colors.primary : colors.borderColor, backgroundColor: on ? colors.primary : colors.cardDark }}
              >
                <Text style={{ color: on ? '#fff' : colors.textMain, fontWeight: '600' }}>
                  {t.label}{t.count ? ` (${t.count})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {tab === 'illustrations' && <Illustrations items={data.illustrations || []} colors={colors} />}
        {tab === 'faqs' && <Faqs items={data.faqs || []} colors={colors} />}
        {tab === 'rubric' && <RubricView rubric={data.rubric} colors={colors} />}
        {tab === 'questions' && !data.sections.length && (
          <Text testID="practice-questions-empty" style={[styles.emptyText, { color: colors.textMuted }]}>This chapter prints no end-of-chapter questions.</Text>
        )}
        {tab === 'questions' && data.sections.map((s, si) => (
          <View key={`${si}-${s.heading}`} style={{ gap: 10 }}>
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, { color: colors.textMain }]}>{s.heading}</Text>
              {!!s.instructions && <Text style={[styles.meta, { color: colors.textMuted }]}>{s.instructions}</Text>}
            </View>
            {s.questions.map((q) => (
              <ExerciseQuestion
                key={`${si}-${q.number}`}
                sectionIndex={si}
                q={q}
                subject={data.subject}
                colors={colors}
                isDark={isDark}
                styles={styles}
                answers={answers}
                checks={checks}
                onCheck={check}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    );
  };

  return (
    <ScreenLayout>
      <View style={styles.screen}>
        <Header
          title={title}
          subtitle={`${subject} · ${curriculum} · ${grade}`}
          showBack
          onBack={back}
          onMenuPress={() => navigation.openDrawer()}
          renderContent={(mobileTitle) => body(mobileTitle)}
        />
      </View>
    </ScreenLayout>
  );
}
