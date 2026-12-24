import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { skillResultsApi } from '../../../../features/assessment/api';
import { LoadBox, Parts, Pill, type Ui } from '../../../../features/assessment/ui';
import { ADULT_STATE, ADULT_STATE_HELP, FLAG, missingText, showDate, stateColor } from '../../../../features/assessment/words';
import LessonsDone from './LessonsDone';
import type { LearnerConcept, LearnerDetail } from '../../../../features/assessment/types';

export default function LearnerView({ ui, colors, learnerId, asParent }: { ui: Ui; colors: AppColors; learnerId: string; asParent: boolean }) {
  const [data, setData] = useState<LearnerDetail | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setData(await skillResultsApi.learner(learnerId, asParent)); } catch (err: any) { setError(err?.message || 'Could not load this student.'); }
  }, [learnerId, asParent]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when the student opens
  useEffect(() => { void load(); }, [load]);

  if (!data) return <LoadBox ui={ui} colors={colors} error={error} onRetry={load} />;
  if (!data.concepts.length) return <View style={ui.center}><Text style={ui.muted}>No Skill Check has been finished yet. Skill Checks are for Grades 3 to 5.</Text></View>;
  return (
    <View style={{ gap: 16 }} testID="learner-view">
      <Text style={ui.muted}>The limits behind these results are a first version and have not been tested with many students yet. Use them together with what you see yourself.</Text>
      {data.concepts.map((c) => <Skill key={c.id} ui={ui} colors={colors} concept={c} />)}
      <LessonsDone ui={ui} learnerId={learnerId} asParent={asParent} />
    </View>
  );
}

function Skill({ ui, colors, concept }: { ui: Ui; colors: AppColors; concept: LearnerConcept }) {
  const { mastery: m, hypotheses, timeline } = concept;
  return (
    <View style={ui.card} testID={`concept-${concept.id}`}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={ui.title}>{concept.title}</Text>
        <Pill ui={ui} label={ADULT_STATE[m.state]} color={stateColor(m.state, colors)} />
      </View>
      <Text style={ui.muted}>
        {ADULT_STATE_HELP[m.state]}
        {m.retentionDueAt ? ` The memory check ${m.retentionDue ? 'is open now' : `opens on ${showDate(m.retentionDueAt)}`}.` : ''}
      </Text>
      <Parts ui={ui} colors={colors} mastery={m} />
      {m.flags.map((f) => <Text key={f} style={ui.muted}>{FLAG[f] || f}</Text>)}

      {!m.sufficient && !!m.missing.length && (
        <View style={ui.note}>
          <Text style={[ui.text, { fontWeight: '700' }]}>Still needed before we can judge</Text>
          {m.missing.map((x) => <Text key={x.code} style={ui.muted}>{missingText(x)}</Text>)}
        </View>
      )}
      {!!hypotheses.length && (
        <View style={ui.note}>
          <Text style={[ui.text, { fontWeight: '700' }]}>Possible mix-ups to check</Text>
          {hypotheses.map((h) => (
            <View key={h.id} style={{ gap: 2 }}>
              <Text style={ui.text}>{h.title} ({h.strength === 'likely' ? 'likely' : 'only a possibility'}, seen in {h.questions} question{h.questions === 1 ? '' : 's'})</Text>
              <Text style={ui.muted}>Ask: {h.followUp}</Text>
            </View>
          ))}
        </View>
      )}
      {!!timeline.length && (
        <View style={{ gap: 6 }}>
          <Text style={[ui.text, { fontWeight: '700' }]}>Checks so far</Text>
          {timeline.map((t) => (
            <Text key={t.sessionId} style={ui.muted}>
              {showDate(t.completedAt)}: {t.title}, {t.correct} of {t.total} right{t.withHints ? `, ${t.withHints} with hints` : ''}{t.written ? `, ${t.written} written` : ''}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
