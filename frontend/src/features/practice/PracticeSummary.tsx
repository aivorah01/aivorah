// A student's results as bars for the progress pages, with a way to every answer.
import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Btn, makeUi, Parts } from '../assessment/ui';
import { practiceApi } from './api';
import Improvement from './Improvement';
import ResultCharts from './ResultCharts';
import { hasResult } from './words';
import type { PracticeDetail } from './types';

export default function PracticeSummary({ learnerId, onOpen }: { learnerId: string; onOpen: () => void }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const asParent = user?.role === 'parent';
  const ui = useMemo(() => makeUi(colors), [colors]);
  const [state, setState] = useState<{ id: string; data?: PracticeDetail; error?: string } | null>(null);
  useEffect(() => {
    let on = true;
    practiceApi.learner(learnerId, asParent).then(
      (data) => { if (on) setState({ id: learnerId, data }); },
      (err) => { if (on) setState({ id: learnerId, error: err?.message || 'Could not load the practice tests.' }); },
    );
    return () => { on = false; };
  }, [learnerId, asParent]);
  const now = state?.id === learnerId ? state : null;
  const weak = now?.data?.topics.filter((t) => t.level === 'needs_practice') || [];
  return (
    <View style={ui.card} testID="practice-summary">
      <Text style={ui.title}>Practice tests and Skill Checks</Text>
      {!now ? <Text style={ui.muted}>Loading…</Text>
        : now.error ? <Text style={ui.muted}>{now.error}</Text>
          : !hasResult(now.data!.measures) ? <Text style={ui.muted}>No practice test or Skill Check finished yet.</Text> : (
            <>
              <Parts ui={ui} colors={colors} mastery={now.data!.measures} />
              <Improvement ui={ui} colors={colors} topics={now.data!.topics} />
              <ResultCharts ui={ui} colors={colors} title="By subject and chapter" subjects={now.data!.subjects} classes={now.data!.classes} chaptersComplete={now.data!.chaptersComplete} />
              <Text style={ui.muted}>{weak.length ? `Needs practice: ${weak.slice(0, 3).map((t) => t.topic).join(', ')}${weak.length > 3 ? ` and ${weak.length - 3} more` : ''}.` : 'No topic is marked as needing practice.'}</Text>
              <View style={{ alignSelf: 'flex-start' }}><Btn ui={ui} colors={colors} label="See every answer" onPress={onOpen} testID="practice-open" /></View>
            </>
          )}
    </View>
  );
}
