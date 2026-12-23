/**
 * Skill Lessons: the next step for each maths skill, and short lessons with
 * pictures and practice. The server (backend/teaching-service) picks the lesson
 * from the student's Skill Checks and says why; this page only shows it.
 */
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { newKey } from '../../../features/assessment/api';
import { Btn, LoadBox, Pill, makeUi } from '../../../features/assessment/ui';
import { LEARNER_STATE, stateColor } from '../../../features/assessment/words';
import { lessonsApi } from '../../../features/lessons/api';
import { ACTION, KIND, whyNext } from '../../../features/lessons/words';
import type { LessonDone, LessonPath, LessonSession, PathSkill } from '../../../features/lessons/types';
import LessonRunner from './components/LessonRunner';

export default function SkillLessonsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const ui = useMemo(() => makeUi(colors), [colors]);
  const [path, setPath] = useState<LessonPath | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState<string | null>(null);
  const [startError, setStartError] = useState('');
  const [session, setSession] = useState<LessonSession | null>(null);
  const [done, setDone] = useState<LessonDone | null>(null);
  const keys = useRef<Record<string, string>>({});
  const scroller = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    setError('');
    try { setPath(await lessonsApi.path()); } catch (err: any) { setPath(null); setError(err?.message || 'Could not load your lessons.'); }
  }, []);
  // Each time the page is opened: a Skill Check may have changed what comes next.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const toTop = () => scroller.current?.scrollTo?.({ y: 0, animated: false });
  const titleOf = (id: string) => path?.concepts.find((c) => c.id === id)?.title || 'the skill before this one';
  const start = async (conceptId: string) => {
    if (starting) return;
    setStarting(conceptId);
    setStartError('');
    try {
      setSession(await lessonsApi.start(conceptId, (keys.current[conceptId] ||= newKey())));
      delete keys.current[conceptId];
      setDone(null);
      toTop();
    } catch (err: any) {
      setStartError(err?.message || 'Could not start the lesson.');
      if (err?.status) delete keys.current[conceptId];
      if (err?.code === 'lesson_not_next') void load(); // the list on screen was old
    } finally { setStarting(null); }
  };
  const toCheck = (conceptId: string) => navigation?.navigate?.('SkillCheck', { conceptId });
  const toList = () => { setSession(null); setDone(null); setStartError(''); void load(); toTop(); };
  const act = (skill: PathSkill) => (skill.next.action === 'learn' || skill.next.action === 'continue_lesson' ? start(skill.id) : toCheck(skill.id));

  const button = (skill: PathSkill, main: boolean) => {
    const label = ACTION[skill.next.action];
    return label ? <Btn ui={ui} colors={colors} main={main} label={label} busy={starting === skill.id} disabled={!!starting} onPress={() => act(skill)} testID={`go-${skill.id}`} /> : null;
  };
  const card = (skill: PathSkill, main: boolean) => (
    <View key={skill.id} style={[ui.card, main && { borderColor: colors.primary, borderWidth: 2 }]} testID={`${main ? 'next' : 'skill'}-${skill.id}`}>
      {main && <Text style={[ui.muted, { fontWeight: '700' }]}>Your next step</Text>}
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={ui.title}>{skill.title}</Text>
        {skill.state && <Pill ui={ui} label={LEARNER_STATE[skill.state]} color={stateColor(skill.state, colors)} />}
      </View>
      {!main && <Text style={ui.muted}>{skill.description}</Text>}
      <Text style={ui.text}>{whyNext(skill.next, titleOf)}</Text>
      {skill.next.lesson && <Text style={ui.muted}>{KIND[skill.next.lesson.kind]}: {skill.next.lesson.title}</Text>}
      {skill.next.askTeacher && <Text style={ui.muted}>You have worked hard on this. Ask your teacher or a parent to do this one with you.</Text>}
      {skill.lessonsDone > 0 && <Text style={ui.muted}>{skill.lessonsDone} lesson{skill.lessonsDone === 1 ? '' : 's'} done</Text>}
      {ACTION[skill.next.action] ? <View style={ui.row}>{button(skill, main)}</View> : null}
    </View>
  );

  const body = () => {
    if (done) {
      const { practice, next } = done;
      const check = next?.action === 'check' || next?.action === 'memory_check';
      return (
        <View style={ui.card} testID="lesson-done">
          <Text style={[ui.title, { fontSize: 24 }]}>Lesson finished!</Text>
          <Text style={ui.text}>You did {practice.alone} of {practice.total} on your own.</Text>
          <Text style={ui.muted}>{check ? 'Practice helps you learn. A Skill Check shows what you can do without help.' : 'Go back to your skills to see what comes next.'}</Text>
          <View style={ui.row}>
            {check && <Btn ui={ui} colors={colors} main label="Go to Skill Check" onPress={() => { const id = done.conceptId; toList(); toCheck(id); }} testID="done-check" />}
            <Btn ui={ui} colors={colors} main={!check} label="Back to my skills" onPress={toList} testID="done-back" />
          </View>
        </View>
      );
    }
    if (session) return <LessonRunner key={session.id} ui={ui} colors={colors} session={session} onStep={toTop} onDone={(d) => { setSession(null); setDone(d); toTop(); }} />;
    if (!path) return <LoadBox ui={ui} colors={colors} error={error} onRetry={load} />;
    if (!path.concepts.length) {
      return (
        <View style={ui.center} testID="lessons-empty">
          <Text style={ui.title}>No lessons yet</Text>
          <Text style={[ui.muted, { textAlign: 'center' }]}>Lessons for your class will appear here when they are ready.</Text>
        </View>
      );
    }
    const next = path.concepts.find((c) => c.id === path.nextId);
    const others = path.concepts.filter((c) => c !== next);
    return (
      <>
        {!path.live && <View style={ui.note}><Text style={ui.muted}>Your newest results are not here yet. This is where you were a short time ago.</Text></View>}
        {!!startError && <Text style={ui.error} accessibilityRole="alert">{startError}</Text>}
        {next ? card(next, true) : <Text style={ui.text}>You are up to date. Come back when your next memory check opens.</Text>}
        {others.length > 0 && <Text style={ui.title}>All skills, in order</Text>}
        {others.map((c) => card(c, false))}
      </>
    );
  };

  const inside = !!(session || done);
  return (
    <ScreenLayout>
      <View style={ui.screen}>
        <Header
          title={session?.lesson.title || 'Skill Lessons'}
          subtitle={session ? KIND[session.lesson.kind] : 'Short maths lessons picked for you'}
          showBack={inside}
          onBack={inside ? toList : undefined}
          onMenuPress={() => navigation?.openDrawer?.()}
          renderContent={(mobileTitle) => (
            <ScrollView ref={scroller} contentContainerStyle={[ui.content, ui.narrow]} keyboardShouldPersistTaps="handled">
              {mobileTitle}
              {body()}
            </ScrollView>
          )}
        />
      </View>
    </ScreenLayout>
  );
}
