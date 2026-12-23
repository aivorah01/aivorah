// The parts behind Skill Checks and Skill Lessons, and whether each is working.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { lessonsAdminApi } from '../../../../features/lessons/api';
import type { Engine, EngineList } from '../../../../features/lessons/types';
import type { CaStyles } from '../../current-affairs/styles';
import { Button, Field, Segment } from '../../current-affairs/components/ui';
import { useSave } from '../useSave';

const WHAT: Record<string, string> = { content: 'Keeps the skill map and the lessons.', assessment: 'Asks questions, marks them and works out what a student knows.', teaching: 'Chooses the next lesson and runs it.' };
const JOBS = [{ value: 'content', label: 'Content' }, { value: 'assessment', label: 'Assessment' }, { value: 'teaching', label: 'Teaching' }];

function stateOf(e: Engine): string {
  if (e.status === 'disabled') return 'Turned off';
  if (e.status === 'registered') return 'Ready to use, not in use';
  return e.health?.healthy ? 'Working' : 'Not answering';
}

export default function Engines({ styles, data, onChanged }: { styles: CaStyles; data: EngineList; onChanged: () => Promise<void> }) {
  const { busy, error, save } = useSave(onChanged);
  const [asking, setAsking] = useState<string | null>(null); // turning an engine off is asked twice
  const [form, setForm] = useState<{ engineId: string; baseUrl: string } | null>(null);
  const waiting = data.events.waiting.length;
  return (
    <View style={{ gap: 14 }} testID="engines">
      <Text style={styles.message}>Three engines work together here. One can be replaced by another that keeps the same agreement. One that does not is refused.</Text>
      {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      {data.engines.map((e) => (
        <View key={e.id} style={[styles.card, { gap: 6 }]} testID={`engine-${e.engineId}-${e.status}`}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={styles.cardTitle}>{e.title}</Text>
            <Text style={styles.chip}>{stateOf(e)}</Text>
          </View>
          <Text style={styles.message}>{WHAT[e.engineId]}</Text>
          <Text style={styles.listMeta}>Version {e.version}, agreement {e.contract}, address {e.baseUrl}{e.health ? `, checked ${new Date(e.health.checkedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}</Text>
          <View style={styles.row}>
            {e.status !== 'active' && <Button styles={styles} kind="primary" label={e.status === 'disabled' ? 'Turn on' : 'Use this one'} disabled={busy} onPress={() => save(() => lessonsAdminApi.switchEngine(e.id, 'activate'))} testID={`activate-${e.engineId}`} />}
            {e.status === 'active' && asking !== e.id && <Button styles={styles} kind="danger" label="Turn off" disabled={busy} onPress={() => setAsking(e.id)} testID={`off-${e.engineId}`} />}
            {asking === e.id && e.status === 'active' && (
              <>
                <Text style={styles.message}>Skill Lessons will stop for students until it is on again.</Text>
                <Button styles={styles} kind="danger" label="Yes, turn off" disabled={busy} onPress={async () => { await save(() => lessonsAdminApi.switchEngine(e.id, 'disable')); setAsking(null); }} testID={`off-yes-${e.engineId}`} />
                <Button styles={styles} label="Keep it on" disabled={busy} onPress={() => setAsking(null)} />
              </>
            )}
          </View>
        </View>
      ))}
      <View style={[styles.card, { gap: 8 }]}>
        <Text style={styles.cardTitle}>Messages between engines</Text>
        <Text style={styles.message}>{waiting ? `${waiting} message${waiting === 1 ? ' is' : 's are'} waiting to be delivered.` : 'All messages were delivered.'}</Text>
        {!!waiting && <View style={styles.row}><Button styles={styles} label="Send again" icon="refresh-cw" disabled={busy} onPress={() => save(lessonsAdminApi.resendEvents)} testID="events-retry" /></View>}
      </View>
      {!form && <View style={styles.row}><Button styles={styles} icon="plus" label="Add another engine" onPress={() => setForm({ engineId: 'content', baseUrl: '' })} testID="engine-add" /></View>}
      {form && (
        <View style={[styles.card, { gap: 6 }]}>
          <Text style={styles.cardTitle}>Add another engine</Text>
          <Text style={styles.cardSub}>It is checked first, and it is not used until you choose it. The address must be on this server or on the allowed list.</Text>
          <Segment styles={styles} testID="engine-job" options={JOBS} value={form.engineId} onChange={(engineId) => setForm({ ...form, engineId })} />
          <Field styles={styles} label="Address" value={form.baseUrl} onChange={(baseUrl) => setForm({ ...form, baseUrl })} placeholder="https://" testID="engine-url" />
          <View style={[styles.row, { marginTop: 8 }]}>
            <Button styles={styles} kind="primary" label="Check and add" disabled={busy || !form.baseUrl.trim()} onPress={async () => { if (await save(() => lessonsAdminApi.addEngine(form.engineId, form.baseUrl.trim()))) setForm(null); }} testID="engine-save" />
            <Button styles={styles} label="Cancel" disabled={busy} onPress={() => setForm(null)} />
          </View>
        </View>
      )}
    </View>
  );
}
