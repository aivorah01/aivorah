// One question at a time: answer, hint or skip, then feedback, then the next question.
import React, { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { newKey, skillCheckApi } from '../../../../features/assessment/api';
import { Btn, type Ui } from '../../../../features/assessment/ui';
import { ANSWER_HINT } from '../../../../features/assessment/words';
import type { CheckResponse, CheckResult, CheckSession, InvalidAnswer } from '../../../../features/assessment/types';

const MAX_LENGTH = 1000;

export default function CheckRunner({ ui, colors, session, onStep, onDone }: {
  ui: Ui; colors: AppColors; session: CheckSession; onStep: () => void; onDone: (result: CheckResult) => void;
}) {
  const [responses, setResponses] = useState<Record<string, CheckResponse>>(() => Object.fromEntries(session.responses.map((r) => [r.itemId, r])));
  const [hints, setHints] = useState<Record<string, string[]>>(() => Object.fromEntries(session.items.map((i) => [i.itemId, i.hints])));
  // Opens at the first unanswered question; when all are answered only the result is left.
  const [index, setIndex] = useState(() => {
    const first = session.items.findIndex((i) => !session.responses.some((r) => r.itemId === i.itemId));
    return first === -1 ? session.items.length - 1 : first;
  });
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'' | 'answer' | 'skip' | 'hint' | 'more' | 'finish'>('');
  const working = useRef(false);
  const keys = useRef<Record<string, string>>({});

  const item = session.items[index];
  const response = responses[item.itemId];
  const shown = hints[item.itemId] || [];
  const last = index === session.items.length - 1;
  const answered = Object.keys(responses).length;

  const run = async (what: typeof busy, work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setMessage('');
    try {
      await work();
    } catch (err: any) {
      setMessage(err?.message || 'Something went wrong. Please try again.');
    } finally {
      working.current = false;
      setBusy('');
    }
  };
  const take = (r: CheckResponse | InvalidAnswer) => {
    if (r.verdict === 'invalid') { setMessage(r.message); return; }
    setResponses((prev) => ({ ...prev, [r.itemId]: r }));
    setDraft('');
  };

  // Answering and skipping have their own key; each is reused when that tap is retried.
  const send = (skip: boolean) => run(skip ? 'skip' : 'answer', async () => {
    const said = skip ? '' : draft.trim();
    const key = (keys.current[`${item.itemId}|${skip ? 'skip' : said}`] ||= newKey());
    try {
      take(await (skip ? skillCheckApi.skip(session.id, item.itemId, key) : skillCheckApi.answer(session.id, item.itemId, said, key)));
    } catch (err: any) {
      // Already saved by an earlier try whose reply was lost: show what was saved.
      if (err?.code !== 'already_answered') throw err;
      const saved = (await skillCheckApi.start(session.concept.id, newKey())).responses.find((r) => r.itemId === item.itemId);
      if (!saved) throw err;
      take(saved);
    }
  });
  const hint = () => run('hint', async () => {
    const r = await skillCheckApi.hint(session.id, item.itemId);
    setHints((prev) => ({ ...prev, [item.itemId]: r.hints }));
  });
  const more = () => run('more', async () => take(await skillCheckApi.tellMore(session.id, item.itemId, draft.trim())));
  const finish = () => run('finish', async () => onDone(await skillCheckApi.complete(session.id)));
  const goNext = () => {
    if (last) { void finish(); return; }
    setMessage('');
    setDraft('');
    setIndex(index + 1);
    onStep();
  };

  const tone = !response ? colors.borderColor : response.verdict === 'correct' ? colors.accentGreen : response.verdict === 'written' ? colors.accentBlue : colors.accentOrange;
  const asking = !!response?.followUp;
  const nextLabel = last ? 'See my result' : 'Next question';

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 8 }}>
        <Text style={ui.muted} testID="check-progress">Question {index + 1} of {session.items.length}</Text>
        <View style={ui.track} accessibilityRole="progressbar" accessibilityLabel="Questions answered" accessibilityValue={{ min: 0, max: session.items.length, now: answered }}>
          <View style={[ui.fill, { width: `${Math.round((answered / session.items.length) * 100)}%`, backgroundColor: colors.primary }]} />
        </View>
      </View>

      <View style={ui.card}>
        <Text style={[ui.title, { fontSize: 21, lineHeight: 30 }]} accessibilityRole="header" testID="check-question">{item.prompt}</Text>

        {!response && item.type === 'mcq' && (
          <View style={{ gap: 10 }} accessibilityRole="radiogroup">
            {item.options?.map((o) => {
              const on = draft === o.id;
              return (
                <TouchableOpacity
                  key={o.id} testID={`option-${o.id}`} onPress={() => { setDraft(o.id); setMessage(''); }} disabled={!!busy}
                  accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={o.text}
                  style={[ui.input, { flexDirection: 'row', alignItems: 'center', gap: 12 }, on && { borderColor: colors.primary, backgroundColor: colors.navActiveBg }]}
                >
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.primary : colors.textDim, alignItems: 'center', justifyContent: 'center' }}>
                    {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />}
                  </View>
                  <Text style={[ui.text, { flex: 1 }]}>{o.text}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        {!response && item.type !== 'mcq' && (
          <TextInput
            key={item.itemId} testID="answer-input" style={[ui.input, item.type === 'explain' && ui.inputBig]} value={draft} onChangeText={setDraft}
            placeholder={ANSWER_HINT[item.type]} placeholderTextColor={colors.textDim} accessibilityLabel="Your answer" maxLength={MAX_LENGTH}
            multiline={item.type === 'explain'} editable={!busy} autoCorrect={false} autoCapitalize={item.type === 'explain' ? 'sentences' : 'none'}
            onSubmitEditing={item.type === 'explain' ? undefined : () => { if (draft.trim()) void send(false); }}
          />
        )}

        {!response && shown.map((h, i) => (
          <View key={h} style={ui.note}><Text style={ui.text}><Text style={{ fontWeight: '700' }}>Hint {i + 1}: </Text>{h}</Text></View>
        ))}

        {response && (
          <View testID="feedback" accessibilityLiveRegion="polite" style={[ui.note, { borderLeftWidth: 4, borderLeftColor: tone, gap: 10 }]}>
            {response.answer !== null && <Text style={ui.muted}>Your answer: {response.answer}</Text>}
            {asking ? <Text style={[ui.text, { fontWeight: '700' }]}>{response.followUp}</Text> : (
              <>
                <Text style={[ui.text, { fontWeight: '700' }]}>{response.feedback.message}</Text>
                {!!response.feedback.question && <Text style={ui.text}>{response.feedback.question}</Text>}
                <Text style={ui.text}>{response.feedback.solution}</Text>
                {response.verdict === 'written' && <Text style={ui.muted}>Your teacher can read your idea. It does not change your marks before that.</Text>}
              </>
            )}
          </View>
        )}
        {asking && (
          <TextInput
            testID="more-input" style={[ui.input, ui.inputBig]} value={draft} onChangeText={setDraft} multiline maxLength={MAX_LENGTH} editable={!busy}
            placeholder="Tell us a little more" placeholderTextColor={colors.textDim} accessibilityLabel="Tell us a little more"
          />
        )}

        {!!message && <Text style={ui.error} testID="check-message" accessibilityRole="alert">{message}</Text>}

        {!response && (
          <View style={ui.row}>
            <Btn ui={ui} colors={colors} main label="Check my answer" onPress={() => send(false)} disabled={!draft.trim() || !!busy} busy={busy === 'answer'} testID="answer-send" />
            {session.hintsAllowed && shown.length < item.hintCount && (
              <Btn ui={ui} colors={colors} label={shown.length ? 'Another hint' : 'Show a hint'} icon="lightbulb" onPress={hint} disabled={!!busy} busy={busy === 'hint'} testID="hint" />
            )}
            <Btn ui={ui} colors={colors} label="Skip" onPress={() => send(true)} disabled={!!busy} busy={busy === 'skip'} testID="skip" />
          </View>
        )}
        {asking && (
          <View style={ui.row}>
            <Btn ui={ui} colors={colors} main label="Send" onPress={more} disabled={!draft.trim() || !!busy} busy={busy === 'more'} testID="more-send" />
            <Btn ui={ui} colors={colors} label={nextLabel} onPress={goNext} disabled={!!busy} busy={busy === 'finish'} testID="next" />
          </View>
        )}
        {response && !asking && (
          <View style={ui.row}><Btn ui={ui} colors={colors} main label={nextLabel} onPress={goNext} busy={!!busy} testID="next" /></View>
        )}
      </View>
      {!session.hintsAllowed && <Text style={ui.muted}>This is a memory check, so there are no hints.</Text>}
    </View>
  );
}
