import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { TicketMessage } from './supportApi';

const SEEN_GREEN = '#16A34A';

/** One tick: sent, the other person is offline. Two: delivered. Two green: seen. */
export default function MessageTicks({ message, color }: { message: TicketMessage; color: string }) {
  const seen = !!message.seenAt;
  const delivered = seen || !!message.deliveredAt;
  const tint = seen ? SEEN_GREEN : color;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={seen ? 'Seen' : delivered ? 'Delivered' : 'Sent'} style={styles.row}>
      <Feather name="check" size={14} color={tint} />
      {delivered && <Feather name="check" size={14} color={tint} style={styles.second} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  second: { marginLeft: -8 },
});
