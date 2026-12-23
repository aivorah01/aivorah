// A plain table in a card. It scrolls sideways on a phone.
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { CaStyles } from '../../current-affairs/styles';

const FIRST = { flex: 1.6 };

export default function Table({ styles, title, sub, head, rows, testID }: { styles: CaStyles; title: string; sub?: string; head: string[]; rows: string[][]; testID?: string }) {
  return (
    <View style={styles.card} testID={testID}>
      <Text style={styles.cardTitle}>{title}</Text>
      {!!sub && <Text style={styles.cardSub}>{sub}</Text>}
      {rows.length ? (
        <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
          <View style={{ flex: 1, minWidth: head.length * 130 }}>
            <View style={styles.thRow}>{head.map((h, i) => <Text key={h} style={[styles.th, !i && FIRST]}>{h}</Text>)}</View>
            {rows.map((r, n) => (
              <View key={`${n}-${r[0]}`} style={styles.tr}>{r.map((v, i) => <Text key={head[i]} style={[styles.td, !i && FIRST]}>{v}</Text>)}</View>
            ))}
          </View>
        </ScrollView>
      ) : <Text style={[styles.message, { marginTop: 10 }]}>No data yet.</Text>}
    </View>
  );
}
