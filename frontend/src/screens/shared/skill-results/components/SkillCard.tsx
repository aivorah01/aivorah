// One Skill Check skill: its five parts, what is still needed, and possible mix-ups.
import React from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Parts, Pill, type Ui } from '../../../../features/assessment/ui';
import { ADULT_STATE, ADULT_STATE_HELP, FLAG, missingText, showDate, stateColor } from '../../../../features/assessment/words';
import type { LearnerConcept } from '../../../../features/assessment/types';

export default function SkillCard({ ui, colors, concept }: { ui: Ui; colors: AppColors; concept: LearnerConcept }) {
  const { mastery: m, hypotheses, timeline } = concept;
  return (
    <View style={ui.card} testID={`concept-${concept.id}`}>
      <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Text style={ui.title}>{concept.title}</Text>
        <Pill ui={ui} label={ADULT_STATE[m.state]} color={stateColor(m.state, colors)} />
      </View>
      <Text style={ui.muted}>
        {'Skill Check. '}{ADULT_STATE_HELP[m.state]}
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
            <View key={t.sessionId} style={{ gap: 4 }}>
              <Text style={ui.muted}>{showDate(t.completedAt)}: {t.title}</Text>
              <View accessible accessibilityLabel={`${t.correct} of ${t.total} right`} style={ui.track}>
                <View style={[ui.fill, { width: `${t.total ? Math.round((t.correct / t.total) * 100) : 0}%`, backgroundColor: colors.accentGreen }]} />
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
