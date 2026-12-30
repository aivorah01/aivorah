import React, { memo, useState } from 'react';
import { View, Text, Pressable, Image, StyleSheet } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import type { AppColors } from '../../../../theme';
import type { Student } from '../types';
import { StudentStatusBadge } from '../../../../components/common/StudentStatusBadge';
import { resolveStudentStatus } from '../../../../utils/studentStatus';
import { initials, toTitleCase, avatarGradient, studentClassLabel } from '../utils/studentDisplay';
import { normalizeCurriculum } from '../../../../utils/curriculum';
import { studentProgress } from '../utils/studentFilters';
import type { makeStyles } from '../styles';

function StudentAvatarComponent({ photoUrl, name, grad, styles }: {
  photoUrl?: string; name: string; grad: [string, string]; styles: ReturnType<typeof makeStyles>;
}) {
  const [imgErr, setImgErr] = useState(false);
  if (photoUrl && !imgErr) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={styles.avatar}
        onError={() => setImgErr(true)}
      />
    );
  }
  return (
    <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatar}>
      <Text style={styles.avatarText}>{initials(name)}</Text>
    </LinearGradient>
  );
}
export const StudentAvatar = memo(StudentAvatarComponent);

interface Props {
  student: Student;
  colors: AppColors;
  styles: ReturnType<typeof makeStyles>;
  width: number | '100%';
  removingId: string | null;
  onPress: () => void;
  onMessage: () => void;
  onAssign: () => void;
  onRemove: () => void;
}

const ringLength = 2 * Math.PI * 25;
const formatNumber = (value?: number | null) => Number.isFinite(value) ? Number(value).toLocaleString() : '—';

function formatLastSeen(value?: string | null) {
  if (!value) return 'No activity recorded';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unavailable';
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };
  if (value.includes('T')) options.timeStyle = 'short';
  else options.timeZone = 'UTC';
  return date.toLocaleString('en-IN', options);
}

export default function StudentCard({
  student: s, colors, styles, width, removingId, onPress, onMessage, onAssign, onRemove,
}: Props) {
  const displayName = toTitleCase(s.name);
  const grad = avatarGradient(displayName);
  const status = resolveStudentStatus(s);
  const progress = studentProgress(s);
  const completion = Math.max(0, Math.min(progress ?? 0, 100));
  const ringColor = status === 'needs_attention' ? colors.accentOrange : colors.accentGreen;
  const completed = Array.isArray(s.completedTopics) ? s.completedTopics.length : null;
  // The server counts only the subjects this teacher teaches the student.
  const scoped: string[] = Array.isArray((s as any).scopedSubjects) ? (s as any).scopedSubjects : [];
  const [focused, setFocused] = useState(false);
  const metrics = [
    { label: 'XP', value: formatNumber(s.xpPoints), icon: 'award', color: colors.accentOrange },
    { label: 'Streak', value: Number.isFinite(s.currentStreak) ? `${s.currentStreak} ${s.currentStreak === 1 ? 'day' : 'days'}` : '—', icon: 'zap', color: colors.accentOrange },
    { label: scoped.length === 1 ? `${scoped[0]} topics` : scoped.length ? 'Topics in your subjects' : 'Topics', value: `${formatNumber(completed)} / ${formatNumber(s.totalTopics)}`, icon: 'book-open', color: colors.textMuted },
  ] as const;
  const actions = [
    { key: 'message', title: 'Message', icon: 'message-square', onPress: onMessage },
    { key: 'assign', title: 'Assign Task', icon: 'file-plus', onPress: onAssign },
    { key: 'progress', title: 'View Progress', icon: 'bar-chart-2', onPress },
  ] as const;

  return (
    <View style={[styles.studentCard, { width }, focused && { borderColor: colors.primary }]}>
      <Pressable testID={`teacher-students-card-${s.id}`} style={StyleSheet.absoluteFill}
        accessibilityRole="button" accessibilityLabel={`Open progress for ${displayName}`}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onPress} />
      <View pointerEvents="none" style={styles.cardBody}>
        <View style={styles.cardTop}>
          <StudentAvatar key={s.photoUrl} photoUrl={s.photoUrl} name={displayName} grad={grad} styles={styles} />
          <View style={styles.cardInfo}>
            <View style={styles.identity}>
              <Text style={styles.studentName}>{displayName}</Text>
              <StudentStatusBadge status={status} testID={`teacher-students-status-${s.id}`} />
            </View>
            <Text style={styles.studentMeta}>{studentClassLabel(s)} · {normalizeCurriculum(s.curriculum) || 'Curriculum unavailable'}</Text>
          </View>
          <Feather name="chevron-right" size={16} color={colors.textMuted} />
        </View>

        <View style={styles.cardStats}>
          <View style={styles.progressRing} accessibilityRole={progress === null ? undefined : 'progressbar'}
            accessibilityValue={progress === null ? undefined : { min: 0, max: 100, now: completion }}
            accessibilityLabel={progress === null ? 'Learning progress unavailable' : 'Learning progress'}>
            <Svg width={58} height={58} viewBox="0 0 58 58" style={StyleSheet.absoluteFill}>
              <Circle cx={29} cy={29} r={25} fill="none" stroke={colors.borderColor} strokeWidth={5} />
              {completion > 0 && <Circle cx={29} cy={29} r={25} fill="none" stroke={ringColor} strokeWidth={5}
                strokeLinecap="round" strokeDasharray={[ringLength, ringLength]} strokeDashoffset={ringLength * (1 - completion / 100)}
                rotation={-90} originX={29} originY={29} />}
            </Svg>
            <Text style={styles.progressText}>{progress === null ? '—' : `${progress}%`}</Text>
          </View>
          <View style={styles.metrics}>
            {metrics.map(metric => (
              <View key={metric.label} style={styles.metric}>
                <View style={styles.metricValueRow}>
                  <Feather name={metric.icon} size={14} color={metric.color} />
                  <Text style={styles.cardStatVal}>{metric.value}</Text>
                </View>
                <Text style={styles.metricLabel}>{metric.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.lastSeen}>
          <Feather name="clock" size={13} color={colors.textMuted} />
          <Text style={styles.studentMeta}>Last seen: {formatLastSeen(s.lastActive)}</Text>
        </View>
      </View>
      <View pointerEvents="box-none" style={styles.cardActions}>
        {actions.map(action => (
          <Pressable key={action.key} testID={`teacher-students-${action.key}-${s.id}`} accessibilityRole="button"
            accessibilityHint={action.key === 'message' ? 'Open this student’s family room' : undefined}
            style={[styles.cardAction, action.key === 'progress' && styles.progressAction]} onPress={action.onPress}>
            <Feather name={action.icon} size={13} color={action.key === 'progress' ? colors.primary : colors.textMain} />
            <Text style={[styles.cardActionText, action.key === 'progress' && styles.progressActionText]}>{action.title}</Text>
          </Pressable>
        ))}
        <Pressable testID={`teacher-students-remove-${s.id}`} accessibilityRole="button" accessibilityLabel={`Remove ${displayName}`}
          onPress={onRemove} disabled={removingId === s.id} style={styles.removeAction}>
          {removingId === s.id ? <ActivityIndicator size="small" color={colors.accentRed} />
            : <Feather name="user-minus" size={15} color={colors.accentRed} />}
        </Pressable>
      </View>
    </View>
  );
}
