import React from 'react';
import { View, Text, Switch } from 'react-native';
import type { NotificationPrefs } from '../types';

const ITEMS: Array<{ key: keyof NotificationPrefs; label: string; sub: string }> = [
  { key: 'assignmentAlerts', label: 'Assignment Alerts', sub: 'New assignments for your child' },
  { key: 'teacherMessages', label: 'Teacher Messages', sub: 'New messages from teachers' },
  { key: 'weeklyReport', label: 'Weekly Progress Report', sub: "Your child's last week, in the bell every Monday" },
  { key: 'progressNudges', label: 'AI Progress Nudges', sub: 'Tips when your child needs attention, in the bell' },
  { key: 'challengeUpdates', label: 'Challenge Updates', sub: 'New challenges and rankings' },
];

export default function NotificationsCard({ prefs, error, onToggle, styles, colors }: {
  prefs: NotificationPrefs; error?: string; onToggle: (key: keyof NotificationPrefs, value: boolean) => void; styles: any; colors: any;
}) {
  return (
    <View style={styles.card}>
      {ITEMS.map((item, i) => (
        <View key={item.key}>
          {i > 0 && <View style={styles.divider} />}
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>{item.label}</Text>
              <Text style={styles.fieldSub}>{item.sub}</Text>
            </View>
            <Switch
              value={prefs[item.key]}
              onValueChange={(v) => onToggle(item.key, v)}
              trackColor={{ false: colors.borderColor, true: colors.accentYellow }}
              thumbColor="white"
              accessibilityLabel={item.label}
            />
          </View>
        </View>
      ))}
      {!!error && <Text style={[styles.fieldSub, { color: colors.accentRed }]} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}
