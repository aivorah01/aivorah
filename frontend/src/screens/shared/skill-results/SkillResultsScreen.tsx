/**
 * Skill Results: how each student answers, from the practice tests in My
 * Learning Paths (every class and subject) and from the Skill Checks.
 * Teachers see their classes and read written answers; parents see their own
 * children; school admins see their school. The server decides who is visible.
 * Progress pages open one student here with { learnerId, learnerName }.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { skillResultsApi } from '../../../features/assessment/api';
import { practiceApi } from '../../../features/practice/api';
import { Btn, LoadBox, makeUi } from '../../../features/assessment/ui';
import type { LearnerList, Review, ReviewScore } from '../../../features/assessment/types';
import type { PracticeDetail, PracticeRow } from '../../../features/practice/types';
import LearnerTable from './components/LearnerTable';
import LearnerView from './components/LearnerView';
import PracticeTable from './components/PracticeTable';
import PracticeView from './components/PracticeView';
import ReviewQueue from './components/ReviewQueue';

const SUBTITLE: Record<string, string> = {
  parent: 'What your child knows well and what to practise next',
  teacher: 'What each student knows well and what to teach next',
  school_admin: 'Practice test and Skill Check results across your school',
};
type Tab = 'practice' | 'checks' | 'reviews';

export default function SkillResultsScreen({ navigation, route }: any) {
  const { learnerId, learnerName } = route?.params ?? {};
  // The drawer keeps this page mounted: another student opens it afresh.
  return <Results key={learnerId || 'all'} navigation={navigation} linked={learnerId ? { id: String(learnerId), name: String(learnerName || '') } : null} />;
}

function Results({ navigation, linked }: { navigation: any; linked: { id: string; name: string } | null }) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const ui = useMemo(() => makeUi(colors), [colors]);
  const isTeacher = user?.role === 'teacher';
  const isParent = user?.role === 'parent';
  const [tab, setTab] = useState<Tab>('practice');
  const [practice, setPractice] = useState<PracticeRow[] | null>(null);
  const [practiceError, setPracticeError] = useState('');
  const [list, setList] = useState<LearnerList | null>(null);
  const [error, setError] = useState('');
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [open, setOpen] = useState<{ id: string; name: string } | null>(linked);
  const [find, setFind] = useState('');
  const scroller = useRef<ScrollView>(null);

  const loadPractice = useCallback(async () => {
    setPracticeError('');
    try { setPractice(await practiceApi.learners(isParent)); } catch (err: any) { setPracticeError(err?.message || 'Could not load the results.'); }
  }, [isParent]);
  const loadList = useCallback(async () => {
    setError('');
    try { setList(await skillResultsApi.learners(isParent)); } catch (err: any) { setError(err?.message || 'Could not load the results.'); }
  }, [isParent]);
  const loadReviews = useCallback(async () => {
    setReviewError('');
    try { setReviews(await skillResultsApi.reviews()); } catch (err: any) { setReviewError(err?.message || 'Could not load the answers.'); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the page opens
  useEffect(() => { void loadPractice(); void loadList(); if (isTeacher) void loadReviews(); }, [loadPractice, loadList, loadReviews, isTeacher]);

  const top = () => scroller.current?.scrollTo?.({ y: 0, animated: false });
  const show = (l: { id: string; name: string } | null, topic = '') => {
    setOpen(l); setFind(topic); top();
    if (!l && linked) navigation?.setParams?.({ learnerId: undefined, learnerName: undefined });
  };
  const named = useCallback((d: PracticeDetail) => setOpen((o) => (o && !o.name ? { ...o, name: d.learner.name } : o)), []);
  const saveReview = async (id: string, score: ReviewScore, confirmed: boolean | null) => {
    await skillResultsApi.saveReview(id, score, confirmed);
    setReviews((prev) => (prev || []).filter((r) => r.id !== id));
    void loadList(); // a teacher's score can change a result
  };

  // A parent with one child goes straight to that child.
  const only = isParent && practice?.length === 1 ? practice[0] : null;
  const learner = open || only;
  const waiting = reviews?.length ? ` (${reviews.length})` : '';
  const tabs: [Tab, string][] = [['practice', 'Practice tests'], ['checks', 'Skill Checks'], ...(isTeacher && !learner ? [['reviews', `Answers to read${waiting}`] as [Tab, string]] : [])];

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
              <View style={ui.row}>
                {tabs.map(([id, label]) => <Btn key={id} ui={ui} colors={colors} label={label} selected={tab === id} onPress={() => setTab(id)} testID={`tab-${id}`} />)}
              </View>
              {tab === 'practice'
                ? (learner ? <PracticeView key={learner.id} ui={ui} colors={colors} learnerId={learner.id} asParent={isParent} find={find} onLoaded={named} />
                  : practice ? <PracticeTable ui={ui} colors={colors} learners={practice} isParent={isParent} onOpen={show} /> : <LoadBox ui={ui} colors={colors} error={practiceError} onRetry={loadPractice} />)
                : learner ? <LearnerView key={learner.id} ui={ui} colors={colors} learnerId={learner.id} asParent={isParent} />
                  : tab === 'reviews' && isTeacher
                    ? (reviews ? <ReviewQueue ui={ui} colors={colors} reviews={reviews} onSave={saveReview} /> : <LoadBox ui={ui} colors={colors} error={reviewError} onRetry={loadReviews} />)
                    : list ? <LearnerTable ui={ui} colors={colors} list={list} isParent={isParent} onOpen={(l) => show(l)} /> : <LoadBox ui={ui} colors={colors} error={error} onRetry={loadList} />}
            </ScrollView>
          )}
        />
      </View>
    </ScreenLayout>
  );
}
