// Small pieces the student and adult skill pages share.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import Icon from '../../components/common/Icon';
import ActivityIndicator from '../../components/common/AivorahLoader';
import { fonts, type AppColors } from '../../theme';
import { DIMENSION, DIMENSIONS, percent } from './words';
import type { Mastery } from './types';

export const makeUi = (c: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bgDark },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 72, gap: 16, width: '100%', maxWidth: 960, alignSelf: 'center' },
  narrow: { maxWidth: 720 },
  card: { backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor, borderRadius: 16, padding: 18, gap: 12 },
  title: { fontFamily: fonts.card, fontSize: 18, fontWeight: '700', color: c.textHeading },
  text: { fontSize: 15, lineHeight: 22, color: c.textMain },
  muted: { fontSize: 14, lineHeight: 20, color: c.textMuted },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  note: { backgroundColor: c.surfaceSubtle, borderRadius: 12, padding: 14, gap: 6 },
  input: {
    borderWidth: 1, borderColor: c.borderColor, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48,
    fontSize: 16, color: c.textMain, backgroundColor: c.bgDark,
  },
  inputBig: { minHeight: 110, textAlignVertical: 'top' },
  error: { fontSize: 14, lineHeight: 20, color: c.accentRed },
  center: { alignItems: 'center', gap: 12, paddingVertical: 40, paddingHorizontal: 20 },
  btn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: c.borderColor },
  btnMain: { backgroundColor: c.primary, borderColor: c.primary },
  btnText: { fontSize: 15, fontWeight: '700', color: c.textMain },
  btnMainText: { color: c.onPrimary },
  pill: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontSize: 13, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: c.surfaceSubtle, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
export type Ui = ReturnType<typeof makeUi>;

export function Btn({ ui, colors, label, icon, onPress, main, disabled, busy, selected, testID }: {
  ui: Ui; colors: AppColors; label: string; icon?: string; onPress: () => void; main?: boolean; disabled?: boolean; busy?: boolean; selected?: boolean; testID?: string;
}) {
  const filled = main || selected;
  return (
    <TouchableOpacity
      testID={testID} onPress={onPress} disabled={disabled || busy} activeOpacity={0.8}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy, ...(selected === undefined ? {} : { selected }) }}
      style={[ui.btn, filled && ui.btnMain, (disabled || busy) && { opacity: 0.55 }]}
    >
      {icon ? <Icon name={icon} size={18} color={filled ? colors.onPrimary : colors.textMain} /> : null}
      <Text style={[ui.btnText, filled && ui.btnMainText]}>{label}</Text>
    </TouchableOpacity>
  );
}

export const Pill = ({ ui, label, color }: { ui: Ui; label: string; color: string }) => (
  <View style={[ui.pill, { borderColor: color }]}><Text style={[ui.pillText, { color }]}>{label}</Text></View>
);

export function LoadBox({ ui, colors, error, onRetry }: { ui: Ui; colors: AppColors; error: string; onRetry: () => void }) {
  if (!error) return <View style={ui.center}><ActivityIndicator size="large" color={colors.primary} /></View>;
  return (
    <View style={ui.center}>
      <Text style={[ui.text, { textAlign: 'center' }]}>{error}</Text>
      <Btn ui={ui} colors={colors} label="Try again" onPress={onRetry} />
    </View>
  );
}

/** The five parts of a result as bars. A part with no answers says so; it is never drawn as zero. */
export function Parts({ ui, colors, mastery, style, compact }: { ui: Ui; colors: AppColors; mastery: Pick<Mastery, 'scores' | 'below'>; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  return (
    <View testID="parts" style={[{ gap: 12 }, compact && { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 }, style]}>
      {DIMENSIONS.map((d) => {
        const score = mastery.scores[d];
        const low = mastery.below.includes(d);
        return (
          <View key={d} style={[{ gap: 5 }, compact && { flexGrow: 1, flexBasis: 240 }]}>
            <View style={[ui.row, { justifyContent: 'space-between' }]}>
              <Text style={[ui.muted, { flexShrink: 1 }]}><Text style={{ color: colors.textMain, fontWeight: '700' }}>{DIMENSION[d].label}</Text>{compact ? '' : `  ${DIMENSION[d].help}`}</Text>
              <Text style={[ui.muted, { fontWeight: '700' }]}>{percent(score)}{low ? ', needs work' : ''}</Text>
            </View>
            <View style={ui.track}>
              {score !== null && <View style={[ui.fill, { width: `${Math.round(score * 100)}%`, backgroundColor: low ? colors.accentOrange : colors.accentGreen }]} />}
            </View>
          </View>
        );
      })}
    </View>
  );
}
