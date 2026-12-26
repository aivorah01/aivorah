import React from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import Icon from '../../../../components/common/Icon';
import type { AppColors } from '../../../../theme';
import type { ChildData } from '../types';
import ChildCard from './ChildCard';
import AddYourChild from '../../onboarding/components/AddYourChild';

export default function ChildrenSection({
  childrenList, childrenLoading, selectedChild, onSelectChild, onViewCreds, onAddChild,
  isWide, colors, s,
}: {
  childrenList: ChildData[]; childrenLoading: boolean; selectedChild: ChildData;
  onSelectChild: (c: ChildData) => void; onViewCreds: (c: ChildData) => void;
  onAddChild: () => void; isWide: boolean; colors: AppColors; s: any;
}) {
  const child = selectedChild;

  if (!childrenLoading && childrenList.length === 0) {
    return <AddYourChild onAdd={onAddChild} />;
  }

  return (
    <View style={[s.childSection, isWide && { flex: 1 }]}>
      <Text style={s.sectionTitle}>My Children</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.childScroll}>
        {childrenLoading ? (
          <ActivityIndicator color={colors.accentYellow} style={{ marginTop: 40, marginLeft: 8 }} />
        ) : (
          <>
            {childrenList.map(ch => (
              <ChildCard
                key={ch.id} child={ch}
                isSelected={selectedChild.id === ch.id}
                onPress={() => onSelectChild(ch)}
                onViewCreds={onViewCreds}
                colors={colors} s={s}
              />
            ))}
            <TouchableOpacity style={s.addChildBtn} onPress={onAddChild} activeOpacity={0.7} accessibilityRole="button">
              <Icon name="plus" size={20} color={colors.textDim} />
              <Text style={s.addChildText}>Add Child</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* ── Child interest insights ── */}
      {child.id ? (() => {
        const mins = child.studyTimeMinutes ?? 0;
        const streak = child.currentStreak ?? 0;
        const topics = child.completedTopics ?? [];
        const lastLesson = child.lastLesson || '';

        const subjectCounts: Record<string, number> = {};
        topics.forEach((t: string) => {
          const sub = t.split('|')[0] || t;
          subjectCounts[sub] = (subjectCounts[sub] || 0) + 1;
        });
        const topSubject = Object.entries(subjectCounts).sort((a, b) => b[1] - a[1])[0]?.[0]
          || (lastLesson ? lastLesson.split('·')[0]?.trim() : null)
          || 'Not known yet';

        const streakText = streak > 0 ? `${streak} day${streak === 1 ? '' : 's'} in a row` : 'No streak right now';

        const studyHint = mins >= 60
          ? `${Math.round(mins / 60)}h studied in total`
          : mins > 0 ? `${mins}m studied in total` : 'No sessions yet';

        return (
          <View style={s.insightChipsCol}>
            <View style={s.insightChip}>
              <View style={s.insightChipIcon}><Feather name="book-open" size={13} color={colors.accentYellow} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.insightChipTitle}>Top Interest</Text>
                <Text style={s.insightChipBody}>{topSubject}</Text>
              </View>
            </View>
            <View style={s.insightChip}>
              <View style={s.insightChipIcon}><Feather name="zap" size={13} color={colors.accentYellow} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.insightChipTitle}>Days on Aivorah</Text>
                <Text style={s.insightChipBody}>{streakText}</Text>
              </View>
            </View>
            <View style={s.insightChip}>
              <View style={s.insightChipIcon}><Feather name="clock" size={13} color={colors.accentYellow} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.insightChipTitle}>Study Time</Text>
                <Text style={s.insightChipBody}>{studyHint}</Text>
              </View>
            </View>
          </View>
        );
      })() : null}
    </View>
  );
}
