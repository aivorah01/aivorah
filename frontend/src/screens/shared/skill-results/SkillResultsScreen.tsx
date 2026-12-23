/**
 * Skill Results: what the Skill Checks show about each student.
 * Teachers see their classes and read written answers; parents see their own
 * children; school admins see their school. The server decides who is visible.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { skillResultsApi } from '../../../features/assessment/api';
import { Btn, LoadBox, makeUi } from '../../../features/assessment/ui';
import type { LearnerList, LearnerRow, Review, ReviewScore } from '../../../features/assessment/types';
import LearnerTable from './components/LearnerTable';
import LearnerView from './components/LearnerView';
import ReviewQueue from './components/ReviewQueue';

const SUBTITLE: Record<string, string> = {
  parent: 'What your child knows well and what to practise next',
  teacher: 'What each student knows well and what to teach next',
  school_admin: 'Skill Check results across your school',
};

export default function SkillResultsScreen({ navigation }: any) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const ui = useMemo(() => makeUi(colors), [colors]);
  const isTeacher = user?.role === 'teacher';
  const isParent = user?.role === 'parent';
  const [tab, setTab] = useState<'results' | 'reviews'>('results');
  const [list, setList] = useState<LearnerList | null>(null);
  const [error, setError] = useState('');
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [reviewError, setReviewError] = useState('');
  const [open, setOpen] = useState<Pick<LearnerRow, 'id' | 'name' | 'grade' | 'section'> | null>(null);
  const scroller = useRef<ScrollView>(null);

  const loadList = useCallback(async () => {
    setError('');
    try { setList(await skillResultsApi.learners(isParent)); } catch (err: any) { setError(err?.message || 'Could not load the results.'); }
  }, [isParent]);
  const loadReviews = useCallback(async () => {
    setReviewError('');
    try { setReviews(await skillResultsApi.reviews()); } catch (err: any) { setReviewError(err?.message || 'Could not load the answers.'); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the page opens
  useEffect(() => { void loadList(); if (isTeacher) void loadReviews(); }, [loadList, loadReviews, isTeacher]);

  const show = (l: LearnerRow | null) => { setOpen(l); scroller.current?.scrollTo?.({ y: 0, animated: false }); };
  const saveReview = async (id: string, score: ReviewScore, confirmed: boolean | null) => {
    await skillResultsApi.saveReview(id, score, confirmed);
    setReviews((prev) => (prev || []).filter((r) => r.id !== id));
    void loadList(); // a teacher's score can change a result
  };

  // A parent with one child goes straight to that child.
  const only = isParent && list?.learners.length === 1 ? list.learners[0] : null;
  const learner = open || only;
  const waiting = reviews?.length ? ` (${reviews.length})` : '';

  return (
    <ScreenLayout>
      <View style={ui.screen}>
        <Header
          title={learner ? learner.name : 'Skill Results'}
          subtitle={learner ? 'Skill Check results' : SUBTITLE[user?.role || ''] || SUBTITLE.teacher}
          showBack={!!open}
          onBack={open ? () => show(null) : undefined}
          onMenuPress={() => navigation?.openDrawer?.()}
          renderContent={(mobileTitle) => (
            <ScrollView ref={scroller} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
              {mobileTitle}
              {isTeacher && !learner && (
                <View style={ui.row}>
                  <Btn ui={ui} colors={colors} label="Students" selected={tab === 'results'} onPress={() => setTab('results')} testID="tab-results" />
                  <Btn ui={ui} colors={colors} label={`Answers to read${waiting}`} selected={tab === 'reviews'} onPress={() => setTab('reviews')} testID="tab-reviews" />
                </View>
              )}
              {learner ? <LearnerView key={learner.id} ui={ui} colors={colors} learnerId={learner.id} asParent={isParent} />
                : tab === 'reviews' && isTeacher
                  ? (reviews ? <ReviewQueue ui={ui} colors={colors} reviews={reviews} onSave={saveReview} /> : <LoadBox ui={ui} colors={colors} error={reviewError} onRetry={loadReviews} />)
                  : list ? <LearnerTable ui={ui} colors={colors} list={list} isParent={isParent} onOpen={show} /> : <LoadBox ui={ui} colors={colors} error={error} onRetry={loadList} />}
            </ScrollView>
          )}
        />
      </View>
    </ScreenLayout>
  );
}
