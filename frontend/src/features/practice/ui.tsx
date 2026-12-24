// Pieces shared by the student's result page and the adults' practice results.
import React from 'react';
import { Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../theme';
import type { Outcome, PracticeCounts } from './types';
import { OUTCOME, outcomeColor } from './words';

const ORDER: Outcome[] = ['rightAlone', 'rightWithHelp', 'rightUnknown', 'wrong'];

/** The three results side by side. "Not known how" shows only when an old test needs it. */
export function OutcomeCounts({ counts, colors, forStudent }: { counts: PracticeCounts; colors: AppColors; forStudent?: boolean }) {
  return (
    <View testID="outcome-counts" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%' }}>
      {ORDER.filter((o) => o !== 'rightUnknown' || counts[o] > 0).map((o) => {
        const label = forStudent ? OUTCOME[o].student : OUTCOME[o].adult;
        return (
          <View key={o} testID={`count-${o}`} accessible accessibilityLabel={`${label}: ${counts[o]}`} style={{ flexGrow: 1, flexBasis: 130, borderWidth: 1, borderColor: colors.borderColor, borderRadius: 12, padding: 12, gap: 4, backgroundColor: colors.cardDark }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Feather name={OUTCOME[o].icon} size={16} color={outcomeColor(o, colors)} />
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.textMain }}>{counts[o]}</Text>
            </View>
            <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** How the answers of one test went, as one bar in parts. The counts are read out, not shown. */
export function OutcomeBar({ counts, colors }: { counts: PracticeCounts; colors: AppColors }) {
  const parts = ORDER.filter((o) => counts[o] > 0);
  return (
    <View testID="outcome-bar" accessible accessibilityLabel={parts.map((o) => `${OUTCOME[o].adult}: ${counts[o]}`).join(', ')} style={{ flexDirection: 'row', gap: 2, height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.surfaceSubtle }}>
      {parts.map((o) => <View key={o} style={{ flex: counts[o], backgroundColor: outcomeColor(o, colors) }} />)}
    </View>
  );
}
export function OutcomeKey({ counts, colors }: { counts: PracticeCounts; colors: AppColors }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
      {ORDER.filter((o) => o !== 'rightUnknown' || counts[o] > 0).map((o) => (
        <View key={o} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Feather name={OUTCOME[o].icon} size={13} color={outcomeColor(o, colors)} />
          <Text style={{ fontSize: 13, lineHeight: 18, color: colors.textMuted }}>{OUTCOME[o].adult}</Text>
        </View>
      ))}
    </View>
  );
}

const same = (a: unknown, b: unknown) => String(a ?? '').trim() === String(b ?? '').trim();

/** The choices as they were shown, with the picked ones and the right one marked. */
export function Choices({ options, answer, firstAnswer, correct, colors, forStudent }: {
  options: string[]; answer: string; firstAnswer?: string; correct: string; colors: AppColors; forStudent?: boolean;
}) {
  const who = forStudent ? 'You picked' : 'Picked';
  return (
    <View testID="choices" style={{ gap: 6 }}>
      {options.map((o, i) => {
        const right = same(o, correct);
        const last = same(o, answer);
        const first = !last && !!firstAnswer && same(o, firstAnswer);
        const note = [first ? `${who} first` : last ? (right ? who : firstAnswer && !same(firstAnswer, answer) ? `${who} second` : who) : '', right ? 'right answer' : ''].filter(Boolean).join(', ');
        const color = right ? colors.accentGreen : first || last ? colors.accentRed : colors.textMuted;
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <Feather name={right ? 'check-circle' : first || last ? 'x-circle' : 'circle'} size={14} color={color} style={{ marginTop: 3 }} />
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: right || first || last ? colors.textMain : colors.textMuted }}>
              {o}{note ? <Text style={{ fontWeight: '700' }}>{`  (${note[0].toUpperCase()}${note.slice(1)})`}</Text> : null}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
