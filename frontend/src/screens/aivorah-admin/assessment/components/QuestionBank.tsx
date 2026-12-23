import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { assessmentAdminApi } from '../../../../features/assessment/api';
import { ITEM_TYPE, showDate } from '../../../../features/assessment/words';
import type { Bank, BankItem, ReviewStatus } from '../../../../features/assessment/types';
import type { CaStyles } from '../../current-affairs/styles';
import { Button, Segment } from '../../current-affairs/components/ui';

const STATUS: { value: ReviewStatus; label: string }[] = [
  { value: 'in_review', label: 'To check' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'retired', label: 'Retired' },
];
const PAGE = 25;
const MAX_AT_ONCE = 200; // the server's limit for one decision
const ref = (i: BankItem) => `${i.itemId}@${i.version}`;

function answerText(i: BankItem): string {
  const a = i.answer || {};
  if (i.type === 'explain') return 'Read by a teacher';
  if (i.type === 'mcq') return i.options?.find((o) => o.id === a.optionId)?.text || '';
  if (i.type === 'division') return `${a.quotient} remainder ${a.remainder}`;
  return [a.value, a.unit].filter((v) => v !== undefined && v !== null).join(' ');
}

export default function QuestionBank({ styles, bank, onChanged }: { styles: CaStyles; bank: Bank; onChanged: () => Promise<void> }) {
  const [concept, setConcept] = useState(bank.concepts[0]?.id || '');
  const [status, setStatus] = useState<ReviewStatus>('in_review');
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ofConcept = useMemo(() => bank.items.filter((i) => i.conceptId === concept), [bank, concept]);
  const items = ofConcept.filter((i) => i.reviewStatus === status);
  const shown = items.slice(0, limit);
  const chosen = items.filter((i) => picked.has(ref(i)));
  const microSkills = useMemo(() => new Map((bank.concepts.find((c) => c.id === concept)?.microSkills || []).map((m) => [m.id, m])), [bank, concept]);
  const reset = () => { setLimit(PAGE); setPicked(new Set()); setError(''); };
  const toggle = (i: BankItem) => setPicked((prev) => {
    const next = new Set(prev);
    if (!next.delete(ref(i))) next.add(ref(i));
    return next;
  });
  const allPicked = shown.length > 0 && shown.every((i) => picked.has(ref(i)));

  const decide = async (to: Exclude<ReviewStatus, 'in_review'>) => {
    if (busy || !chosen.length) return;
    setBusy(true);
    setError('');
    try {
      await assessmentAdminApi.review(chosen.slice(0, MAX_AT_ONCE).map((i) => ({ itemId: i.itemId, version: i.version })), to);
      setPicked(new Set());
      await onChanged();
    } catch (err: any) {
      setError(err?.message || 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.message}>Students only see approved questions. These starter questions were made for this feature and are not from a textbook, so a maths teacher should read them first.</Text>
      <Segment styles={styles} testID="bank-concept" value={concept} onChange={(v) => { setConcept(v); reset(); }}
        options={bank.concepts.map((c) => ({ value: c.id, label: `${c.title} (${bank.items.filter((i) => i.conceptId === c.id && i.reviewStatus === 'approved').length} approved)` }))} />
      <Segment styles={styles} testID="bank-status" value={status} onChange={(v) => { setStatus(v); reset(); }}
        options={STATUS.map((s) => ({ value: s.value, label: `${s.label} (${ofConcept.filter((i) => i.reviewStatus === s.value).length})` }))} />

      {!!items.length && (
        <View style={styles.row}>
          <Button styles={styles} testID="bank-pick-all" label={allPicked ? 'Clear' : `Choose the ${shown.length} shown`} disabled={busy}
            onPress={() => setPicked(allPicked ? new Set() : new Set(shown.map(ref)))} />
          <Text style={styles.message}>{chosen.length} chosen</Text>
          {status !== 'approved' && <Button styles={styles} testID="bank-approve" kind="primary" icon="check" label="Approve" disabled={busy || !chosen.length} onPress={() => decide('approved')} />}
          {status === 'in_review' && <Button styles={styles} testID="bank-reject" kind="danger" icon="x" label="Reject" disabled={busy || !chosen.length} onPress={() => decide('rejected')} />}
          {status === 'approved' && <Button styles={styles} testID="bank-retire" kind="danger" icon="archive" label="Stop using" disabled={busy || !chosen.length} onPress={() => decide('retired')} />}
        </View>
      )}
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      {!items.length && <Text style={styles.message}>No questions here.</Text>}
      {shown.map((i) => {
        const on = picked.has(ref(i));
        return (
          <TouchableOpacity key={ref(i)} testID={`item-${i.itemId}`} style={[styles.card, { gap: 6 }]} onPress={() => toggle(i)} activeOpacity={0.85} disabled={busy}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={i.prompt}>
            <View style={styles.row}>
              <View style={[styles.radio, on && styles.radioOn]} />
              <Text style={[styles.listTitle, { flex: 1, fontSize: 16 }]}>{i.prompt}</Text>
            </View>
            {!!i.options && <Text style={styles.message}>Choices: {i.options.map((o) => o.text).join('  |  ')}</Text>}
            <Text style={styles.message}>Answer: {answerText(i)}</Text>
            <Text style={styles.message}>Shown after answering: {i.solution}</Text>
            {!!i.hints.length && <Text style={styles.message}>Hints: {i.hints.join('  |  ')}</Text>}
            <Text style={styles.listMeta}>{ITEM_TYPE[i.type]}, tests {i.dimension}{i.unfamiliar ? ' in a new situation' : ''}, level {i.difficulty}, {i.itemId} version {i.version}</Text>
            <Text style={styles.listMeta}>Small skill: {microSkills.get(i.microSkillId)?.title || i.microSkillId}</Text>
            <Text style={styles.listMeta} testID={`source-${i.itemId}`}>Source: {i.provenance}{i.reviewedAt ? `. Last decision on ${showDate(i.reviewedAt)}` : '. Not checked by anyone yet'}</Text>
          </TouchableOpacity>
        );
      })}
      {items.length > limit && <Button styles={styles} label={`Show more (${items.length - limit} left)`} onPress={() => setLimit(limit + PAGE)} testID="bank-more" />}
    </View>
  );
}
