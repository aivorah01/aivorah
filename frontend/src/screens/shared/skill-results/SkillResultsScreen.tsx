/**
 * Skill Results: how each student answers. The practice tests in My Learning
 * Paths (every class and subject) and the Skill Checks are one result, as bars.
 * The page opens on the students (a parent: the children); choosing one shows
 * everything that student has done. Teachers see their classes and read written
 * answers; school admins see their school; both can compare classes in charts. The server decides who is visible.
 * Progress pages open one student here with { learnerId, learnerName };
 * a parent's tip in the bell also gives the topic.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { skillResultsApi } from '../../../features/assessment/api';
import { practiceApi } from '../../../features/practice/api';
import { Btn, LoadBox, makeUi } from '../../../features/assessment/ui';
import type { Review, ReviewScore } from '../../../features/assessment/types';
import type { PracticeDetail, PracticeList } from '../../../features/practice/types';
import { byClass, classOf } from '../../../features/practice/classOf';
import ResultCharts from '../../../features/practice/ResultCharts';
import PracticeTable from './components/PracticeTable';
import PracticeView from './components/PracticeView';
import ReviewQueue from './components/ReviewQueue';

const SUBTITLE: Record<string, string> = {
  parent: 'Choose a child to see everything they have done',
  teacher: 'Choose a student to see everything they have done',
  school_admin: 'Choose a class and a student to see everything they have done',
};
type Tab = 'students' | 'charts' | 'reviews';

export default function SkillResultsScreen({ navigation, route }: any) {
  const { learnerId, learnerName, topic } = route?.params ?? {};
  // The drawer keeps this page mounted: another student opens it afresh.
  return <Results key={`${learnerId || 'all'} ${topic || ''}`} navigation={navigation} topic={String(topic || '')} linked={learnerId ? { id: String(learnerId), name: String(learnerName || '') } : null} />;
}

function Results({ navigation, topic, linked }: { navigation: any; topic: string; linked: { id: string; name: string } | null }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const ui = useMemo(() => makeUi(colors), [colors]);
  const isTeacher = user?.role === 'teacher';
  const isParent = user?.role === 'parent';
  const [tab, setTab] = useState<Tab>('students');
  const [group, setGroup] = useState('');
  const [practice, setPractice] = useState<PracticeList | null>(null);
  const [practiceError, setPracticeError] = useState('');
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [open, setOpen] = useState<{ id: string; name: string } | null>(linked);
  const [find, setFind] = useState(topic);
  const scroller = useRef<ScrollView>(null);

  const loadPractice = useCallback(async () => {
    setPracticeError('');
    try { setPractice(await practiceApi.learners(isParent)); } catch (err: any) { setPracticeError(err?.message || 'Could not load the results.'); }
  }, [isParent]);
  const loadReviews = useCallback(async () => {
    setReviewError('');
    try { setReviews(await skillResultsApi.reviews()); } catch (err: any) { setReviewError(err?.message || 'Could not load the answers.'); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the page opens
  useEffect(() => { void loadPractice(); if (isTeacher) void loadReviews(); }, [loadPractice, loadReviews, isTeacher]);

  const top = () => scroller.current?.scrollTo?.({ y: 0, animated: false });
  const show = (l: { id: string; name: string } | null, topic = '') => {
    setOpen(l); setFind(topic); top();
    if (!l && linked) navigation?.setParams?.({ learnerId: undefined, learnerName: undefined, topic: undefined });
  };
  const named = useCallback((d: PracticeDetail) => setOpen((o) => (o && !o.name ? { ...o, name: d.learner.name } : o)), []);
  const saveReview = async (id: string, score: ReviewScore, confirmed: boolean | null) => {
    await skillResultsApi.saveReview(id, score, confirmed);
    setReviews((prev) => (prev || []).filter((r) => r.id !== id));
    void loadPractice(); // a teacher's score can change a result
  };

  const learner = open;
  const classes = useMemo(() => [...new Set((practice?.learners || []).map(classOf))].sort(byClass), [practice]);
  const waiting = reviews?.length ? ` (${reviews.length})` : '';
  const tabs: [Tab, string][] = learner || isParent ? [] : [['students', 'Students'], ['charts', 'Class charts'], ...(isTeacher ? [['reviews', `Answers to read${waiting}`] as [Tab, string]] : [])];
  const chart = group ? practice?.classes.find((c) => classOf(c) === group) : practice;

  return (
    <ScreenLayout>
      <View style={ui.screen}>
        <Header
          title={learner ? learner.name || 'Student' : 'Skill Results'}
          subtitle={learner ? 'Practice tests and Skill Checks' : SUBTITLE[user?.role || ''] || SUBTITLE.teacher}
          showBack={!!open}
          onBack={open ? () => show(null) : undefined}
          onMenuPress={() => navigation?.openDrawer?.()}
          renderContent={(mobileTitle) => (
            <ScrollView ref={scroller} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
              {mobileTitle}
              {tabs.length > 0 && <View style={ui.row}>
                {tabs.map(([id, label]) => <Btn key={id} ui={ui} colors={colors} label={label} selected={tab === id} onPress={() => setTab(id)} testID={`tab-${id}`} />)}
              </View>}
              {learner ? <PracticeView key={learner.id} ui={ui} colors={colors} learnerId={learner.id} asParent={isParent} find={find} onLoaded={named} />
                : tab === 'reviews' && isTeacher
                  ? (reviews ? <ReviewQueue ui={ui} colors={colors} reviews={reviews} onSave={saveReview} /> : <LoadBox ui={ui} colors={colors} error={reviewError} onRetry={loadReviews} />)
                  : practice ? (
                    <>
                      {!isParent && classes.length > 1 && (
                        <View style={ui.row}>
                          {['', ...classes].map((c) => <Btn key={c || 'all'} ui={ui} colors={colors} label={c || 'All classes'} selected={group === c} onPress={() => setGroup(c)} />)}
                        </View>
                      )}
                      {tab === 'charts'
                        ? chart?.subjects.length
                          ? <ResultCharts key={group || 'all'} ui={ui} colors={colors} title={group || (classes.length > 1 ? 'All classes' : 'The whole class')} subjects={chart.subjects} classes={group ? [] : practice.classes} chaptersComplete={practice.chaptersComplete} group />
                          : <Text style={ui.muted} testID="charts-empty">No results in this class yet. The charts appear after the first practice test or Skill Check.</Text>
                        : <PracticeTable key={group || 'all'} ui={ui} colors={colors} learners={practice.learners} group={group} isParent={isParent} onOpen={show} />}
                    </>
                  ) : <LoadBox ui={ui} colors={colors} error={practiceError} onRetry={loadPractice} />}
            </ScrollView>
          )}
        />
      </View>
    </ScreenLayout>
  );
}
