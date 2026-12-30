/**
 * ExerciseQuestion - one question exactly as the textbook prints it: its number, text, any printed table,
 * the options (tappable for a choice question), and its sub-parts. Each part (or the whole question when it has
 * none) gets its own answer box, "Check" button and feedback. Activities get a notes box and are not graded.
 */
import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import ActivityIndicator from '../../../../../components/common/AivorahLoader';
import TransliterationInput, { resolveTypingLang } from '../../../../../components/common/TransliterationInput';
import type { AppColors } from '../../../../../theme';
import { questionKey } from '../api';
import type { CheckState } from '../hooks/useChapterExercises';
import type { ExerciseQuestion as Q, Labelled, SavedAnswer, Verdict } from '../types';
import type { makeStyles } from '../styles';

export const verdictColor = (v: Verdict, isDark: boolean) =>
  v === 'correct' ? (isDark ? '#7BC47F' : '#2E7D32') : v === 'partly' ? (isDark ? '#E0B45C' : '#9A6700') : v === 'not_yet' ? '#C98A8A' : (isDark ? '#9AA5B1' : '#52606D');
export const VERDICT_LABEL: Record<Verdict, string> = {
  correct: 'Well done!', partly: 'Almost there', not_yet: 'Not yet', unchecked: 'Saved',
};
const CHOICE_TYPES = new Set(['mcq', 'true_false']);
// "Are these statements true or false? (i) … (ii) …": every statement gets its own True / False.
const eachTrueFalse = (q: Q) => q.type === 'true_false' && !!q.parts?.length
  && (q.options || []).every((o) => /^(true|false|t|f)$/i.test(o.text.trim()));

type Shared = {
  subject: string;
  colors: AppColors;
  isDark: boolean;
  styles: ReturnType<typeof makeStyles>;
  answers: Record<string, SavedAnswer>;
  checks: Record<string, CheckState>;
  onCheck: (key: string, answer: string) => void;
};

function AnswerBox({ qKey, q, part, subject, colors, isDark, styles, answers, checks, onCheck }: Shared & { qKey: string; q: Q; part?: Labelled }) {
  const saved = answers[qKey];
  const state = checks[qKey];
  const [text, setText] = useState(saved?.answer ?? '');
  const isChoice = part ? eachTrueFalse(q) : CHOICE_TYPES.has(q.type) && (q.options?.length || q.type === 'true_false');
  const choices: Labelled[] = !part && q.options?.length ? q.options : q.type === 'true_false' ? [{ label: '', text: 'True' }, { label: '', text: 'False' }] : [];
  const activity = q.type === 'activity';
  const disabled = !text.trim() || !!state?.checking;

  return (
    <View style={styles.answerWrap}>
      {isChoice ? (
        <View style={styles.choiceList}>
          {choices.map((o) => {
            const value = `${o.label} ${o.text}`.trim();
            const picked = text === value;
            return (
              <TouchableOpacity
                key={value}
                testID={`choice-${qKey}-${o.label || o.text}`}
                style={[styles.choice, { borderColor: picked ? colors.primary : colors.borderColor, backgroundColor: picked ? colors.primary + '18' : 'transparent' }]}
                onPress={() => setText(value)}
                disabled={!!state?.checking}
              >
                {!!o.label && <Text style={[styles.choiceLabel, { color: colors.textMuted }]}>{o.label}</Text>}
                <Text style={[styles.choiceText, { color: colors.textMain }]}>{o.text}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <TransliterationInput
          style={[styles.input, { borderColor: colors.borderColor, color: colors.textMain, backgroundColor: isDark ? colors.bgDark : '#F8FAFA' }]}
          placeholder={activity ? 'Write what you did or found (optional)…' : 'Write your answer…'}
          placeholderTextColor={colors.textMuted}
          colors={colors}
          value={text}
          onChangeText={setText}
          multiline
          langCode={resolveTypingLang(subject, q.text, part?.text)}
        />
      )}
      <View style={styles.checkRow}>
        <TouchableOpacity
          testID={`check-${qKey}`}
          style={[styles.checkBtn, { backgroundColor: disabled ? colors.borderColor : colors.primary }]}
          onPress={() => onCheck(qKey, text)}
          disabled={disabled}
        >
          {state?.checking
            ? <ActivityIndicator size="small" color="#fff" />
            : <Text style={styles.checkBtnText}>{activity ? 'Save' : saved ? 'Check again' : 'Check'}</Text>}
        </TouchableOpacity>
      </View>
      {!!state?.error && <Text testID={`check-error-${qKey}`} style={[styles.feedback, { color: '#C98A8A' }]}>{state.error}</Text>}
      {!!saved && !state?.checking && (
        <View testID={`feedback-${qKey}`} style={[styles.feedbackBox, { borderColor: verdictColor(saved.verdict, isDark) + '80' }]}>
          <Text style={[styles.verdict, { color: verdictColor(saved.verdict, isDark) }]}>{VERDICT_LABEL[saved.verdict]}</Text>
          {!!saved.feedback && <Text style={[styles.feedback, { color: colors.textMain }]}>{saved.feedback}</Text>}
        </View>
      )}
    </View>
  );
}

export default function ExerciseQuestion(props: Shared & { sectionIndex: number; q: Q }) {
  const { sectionIndex, q, colors, styles } = props;
  const parts = q.parts || [];
  const choiceWithParts = CHOICE_TYPES.has(q.type) && parts.length > 0 && !eachTrueFalse(q); // e.g. statements (a)-(d), answer from options (i)-(iv)
  const answerPerPart = parts.length > 0 && !choiceWithParts;

  return (
    <View testID={`exercise-q-${sectionIndex}-${q.number}`} style={[styles.qCard, { borderColor: colors.borderColor, backgroundColor: colors.cardDark }]}>
      <View style={styles.qHead}>
        <Text style={[styles.qNumber, { color: colors.primary }]}>{q.number}.</Text>
        <View style={{ flex: 1 }}>
          {!!q.text && <Text style={[styles.qText, { color: colors.textMain }]}>{q.text}</Text>}
          {q.hasFigure && (
            <View style={styles.figureNote}>
              <Feather name="image" size={13} color={colors.textMuted} />
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                Look at the figure in your textbook{q.page ? ` (page ${q.page} of this chapter)` : ''}.
              </Text>
            </View>
          )}
          {!!q.table && (
            <View style={[styles.table, { borderColor: colors.borderColor }]}>
              {q.table.headers.some(Boolean) && (
                <View style={[styles.tableRow, { borderColor: colors.borderColor }]}>
                  {q.table.headers.map((h, i) => <Text key={i} style={[styles.tableCell, styles.tableHead, { color: colors.textMain }]}>{h}</Text>)}
                </View>
              )}
              {q.table.rows.map((r, ri) => (
                <View key={ri} style={[styles.tableRow, { borderColor: colors.borderColor }]}>
                  {r.map((c, ci) => <Text key={ci} style={[styles.tableCell, { color: colors.textMain }]}>{c}</Text>)}
                </View>
              ))}
            </View>
          )}
          {choiceWithParts && parts.map((p) => (
            <Text key={p.label + p.text} style={[styles.partText, { color: colors.textMain }]}>{p.label} {p.text}</Text>
          ))}
        </View>
      </View>

      {answerPerPart ? parts.map((p) => {
        const key = questionKey(sectionIndex, q.number, p.label);
        return (
          <View key={key} style={styles.part}>
            <Text style={[styles.partText, { color: colors.textMain }]}>
              <Text style={{ fontWeight: '700' }}>{p.label}</Text> {p.text}
            </Text>
            <AnswerBox {...props} qKey={key} part={p} />
          </View>
        );
      }) : (
        <AnswerBox {...props} qKey={questionKey(sectionIndex, q.number)} />
      )}
    </View>
  );
}
