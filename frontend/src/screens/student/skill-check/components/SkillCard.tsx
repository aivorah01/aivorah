import React from 'react';
import { Text, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { Btn, Pill, type Ui } from '../../../../features/assessment/ui';
import { LEARNER_STATE, showDate, stateColor } from '../../../../features/assessment/words';
import type { ConceptStatus } from '../../../../features/assessment/types';

const ACTION: Record<string, string> = {
  first_check: 'Start first check', next_check: 'Start next check', memory_check: 'Start memory check', continue: 'Continue check',
};

export default function SkillCard({ ui, colors, concept, busy, disabled, onStart }: {
  ui: Ui; colors: AppColors; concept: ConceptStatus; busy: boolean; disabled: boolean; onStart: () => void;
}) {
  const { mastery, next } = concept;
  const closed = concept.available === false;
  const action = closed ? undefined : ACTION[next.code];
  return (
    <View testID={`skill-${concept.id}`} style={[ui.card, { flexGrow: 1, flexBasis: 280, justifyContent: 'space-between' }]}>
      <View style={{ gap: 8 }}>
        <Pill ui={ui} label={LEARNER_STATE[mastery.state]} color={stateColor(mastery.state, colors)} />
        <Text style={ui.title}>{concept.title}</Text>
        <Text style={ui.muted}>{concept.description}</Text>
      </View>
      {action
        ? <Btn ui={ui} colors={colors} main label={action} busy={busy} disabled={disabled} onPress={onStart} testID={`start-${concept.id}`} />
        : <Text style={ui.muted}>{closed ? 'This is your earlier result. There is no check for your class now.' : next.code === 'wait' ? `Well done! Your memory check opens on ${showDate(next.at)}.` : 'You still remember this well. Nothing more to do here.'}</Text>}
    </View>
  );
}
