// One practice question in a lesson: try, get a hint, try again. After the last try the answer is shown.
import React, { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AppColors } from '../../../../theme';
import { newKey } from '../../../../features/assessment/api';
import { Btn, type Ui } from '../../../../features/assessment/ui';
import { lessonsApi } from '../../../../features/lessons/api';
import type { Practice } from '../../../../features/lessons/types';

const PLACEHOLDER: Record<Practice['answerType'], string> = { number: 'Type a number', fraction: 'Type a fraction, like 1/2', remainder: 'Like 2 remainder 1', choice: '' };
const ENDING = { alone: 'Well done, you did it on your own!', with_help: 'Well done! You kept trying and got it.', shown: 'This one was hard. Here is how it works:' };

export default function PracticeBox({ ui, colors, sessionId, practice, onChange }: { ui: Ui; colors: AppColors; sessionId: string; practice: Practice; onChange: (p: Practice) => void }) {
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'' | 'answer' | 'hint'>('');
  const working = useRef(false);
  const keys = useRef<Record<string, string>>({});

  const run = async (what: 'answer' | 'hint', work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setMessage('');
    try { await work(); } catch (err: any) {
      if (err?.code !== 'already_answered') { setMessage(err?.message || 'Something went wrong. Please try again.'); return; }
      // Finished in an earlier try whose reply was lost: show what was saved.
      const saved = await lessonsApi.open(sessionId).catch(() => null);
      const mine = saved?.steps.find((s) => s.type === 'practice' && s.id === practice.id);
      if (mine?.type === 'practice') onChange(mine);
    } finally { working.current = false; setBusy(''); }
  };
  const send = () => run('answer', async () => {
    const said = draft.trim();
    // The same key when the same tap is retried, a new one for a new try.
    const slot = `${practice.wrong}|${said}`;
    const reply = await lessonsApi.answer(sessionId, practice.id, said, (keys.current[slot] ||= newKey()));
    if (reply.verdict === 'invalid') { delete keys.current[slot]; setMessage(reply.message || 'Please check your answer.'); return; }
    if (reply.verdict === 'incorrect' && !reply.practice.outcome) setMessage(reply.practice.hints.length > practice.hints.length ? 'Not yet. Here is a hint. Try again!' : 'Not yet. Try once more!');
    setDraft('');
    onChange(reply.practice);
  });
  const hint = () => run('hint', async () => onChange(await lessonsApi.hint(sessionId, practice.id)));

  const done = practice.outcome;
  return (
    <View style={{ gap: 12 }} testID={`practice-${practice.id}`}>
      <Text style={ui.muted}>Your turn</Text>
      <Text style={[ui.title, { fontSize: 21, lineHeight: 30 }]} accessibilityRole="header">{practice.prompt}</Text>
      {!done && practice.answerType === 'choice' && (
        <View style={{ gap: 10 }} accessibilityRole="radiogroup">
          {practice.options?.map((o) => {
            const on = draft === o.id;
            return (
              <TouchableOpacity key={o.id} testID={`choice-${o.id}`} onPress={() => { setDraft(o.id); setMessage(''); }} disabled={!!busy} accessibilityRole="radio" accessibilityState={{ checked: on, selected: on }} accessibilityLabel={o.text}
                style={[ui.input, { flexDirection: 'row', alignItems: 'center', gap: 12 }, on && { borderColor: colors.primary, backgroundColor: colors.navActiveBg }]}>
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? colors.primary : colors.textDim, backgroundColor: on ? colors.primary : 'transparent' }} />
                <Text style={[ui.text, { flex: 1 }]}>{o.text}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {!done && practice.answerType !== 'choice' && (
        <TextInput testID="practice-input" style={ui.input} value={draft} onChangeText={setDraft} placeholder={PLACEHOLDER[practice.answerType]} placeholderTextColor={colors.textDim}
          accessibilityLabel="Your answer" maxLength={60} editable={!busy} autoCorrect={false} autoCapitalize="none" onSubmitEditing={() => { if (draft.trim()) void send(); }} />
      )}
      {practice.hints.map((h, i) => <View key={i} style={ui.note}><Text style={ui.text}>Hint {i + 1}: {h}</Text></View>)}
      {!!message && <Text style={[ui.text, { color: colors.accentOrange }]} accessibilityRole="alert" testID="practice-message">{message}</Text>}
      {done ? (
        <View accessibilityLiveRegion="polite" testID="practice-done" style={[ui.note, { borderLeftWidth: 4, borderLeftColor: done === 'shown' ? colors.accentOrange : colors.accentGreen }]}>
          <Text style={[ui.text, { fontWeight: '700' }]}>{ENDING[done]}</Text>
          <Text style={ui.text}>Answer: {practice.answer}</Text>
          <Text style={ui.text}>{practice.solution}</Text>
        </View>
      ) : (
        <View style={ui.row}>
          <Btn ui={ui} colors={colors} main label="Check my answer" onPress={send} disabled={!draft.trim() || !!busy} busy={busy === 'answer'} testID="practice-send" />
          {practice.hints.length < practice.hintCount && <Btn ui={ui} colors={colors} label={practice.hints.length ? 'Another hint' : 'Show a hint'} icon="lightbulb" onPress={hint} disabled={!!busy} busy={busy === 'hint'} testID="practice-hint" />}
        </View>
      )}
    </View>
  );
}
