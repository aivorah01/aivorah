import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Icon from '../../../../components/common/Icon';
import { spacing } from '../../../../theme';
import { CardShape } from './common/CardShape';
import type { AppColors } from '../../../../theme';
import type { RecentActivityItem } from '../types';

export default function StudentOverviewCard({
  colors, gold, totalStudents, activeToday, needsAttentionCount, recentStudents, styles, navigation,
  classesCount, isDark = false,
}: {
  /** Classes this teacher teaches (Website Redesign, Phase 4: shown beside Total Students). */
  classesCount?: number;
  isDark?: boolean;
  colors: AppColors;
  gold: string;
  totalStudents: number;
  activeToday: number;
  needsAttentionCount: number;
  recentStudents: RecentActivityItem[];
  styles: any;
  navigation: any;
}) {
  return (
    <TouchableOpacity style={[styles.card, styles.topCard ?? styles.flex1]} activeOpacity={0.85} onPress={() => navigation.navigate('TeacherStudents' as any)}>
      <CardShape tone="yellow" corner="bottom-right" isDark={isDark} />
      <View style={styles.cardHeader}>
        <Icon name="users" size={20} color={colors.accentOrange} />
        <Text style={styles.cardTitle}>Student Overview</Text>
        <Icon name="chevron-right" size={20} color={colors.textMuted} />
      </View>
      <View style={styles.overviewTiles}>
        <View style={[styles.overviewTile, { backgroundColor: colors.tintMint }]}>
          <Icon name="users" size={23} color={colors.accentGreen} />
          <View style={styles.overviewTileInfo}>
            <Text style={styles.bigNumber}>{totalStudents}</Text>
            <Text style={[styles.changeText, { color: colors.accentGreen }]}>Total Students</Text>
          </View>
        </View>
        {classesCount != null && (
          <View style={[styles.overviewTile, { backgroundColor: colors.tintBlue }]}>
            <Icon name="layers" size={23} color={colors.accentBlue} />
            <View style={styles.overviewTileInfo}>
              <Text style={styles.bigNumber}>{classesCount}</Text>
              <Text style={[styles.changeText, { color: colors.accentBlue }]}>{classesCount === 1 ? 'Class' : 'Classes'}</Text>
            </View>
          </View>
        )}
      </View>
      <View style={styles.overviewDivider} />
      <View style={styles.overviewRow}>
        <TouchableOpacity style={styles.overviewStat} activeOpacity={0.7}
          onPress={(e) => { e.stopPropagation(); navigation.navigate('TeacherStudents' as any, { initialTab: 'Active Today' }); }}>
          <Text style={[styles.overviewVal, { color: colors.accentGreen }]}>{activeToday}</Text>
          <Text style={styles.overviewKey}>Active Today</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.overviewStat, { borderLeftWidth: 1, borderLeftColor: colors.borderColor }]} activeOpacity={0.7}
          onPress={(e) => { e.stopPropagation(); navigation.navigate('TeacherStudents' as any, { initialTab: 'Needs Attention' }); }}>
          <Text style={[styles.overviewVal, { color: colors.accentRed }]}>{needsAttentionCount}</Text>
          <Text style={styles.overviewKey}>Need Attention</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.overviewDivider, { marginTop: spacing.md, marginBottom: spacing.md }]} />
      <View style={styles.recentHeading}>
        <Feather name="clock" size={15} color={colors.primary} />
        <Text style={styles.recentHeadingText}>Recent Activity</Text>
      </View>
      {recentStudents.length === 0 ? (
        <Text style={[styles.overviewLabel, { textAlign: 'center', marginVertical: spacing.sm }]}>
          No recent activity
        </Text>
      ) : (
        <View style={{ gap: spacing.xs }}>
          {recentStudents.map((item, i) => (
            <TouchableOpacity key={item.id} activeOpacity={0.7}
              style={[styles.actRowCompact, i < recentStudents.length - 1 && styles.actBorderCompact]}
              onPress={(e) => { e.stopPropagation(); navigation.navigate('TeacherProgress' as any, { studentId: item.studentId }); }}>
              <View style={[styles.actAvatarCompact, { backgroundColor: gold + '15' }]}>
                <Feather name={item.icon} size={13} color={gold} />
              </View>
              <View style={styles.actInfoCompact}>
                <Text style={styles.actNameCompact} numberOfLines={1}>{item.name}</Text>
                <Text style={styles.actActionCompact} numberOfLines={1}>
                  {item.title ? (
                    <>
                      {item.prefix}
                      <Text style={{ fontWeight: '700', color: colors.textMain }}>{item.title}</Text>
                      {item.suffix}
                    </>
                  ) : item.action}
                </Text>
              </View>
              <View style={styles.actRightCompact}>
                <Text style={styles.actTimeCompact}>{item.time}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </TouchableOpacity>
  );
}
