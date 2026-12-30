/**
 * QuestionCard - one practice question in its own card on the all-questions
 * page (QuizQuestionList): number, question text, type tag, then the options
 * (MCQ), the answer box (fill-in-the-blank) or the mic (spoken), and the
 * explanation once it is answered. Same colours and answer rules as before.
 * Also includes an OPTIONAL reasoning box ("Why did you choose this?") with
 * voice-to-text support for students who prefer speaking over typing.
 */
import { hintText } from '../hintText';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import ActivityIndicator from '../../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import TransliterationInput, { resolveTypingLang } from '../../../../../components/common/TransliterationInput';
import { spacing, type AppColors } from '../../../../../theme';
import type { makeStyles } from '../styles';
import type { Question, QuestionAnswer, SpokenStatus } from '../types';
import SpokenQuestion from './SpokenQuestion';
import ReasoningBox, { reasoningLabel } from '../../../../../components/common/ReasoningBox';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const WRONG = '#C98A8A'; // warm amber-red for wrong
// Right answers are green (client's spec). Darker on the light theme's cream
// background so it stays readable. Exported for the tests.
export const correctGreen = (isDark: boolean) => (isDark ? '#7BC47F' : '#2E7D32');

export default function QuestionCard({
  index, q, answer, isCorrect, topic, subject, colors, isDark, styles,
  onMcqAnswer, onHint, setFillInput, onFillSubmit,
  spokenText, setSpokenText, spokenStatus, spokenError, onSpokenSubmit,
  reasoning, setReasoning, toggleReasoningVoice, isListening,
}: {
  index: number;
  q: Question;
  answer: QuestionAnswer;
  // The recorded result once answered (undefined while unanswered)
  isCorrect?: boolean;
  topic: string;
  subject: string;
  colors: AppColors;
  isDark: boolean;
  styles: ReturnType<typeof makeStyles>;
  onMcqAnswer: (optIdx: number) => void;
  onHint: () => void;
  setFillInput: (s: string) => void;
  onFillSubmit: () => void;
  spokenText: string;
  setSpokenText: (t: string) => void;
  spokenStatus: SpokenStatus;
  spokenError: string;
  onSpokenSubmit: () => void;
  reasoning: string;
  setReasoning: (s: string) => void;
  toggleReasoningVoice: () => void;
  isListening: boolean;
}) {
  const accent = colors.accentYellow;
  const CORRECT = correctGreen(isDark);
  const isFill = q.type === 'fill_blank';
  const isSpoken = q.type === 'spoken';
  const { mcqSelected, mcqDone, showMcqHint, hintAsked, mcqAttempts, fillInput, fillFeedback, fillValidating, explanation, loadingExplain, recorded } = answer;
  const wellDone = isSpoken ? !!isCorrect : (mcqDone && mcqSelected === (q.correct as number)) || fillFeedback === 'correct';

  // The hint opens when the student asks for it, or by itself after a wrong try.
  const hintOpen = !recorded && (hintAsked || (isFill ? fillFeedback === 'wrong2' : showMcqHint));
  const triedMcq = !isFill && mcqAttempts > 0;
  const hintArea = isSpoken || recorded ? null : hintOpen ? (
    <View testID={`hint-${index}`} accessibilityLiveRegion="polite" style={[styles.hintBanner, { backgroundColor: accent + '10', borderColor: accent + '40' }]}>
      <Feather name="zap" size={12} color={accent} />
      <View style={{ flex: 1 }}>
        <Text style={styles.hintBannerLabel}>Aivorah&apos;s Hint</Text>
        <Text style={styles.hintBannerText}>{hintText(q.hint)}</Text>
      </View>
      {triedMcq && (
        <View style={[styles.retryChip, { backgroundColor: accent + '20', borderColor: accent + '40' }]}>
          <Feather name="refresh-cw" size={9} color={accent} />
          <Text style={[styles.retryChipText, { color: accent }]}>retry</Text>
        </View>
      )}
    </View>
  ) : (
    <TouchableOpacity testID={`show-hint-${index}`} onPress={onHint} accessibilityRole="button" activeOpacity={0.75}
      style={{ alignSelf: 'flex-start', marginHorizontal: isFill ? 0 : spacing.xl, marginTop: isFill ? 0 : 8, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: accent + '60' }}>
      <Feather name="zap" size={14} color={accent} />
      <Text style={{ fontSize: 14, fontWeight: '700', color: accent }}>Show hint</Text>
    </TouchableOpacity>
  );

  return (
    <View testID={`question-card-${index}`} style={[styles.qCard, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]}>
      {/* ── Number, question, type tag ── */}
      <View style={styles.qCardHeader}>
        <View style={[styles.qNumber, { backgroundColor: accent + '20', borderColor: accent + '40' }]}>
          <Text style={[styles.qNumberText, { color: accent }]}>{index + 1}</Text>
        </View>
        <Text style={[styles.qCardText, { color: colors.textMain }]}>{q.question}</Text>
        <View style={[styles.leftTypeBadge, { backgroundColor: accent + '18', borderColor: accent + '40', marginTop: 0 }]}>
          <Feather name={isSpoken ? 'mic' : isFill ? 'edit-3' : 'list'} size={10} color={accent} />
          <Text style={[styles.leftTypeTxt, { color: accent }]}>{isSpoken ? 'Speak' : isFill ? 'Fill Blank' : 'MCQ'}</Text>
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: colors.borderColor }]} />

      {/* ── Spoken explanation (last question) ── */}
      {isSpoken && (recorded ? (
        <View style={styles.fillArea}>
          <View style={[styles.fillResultRow, { backgroundColor: accent + '12', borderColor: accent + '40', alignItems: 'flex-start' }]}>
            <Feather name="mic" size={14} color={accent} style={{ marginTop: 2 }} />
            <Text style={[styles.optionText, { color: colors.textMain }]}>{spokenText}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.fillArea}>
          <SpokenQuestion
            hint={q.hint && hintText(q.hint)}
            text={spokenText}
            setText={setSpokenText}
            status={spokenStatus}
            error={spokenError}
            onSubmit={onSpokenSubmit}
            colors={colors}
            isDark={isDark}
          />
        </View>
      ))}

      {/* ── MCQ options ── */}
      {!isFill && !isSpoken && (
        <View style={styles.optionsList}>
          {q.options.map((opt, i) => {
            const isSelected = mcqSelected === i;
            const isRight = (q.correct as number) === i;
            const showResult = mcqDone;

            let radioFill = 'transparent';
            let radioBorder = isDark ? '#555' : '#B8CCCA';
            let textCol = colors.textMain;
            let rowBg = 'transparent';
            let leftBorder = 'transparent';
            let resultIcon: 'check-circle' | 'x-circle' | null = null;

            if (showResult) {
              if (isRight) { radioFill = CORRECT; radioBorder = CORRECT; textCol = CORRECT; rowBg = CORRECT + '1F'; leftBorder = CORRECT; resultIcon = 'check-circle'; }
              else if (isSelected) { radioFill = WRONG; radioBorder = WRONG; textCol = WRONG; rowBg = isDark ? '#C98A8A12' : '#FFF6F0'; leftBorder = WRONG; resultIcon = 'x-circle'; }
              else { radioBorder = isDark ? '#333' : '#DDD'; textCol = isDark ? '#444' : '#CCC'; }
            } else if (isSelected) {
              radioFill = accent; radioBorder = accent; textCol = accent;
              rowBg = accent + '14'; leftBorder = accent;
            }

            return (
              <TouchableOpacity key={i}
                testID={`option-${index}-${i}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected, disabled: mcqSelected !== null || mcqDone }}
                style={[styles.optionRow, { backgroundColor: rowBg, borderLeftColor: leftBorder }]}
                onPress={() => onMcqAnswer(i)}
                activeOpacity={mcqSelected !== null ? 1 : 0.65}
                disabled={mcqSelected !== null || mcqDone}
              >
                <View style={[styles.radioOuter, { borderColor: radioBorder }]}>
                  {radioFill !== 'transparent' && <View style={[styles.radioInner, { backgroundColor: radioFill }]} />}
                </View>
                <Text style={[styles.optionLetter, { color: showResult ? (isRight ? CORRECT : isSelected ? WRONG : isDark ? '#444' : '#DDD') : (isSelected ? accent : colors.textMuted) }]}>{LETTERS[i]}</Text>
                <Text style={[styles.optionText, { color: textCol }]}>{opt}</Text>
                {resultIcon && <Feather name={resultIcon} size={14} color={resultIcon === 'check-circle' ? CORRECT : WRONG} style={{ marginLeft: 'auto' as any }} />}
              </TouchableOpacity>
            );
          })}

          {hintArea}
        </View>
      )}

      {/* ── Fill-in-the-blank ── */}
      {isFill && (
        <View style={styles.fillArea}>
          {fillFeedback === 'correct' ? (
            <View style={[styles.fillResultRow, { backgroundColor: CORRECT + '1F', borderColor: CORRECT + '55' }]}>
              <Feather name="check-circle" size={14} color={CORRECT} />
              <Text style={[styles.fillCorrectText, { color: CORRECT }]}>{fillInput}</Text>
            </View>
          ) : fillFeedback === 'revealed' ? (
            <View style={[styles.fillResultRow, { backgroundColor: CORRECT + '1F', borderColor: CORRECT + '55' }]}>
              <Feather name="info" size={14} color={CORRECT} />
              <Text style={[styles.fillCorrectText, { color: CORRECT }]}>Answer: {q.correct as string}</Text>
            </View>
          ) : (
            <>
              <TransliterationInput
                style={[styles.fillInput, { borderColor: fillFeedback !== 'idle' ? accent + '70' : accent + '50', color: colors.textMain, backgroundColor: isDark ? colors.bgDark : '#F8FAFA' }]}
                placeholder="Type your answer here..."
                placeholderTextColor={colors.textDim}
                colors={colors}
                value={fillInput}
                onChangeText={setFillInput}
                // Language-Acquisition answers: if the question is in a native
                // script (e.g. Devanagari), let the student type it via English.
                langCode={resolveTypingLang(subject, q.question as string, topic)}
              />
              {fillFeedback === 'wrong1' && (
                <View style={styles.nudgeRow}>
                  <Feather name="alert-circle" size={12} color={accent} />
                  <Text style={[styles.nudgeText, { color: accent }]}>Not quite — give it another try!</Text>
                </View>
              )}
              {hintArea}
              <TouchableOpacity
                testID={`fill-check-${index}`}
                style={[styles.checkBtn, { backgroundColor: fillValidating || !fillInput.trim() ? accent + '45' : accent }]}
                onPress={onFillSubmit}
                activeOpacity={0.85}
                disabled={fillValidating || !fillInput.trim()}
              >
                {fillValidating
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <><Feather name="check" size={14} color="#fff" /><Text style={styles.checkBtnText}>Check Answer</Text></>
                }
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {/* ── Reasoning Box (optional) — "Why did you choose this?" ── */}
      {!isSpoken && (
        <View style={{ marginTop: 12 }}>
          <ReasoningBox
            label={reasoningLabel(q.type)}
            value={reasoning}
            onChangeText={setReasoning}
            onToggleMic={toggleReasoningVoice}
            listening={isListening}
            requirement="optional"
            testID={`reasoning-${index}`}
          />
        </View>
      )}

      {/* ── Explanation, once answered ── */}
      {(explanation || loadingExplain) ? (
        <View testID={`explanation-${index}`} style={[styles.explanationRow, { borderTopWidth: 1, borderTopColor: colors.borderColor, paddingTop: 12, marginTop: 4 }]}>
          {loadingExplain
            ? <ActivityIndicator color={accent} size="small" />
            : <>
                <Feather name={wellDone ? 'check-circle' : 'info'} size={13} color={wellDone ? CORRECT : accent} />
                <Text style={[styles.explanationText, { color: isDark ? colors.textMuted : '#666' }]}>
                  <Text style={{ fontWeight: '700', color: wellDone ? CORRECT : accent }}>{wellDone ? 'Well done! ' : 'Aivorah: '}</Text>
                  {explanation}
                </Text>
              </>
          }
        </View>
      ) : null}
    </View>
  );
}
