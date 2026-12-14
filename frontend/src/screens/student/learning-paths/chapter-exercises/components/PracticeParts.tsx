/**
 * The three read-only parts of a chapter's practice, beside the question bank:
 * Illustrations (worked examples), FAQs and the Assessment rubric.
 */
import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../../theme';
import type { Illustration, Faq, Rubric } from '../types';

type Props = { colors: AppColors };

function Empty({ colors, text, testID }: Props & { text: string; testID: string }) {
  return (
    <View testID={testID} style={{ alignItems: 'center', padding: 28, gap: 8 }}>
      <Feather name="clock" size={26} color={colors.textMuted} />
      <Text style={{ color: colors.textMuted, textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

const card = (colors: AppColors) => ({
  borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.cardDark, borderRadius: 12, padding: 14, gap: 8,
});

export function Illustrations({ items, colors }: Props & { items: Illustration[] }) {
  if (!items.length) return <Empty colors={colors} testID="practice-illustrations-empty" text="This chapter has no worked examples yet." />;
  return (
    <View style={{ gap: 12 }} testID="practice-illustrations">
      {items.map((x, i) => (
        <View key={`${i}-${x.title}`} style={card(colors)}>
          <Text style={{ color: colors.primary, fontWeight: '700' }}>{x.title}{x.page ? ` · page ${x.page}` : ''}</Text>
          {!!x.problem && <Text style={{ color: colors.textMain, fontWeight: '600' }}>{x.problem}</Text>}
          {x.steps.map((s, si) => (
            <View key={si} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ color: colors.textMuted, width: 18 }}>{si + 1}.</Text>
              <Text style={{ color: colors.textMain, flex: 1 }}>{s}</Text>
            </View>
          ))}
          {!!x.answer && (
            <Text style={{ color: colors.textMain }}>
              <Text style={{ fontWeight: '700' }}>Answer: </Text>{x.answer}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

export function Faqs({ items, colors }: Props & { items: Faq[] }) {
  const [open, setOpen] = useState<number | null>(0);
  if (!items.length) return <Empty colors={colors} testID="practice-faqs-empty" text="FAQs for this chapter are being prepared." />;
  return (
    <View style={{ gap: 10 }} testID="practice-faqs">
      {items.map((f, i) => (
        <TouchableOpacity key={i} testID={`practice-faq-${i}`} activeOpacity={0.8} onPress={() => setOpen(open === i ? null : i)} style={card(colors)}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Text style={{ color: colors.textMain, fontWeight: '700', flex: 1 }}>{f.question}</Text>
            <Feather name={open === i ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </View>
          {open === i && <Text style={{ color: colors.textMain }}>{f.answer}</Text>}
        </TouchableOpacity>
      ))}
    </View>
  );
}

const LEVELS: { key: 'excellent' | 'good' | 'developing' | 'beginning'; label: string }[] = [
  { key: 'excellent', label: 'Excellent' }, { key: 'good', label: 'Good' },
  { key: 'developing', label: 'Developing' }, { key: 'beginning', label: 'Beginning' },
];
const TYPE_LABEL: Record<string, string> = { mcq: 'Multiple choice', short: 'Short answer', long: 'Long answer', activity: 'Activity' };

export function RubricView({ rubric, colors }: Props & { rubric: Rubric | null | undefined }) {
  if (!rubric?.criteria?.length) return <Empty colors={colors} testID="practice-rubric-empty" text="The assessment rubric for this chapter is being prepared." />;
  return (
    <View style={{ gap: 12 }} testID="practice-rubric">
      <Text style={{ color: colors.textMuted }}>How your answers to this chapter are assessed.</Text>
      {rubric.criteria.map((c, i) => (
        <View key={`${i}-${c.criterion}`} style={card(colors)}>
          <Text style={{ color: colors.textMain, fontWeight: '700' }}>{c.criterion}</Text>
          {LEVELS.map((l) => (
            <View key={l.key} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={{ color: colors.primary, fontWeight: '600', width: 92 }}>{l.label}</Text>
              <Text style={{ color: colors.textMain, flex: 1 }}>{c[l.key]}</Text>
            </View>
          ))}
        </View>
      ))}
      {!!rubric.byType && Object.keys(rubric.byType).length > 0 && (
        <View style={card(colors)}>
          <Text style={{ color: colors.textMain, fontWeight: '700' }}>What a full-mark answer looks like</Text>
          {Object.entries(rubric.byType).map(([t, v]) => (
            <Text key={t} style={{ color: colors.textMain }}>
              <Text style={{ fontWeight: '700' }}>{TYPE_LABEL[t] || t}: </Text>{v}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
