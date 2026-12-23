/**
 * Skill Check: short maths checks that show a student what they know well and what to do next.
 * List of skills, then one question at a time, then the result.
 * Data: backend/assessment-service /v1 (features/assessment/api.ts).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { newKey, skillCheckApi } from '../../../features/assessment/api';
import { LoadBox, makeUi } from '../../../features/assessment/ui';
import type { CheckResult, CheckSession, ConceptStatus } from '../../../features/assessment/types';
import SkillCard from './components/SkillCard';
import CheckRunner from './components/CheckRunner';
import ResultCard from './components/ResultCard';

export default function SkillCheckScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const ui = useMemo(() => makeUi(colors), [colors]);
  const [concepts, setConcepts] = useState<ConceptStatus[] | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState<string | null>(null);
  const [startError, setStartError] = useState('');
  const [session, setSession] = useState<CheckSession | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const startKeys = useRef<Record<string, string>>({});
  const scroller = useRef<ScrollView>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setConcepts(await skillCheckApi.concepts());
    } catch (err: any) {
      setError(err?.message || 'Could not load your skills.');
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the page opens
  useEffect(() => { void load(); }, [load]);

  const toTop = useCallback(() => scroller.current?.scrollTo?.({ y: 0, animated: false }), []);

  const start = async (conceptId: string) => {
    if (starting) return;
    setStarting(conceptId);
    setStartError('');
    // The same key until it works, so a retry opens the same check instead of a second one.
    const key = (startKeys.current[conceptId] ||= newKey());
    try {
      const opened = await skillCheckApi.start(conceptId, key);
      delete startKeys.current[conceptId];
      setResult(null);
      setSession(opened);
      toTop();
    } catch (err: any) {
      setStartError(err?.message || 'Could not start the check.');
      if (err?.status) delete startKeys.current[conceptId];
    } finally {
      setStarting(null);
    }
  };
  // Opened from Skill Lessons: go straight into that skill's check, once.
  const asked = route?.params?.conceptId as string | undefined;
  const startRef = useRef(start);
  // eslint-disable-next-line react-hooks/refs -- always the newest start, without running the effect again
  startRef.current = start;
  useEffect(() => {
    if (!asked) return;
    navigation?.setParams?.({ conceptId: undefined });
    void startRef.current(asked);
  }, [asked, navigation]);

  const backToList = () => {
    setSession(null);
    setResult(null);
    setStartError('');
    setConcepts(null);
    void load();
    toTop();
  };

  const body = () => {
    if (result) return <ResultCard ui={ui} colors={colors} result={result} starting={!!starting} error={startError} onNext={() => start(result.concept.id)} onBack={backToList} onLessons={() => { backToList(); navigation?.navigate?.('SkillLessons'); }} />;
    if (session) return <CheckRunner key={session.id} ui={ui} colors={colors} session={session} onStep={toTop} onDone={(r) => { setSession(null); setResult(r); toTop(); }} />;
    if (!concepts) return <LoadBox ui={ui} colors={colors} error={error} onRetry={load} />;
    if (!concepts.length) {
      return (
        <View style={ui.center} testID="skill-check-empty">
          <Text style={ui.title}>No skill checks yet</Text>
          <Text style={[ui.muted, { textAlign: 'center' }]}>Checks for your class will appear here when they are ready.</Text>
        </View>
      );
    }
    return (
      <>
        <Text style={ui.muted}>Pick a skill. Each check has about 8 questions. It is not an exam, so you can use hints or skip a question.</Text>
        {!!startError && <Text style={ui.error} accessibilityRole="alert">{startError}</Text>}
        <View style={ui.grid}>
          {concepts.map((c) => (
            <SkillCard key={c.id} ui={ui} colors={colors} concept={c} busy={starting === c.id} disabled={!!starting} onStart={() => start(c.id)} />
          ))}
        </View>
      </>
    );
  };

  const inside = !!(session || result);
  return (
    <ScreenLayout>
      <View style={ui.screen}>
        <Header
          title={session?.concept.title || result?.concept.title || 'Skill Check'}
          subtitle={session ? session.title : result ? 'Your result' : 'See what you know well and what to practise next'}
          showBack={inside}
          onBack={inside ? backToList : undefined}
          onMenuPress={() => navigation?.openDrawer?.()}
          renderContent={(mobileTitle) => (
            <ScrollView ref={scroller} contentContainerStyle={[ui.content, inside && ui.narrow]} keyboardShouldPersistTaps="handled">
              {mobileTitle}
              {body()}
            </ScrollView>
          )}
        />
      </View>
    </ScreenLayout>
  );
}
