/**
 * Validation & sync summary for a draft: blocking errors, conflicts, teacher /
 * class mismatches and warnings, each naming the day, period, teacher, class
 * and room. Pressing an issue jumps to its cell. Mismatches can be reconciled
 * into the counterpart drafts (never straight into a published timetable).
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { radius, fonts } from '../../../theme';
import type { Issue, Validation } from '../types';
import { fmtDateTime } from '../utils';
import { TTCard, TTText, TTButton, useTones } from '../ui/TimetableUi';

export default function ValidationPanel({ validation, stale, checking, onValidate, onIssuePress, onReconcile, reconciling, testID }: {
  validation: Validation | null; stale: boolean; checking: boolean; onValidate: () => void; onIssuePress?: (i: Issue) => void;
  onReconcile?: () => void; reconciling?: boolean; testID?: string;
}) {
  const { colors } = useTheme();
  const tones = useTones();
  const s = validation?.summary;
  const rows: { icon: any; label: string; n: number; tone: 'error' | 'warning' | 'success' }[] = s ? [
    { icon: 'alert-octagon', label: `${s.errors - s.conflicts - s.mismatches} Error${s.errors - s.conflicts - s.mismatches === 1 ? '' : 's'}`, n: s.errors - s.conflicts - s.mismatches, tone: 'error' },
    { icon: 'users', label: `${s.conflicts} Conflict${s.conflicts === 1 ? '' : 's'} (double-booked)`, n: s.conflicts, tone: 'error' },
    { icon: 'git-merge', label: `${s.mismatches} Synchronization mismatch${s.mismatches === 1 ? '' : 'es'}`, n: s.mismatches, tone: 'error' },
    { icon: 'alert-triangle', label: `${s.warnings} Warning${s.warnings === 1 ? '' : 's'}`, n: s.warnings, tone: 'warning' },
  ] : [];

  return (
    <TTCard testID={testID} style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TTText variant="h3" style={{ flex: 1 }}>Validation & synchronization</TTText>
        <Pressable onPress={onValidate} accessibilityRole="button" accessibilityLabel="Run the checks again" hitSlop={8} disabled={checking}>
          <Feather name="refresh-cw" size={18} color={checking ? colors.textDim : colors.primary} />
        </Pressable>
      </View>
      {!validation ? (
        <TTText variant="small">{checking ? 'Checking against every published timetable…' : 'Not checked yet. Validate to check teachers, rooms and the matching teacher/class timetables.'}</TTText>
      ) : (
        <>
          {stale && <TTText variant="small" color={tones.warning.fg}>The draft changed since this check. Validate again before publishing.</TTText>}
          {validation.ok && validation.warnings.length === 0 ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: radius.sm, backgroundColor: tones.success.bg, borderWidth: 1, borderColor: tones.success.border }} testID="tt-validation-ok">
              <Feather name="check-circle" size={20} color={tones.success.fg} />
              <Text style={{ flex: 1, fontFamily: fonts.sans, fontWeight: '700', color: tones.success.fg }}>No conflicts. Teacher and class timetables agree. Ready to publish.</Text>
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              {rows.map((r) => (
                <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: r.n ? tones[r.tone].border : colors.borderColor, backgroundColor: r.n ? tones[r.tone].bg : 'transparent' }}>
                  <Feather name={r.n ? r.icon : 'check-circle'} size={17} color={r.n ? tones[r.tone].fg : tones.success.fg} />
                  <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 14.5, fontWeight: '700', color: r.n ? tones[r.tone].fg : colors.textMuted }}>{r.label}</Text>
                </View>
              ))}
            </View>
          )}
          {validation.errors.length > 0 && <IssueList title="Must fix before publishing" issues={validation.errors} tone="error" onPress={onIssuePress} />}
          {validation.warnings.length > 0 && <IssueList title="Warnings" issues={validation.warnings} tone="warning" onPress={onIssuePress} />}
          {!!onReconcile && (s?.mismatches || 0) > 0 && (
            <View style={{ gap: 6 }}>
              <TTText variant="small">Make the matching teacher/class timetables agree with this draft. They change as drafts you review and publish together, never on their own.</TTText>
              <TTButton variant="secondary" icon="git-merge" label="Reconcile matching timetables" onPress={onReconcile} loading={reconciling} testID="tt-reconcile" />
            </View>
          )}
          <TTText variant="small">Checked {fmtDateTime(validation.checkedAt)}</TTText>
        </>
      )}
      <TTButton variant="secondary" icon="shield" label={checking ? 'Checking…' : 'Validate'} onPress={onValidate} loading={checking} testID="tt-validate" />
    </TTCard>
  );
}

function IssueList({ title, issues, tone, onPress }: { title: string; issues: Issue[]; tone: 'error' | 'warning'; onPress?: (i: Issue) => void }) {
  const { colors } = useTheme();
  const tones = useTones();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 14.5, color: tones[tone].fg }}>{title} ({issues.length})</Text>
      {issues.slice(0, 60).map((i, n) => (
        <Pressable key={`${i.code}-${n}`} onPress={() => onPress?.(i)} accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={`${i.message}${onPress ? '. Show in timetable' : ''}`} testID={`tt-issue-${i.code}`}
          style={(s: any) => [{ flexDirection: 'row', gap: 8, padding: 8, borderRadius: radius.sm }, s.hovered && onPress && { backgroundColor: colors.cardHover }]}>
          <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: tones[tone].fg }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.textMain, lineHeight: 20 }}>{i.message}</Text>
            {(i.room || i.teacherName) && (
              <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: colors.textDim }}>{[i.classLabel, i.teacherName, i.room].filter(Boolean).join(' · ')}</Text>
            )}
          </View>
          {onPress && <Feather name="crosshair" size={15} color={colors.textDim} style={{ marginTop: 3 }} />}
        </Pressable>
      ))}
      {issues.length > 60 && <TTText variant="small">…and {issues.length - 60} more.</TTText>}
    </View>
  );
}
