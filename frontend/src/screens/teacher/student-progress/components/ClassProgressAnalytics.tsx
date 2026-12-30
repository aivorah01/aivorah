import { dateTimeLabel } from '../../../../utils/dateLabels';
import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { useTheme } from '../../../../context/ThemeContext';
import { resolveStudentStatus } from '../../../../utils/studentStatus';
import type { AppColors } from '../../../../theme';
import type { HeatmapStudent, HeatmapTopic, RosterStudent, TopicMasteryStatus } from '../types';
import { computeSubjectSummary, type SubjectProgressCard } from '../utils/subjectSummary';
import { masteryMeta, summarizeStudentMastery } from '../utils/masteryDisplay';
import { FilterDropdown } from './TopFilters';
import { useStudentProgressDetails } from '../hooks/useStudentProgressDetails';

type Styles = ReturnType<typeof makeStyles>;
type History = (student: HeatmapStudent, topic: string) => void;
const statusGroups: { label: string; states: TopicMasteryStatus[]; color: string }[] = [
  { label: 'Mastered', states: ['mastered'], color: '#2f873e' },
  { label: 'Trying', states: ['trying'], color: '#e8ac20' },
  { label: 'Needs support', states: ['dropped', 'stuck'], color: '#d44f4a' },
  { label: 'Not started', states: ['not_started'], color: '#91949a' },
];
const percent = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? '—' : `${value}%`;
const safeWidth = (value: number) => `${Math.max(0, Math.min(100, value))}%` as const;
const dateLabel = (value?: string | null) => dateTimeLabel(value, 'Unavailable');
const minutes = (value: number) => Number.isFinite(value) ? `${Math.floor(value / 60) ? `${Math.floor(value / 60)}h ` : ''}${value % 60}m` : 'Unavailable';
const attention = (student: RosterStudent) => student.needsAttention || resolveStudentStatus(student) === 'needs_attention';

function Action({ label, onPress, styles, primary = false }: { label: string; onPress: () => void; styles: Styles; primary?: boolean }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={[styles.action, primary && styles.primary]}>
    <Text style={[styles.buttonText, primary && styles.white]}>{label}</Text>
  </TouchableOpacity>;
}

function Bars({ cards, styles }: { cards: SubjectProgressCard[]; styles: Styles }) {
  return cards.length ? cards.map(card => <View key={card.subject} style={styles.barRow}>
    <Text style={styles.barLabel} numberOfLines={2}>{card.subject}</Text>
    <View style={styles.track}><View style={[styles.fill, { width: safeWidth(card.avgMasteryPct ?? 0), backgroundColor: '#388946' }]} /></View>
    <Text style={styles.text}>{percent(card.avgMasteryPct)}</Text>
  </View>) : <Text style={styles.muted}>No subject mastery data is available.</Text>;
}

export function ClassProgressAnalytics({ roster, students, topics, rosterAvailable, masteryAvailable, initialAttention, onStudent, onHistory, onExport }: {
  roster: RosterStudent[]; students: HeatmapStudent[]; topics: HeatmapTopic[]; rosterAvailable: boolean; masteryAvailable: boolean;
  initialAttention?: boolean; onStudent: (student: RosterStudent) => void; onHistory: History; onExport: (students: RosterStudent[]) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const [period, setPeriod] = useState<string>();
  const [learningStatus, setLearningStatus] = useState<string | undefined>(initialAttention ? 'Needs attention' : undefined);
  const [explorerSubject, setExplorerSubject] = useState<string>();
  const [openedTopic, setOpenedTopic] = useState<string>();
  const [topicLimit, setTopicLimit] = useState(8);
  const [studentLimit, setStudentLimit] = useState(8);
  const cutoff = period ? Date.now() - Number(period) * 86400000 : 0;
  const active = (student: RosterStudent) => !!student.lastActive && Date.parse(student.lastActive) >= cutoff;
  const currentlyActive = roster.filter(active);
  const needsAttention = roster.filter(attention);
  const filteredRoster = roster.filter(student => (!period || active(student)) && (learningStatus !== 'Needs attention' || attention(student))
    && (learningStatus !== 'Without attention flag' || !attention(student)));
  const matchingIds = new Set(filteredRoster.map(student => student.id));
  const scope = rosterAvailable ? students.filter(student => matchingIds.has(student.id)) : [];
  const stats = scope.map(student => summarizeStudentMastery(student.topicStatus));
  const tracked = stats.reduce((total, row) => total + row.totalTouched, 0);
  const mastered = stats.reduce((total, row) => total + row.counts.mastered, 0);
  const subjects = Array.from(new Set(topics.flatMap(topic => topic.subject ? [topic.subject] : [])));
  const visibleTopics = topics.filter(topic => !explorerSubject || topic.subject === explorerSubject);
  const shownRoster = filteredRoster;
  const wide = width >= 1150;
  const columns = wide ? styles.columns : styles.stack;
  return <>
    <View style={[styles.panel, styles.controls, { zIndex: 90 }]}>
      <FilterDropdown colors={colors} gold={colors.primary} testKey="progress-period" label="Last activity" allLabel="All time" options={['7', '30', '90']}
        selected={period} onSelect={setPeriod} format={days => `Last ${days} days`} />
      <FilterDropdown colors={colors} gold={colors.primary} testKey="progress-status" label="Learning status" allLabel="All students" options={['Needs attention', 'Without attention flag']}
        selected={learningStatus} onSelect={value => { setLearningStatus(value); setStudentLimit(8); }} />
      <Action label="Export report" onPress={() => onExport(filteredRoster)} styles={styles} />
    </View>
    <View style={styles.metrics}>
      {([
        ['Total students', rosterAvailable ? roster.length : '—', 'users', colors.accentBlue],
        ['Average mastery', tracked ? percent(Math.round(mastered / tracked * 100)) : '—', 'bar-chart-2', '#2f873e'],
        ['Active in period', rosterAvailable ? currentlyActive.length : '—', 'activity', colors.primary],
        ['Need attention', rosterAvailable ? needsAttention.length : '—', 'alert-triangle', colors.accentRed],
      ] as const).map(([label, value, icon, tone]) => <View key={label} style={[styles.metric, { backgroundColor: tone + '10', borderColor: tone + '40' }]}>
        <Feather name={icon} size={21} color={tone} /><View><Text style={styles.metricValue}>{value}</Text><Text style={styles.text}>{label}</Text></View>
      </View>)}
    </View>
    <View style={columns}>
      <View style={wide ? styles.column : styles.stack}>
        <View style={styles.panel}>
          <Text style={styles.heading}>Subject Mastery Overview</Text>
          <Text style={styles.muted}>Current mastery for students in the selected activity range</Text>
          <Bars cards={masteryAvailable ? computeSubjectSummary(scope, topics) : []} styles={styles} />
        </View>
        <View style={styles.panel}>
          <Text style={styles.heading}>Needs Attention ({rosterAvailable ? needsAttention.length : '—'})</Text>
          {!rosterAvailable ? <Text style={styles.muted}>Student status is unavailable.</Text> : needsAttention.length === 0 ? <Text style={styles.muted}>No students meet the current attention criteria.</Text> :
            needsAttention.map(student => <View key={student.id} style={styles.row}>
              <View style={styles.column}><Text style={styles.label}>{student.name}</Text><Text style={styles.muted}>Last seen · {dateLabel(student.lastActive)}</Text></View>
              <Action label="View progress" onPress={() => onStudent(student)} styles={styles} />
            </View>)}
        </View>
      </View>
      <View style={[wide && styles.column, styles.panel]}>
        <View style={styles.controls}>
          <View style={styles.column}><Text style={styles.heading}>Topic Mastery Explorer</Text><Text style={styles.muted}>Open a topic to see students and attempt history.</Text></View>
          <FilterDropdown colors={colors} gold={colors.primary} testKey="explorer-subject" label="Subject" allLabel="All subjects" options={subjects}
            selected={explorerSubject} onSelect={value => { setExplorerSubject(value); setOpenedTopic(undefined); setTopicLimit(8); }} />
        </View>
        <View style={styles.controls}>{statusGroups.map(group => <View key={group.label} style={styles.legendItem}><View style={[styles.dot, { backgroundColor: group.color }]} /><Text style={styles.muted}>{group.label}</Text></View>)}</View>
        {!masteryAvailable || !visibleTopics.length ? <Text style={styles.muted}>No topic data is available.</Text> : visibleTopics.slice(0, topicLimit).map(topic => {
          const rosterForTopic = scope.filter(student => !!student.topicStatus[topic.topic]);
          const rows = statusGroups.map(group => ({ ...group, count: rosterForTopic.filter(student => group.states.includes(student.topicStatus[topic.topic].status)).length }));
          const open = openedTopic === topic.topic;
          return <View key={`${topic.subject}:${topic.topic}`} style={styles.divider}>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpenedTopic(open ? undefined : topic.topic)}>
              <View style={styles.row}><View style={styles.column}><Text style={styles.label}>{topic.topic}</Text><Text style={styles.muted}>{rosterForTopic.length} students with topic data</Text></View><Feather name={open ? 'chevron-up' : 'chevron-down'} size={17} color={colors.primary} /></View>
              {!!rosterForTopic.length && <>
                <View style={styles.track}>{rows.map(group => <View key={group.label} style={[styles.fill, { backgroundColor: group.color, width: safeWidth(group.count / rosterForTopic.length * 100) }]} />)}</View>
                <Text style={styles.muted}>{rows.map(group => `${group.label} ${Math.round(group.count / rosterForTopic.length * 100)}%`).join(' · ')}</Text>
              </>}
            </TouchableOpacity>
            {open && (rosterForTopic.length ? rosterForTopic.map(student => <View key={student.id} style={styles.row}>
              <Text style={[styles.text, styles.column]}>{student.name} · {masteryMeta(student.topicStatus[topic.topic].status).label}</Text>
              <Action label="Attempt history" onPress={() => onHistory(student, topic.topic)} styles={styles} />
            </View>) : <Text style={styles.muted}>No students match the selected filters for this topic.</Text>)}
          </View>;
        })}
        {visibleTopics.length > topicLimit && <Action label="Show more topics" onPress={() => setTopicLimit(value => value + 8)} styles={styles} />}
      </View>
    </View>
    <View style={styles.panel}>
      <Text style={styles.heading}>Student Progress</Text>
      {!rosterAvailable || !shownRoster.length ? <Text style={styles.muted}>{rosterAvailable ? 'No students match the selected filters.' : 'Student roster is unavailable.'}</Text> :
        shownRoster.slice(0, studentLimit).map(student => <View key={student.id} style={[styles.row, styles.divider]}>
          <View style={styles.column}><Text style={styles.label}>{student.name}</Text><Text style={styles.muted}>{student.curriculum || 'Curriculum unavailable'}</Text></View>
          <Text style={styles.text}>{student.totalTopics > 0 ? percent(student.progressPct) : 'Progress unavailable'}</Text>
          <Action label="View progress" onPress={() => onStudent(student)} styles={styles} />
        </View>)}
      {shownRoster.length > studentLimit && <Action label="Show more students" onPress={() => setStudentLimit(value => value + 8)} styles={styles} />}
    </View>
  </>;
}

export function StudentProgressDetail({ student, mastery, topics, email, onAssign, onMessage, onReport, onHistory }: {
  student: RosterStudent; mastery?: HeatmapStudent; topics: HeatmapTopic[]; email?: string;
  onAssign: () => void; onMessage?: () => void; onReport: () => void; onHistory: History;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();
  const wide = width >= 1100;
  const [expanded, setExpanded] = useState(false);
  const detail = useStudentProgressDetails(student.id, email);
  const entries = Object.entries(mastery?.topicStatus || {});
  const completion = summarizeStudentMastery(mastery?.topicStatus || {});
  const topicBlock = (label: string, rows: typeof entries) => <View style={[wide && label !== 'Topics' && styles.column, styles.panel]}>
    <Text style={styles.heading}>{label}</Text>
    {!rows.length ? <Text style={styles.muted}>No topics to show.</Text> : rows.slice(0, label === 'Topics' ? (expanded ? rows.length : 8) : 5).map(([topic, state]) =>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`View attempt history for ${topic}`} key={topic} style={[styles.row, styles.divider]} onPress={() => mastery && onHistory(mastery, topic)}>
        <Text style={[styles.text, styles.column]}>{topic}</Text><Text style={styles.muted}>{masteryMeta(state.status).label}{state.bestScore != null ? ` · ${percent(state.bestScore)}` : ''}</Text>
        <Feather name="chevron-right" size={15} color={colors.primary} />
      </TouchableOpacity>)}
    {label === 'Topics' && rows.length > 8 && <Action label={expanded ? 'Show fewer topics' : 'Show all topics'} onPress={() => setExpanded(value => !value)} styles={styles} />}
  </View>;
  // The server counts only the subjects this teacher teaches the student.
  const scoped = student.scopedSubjects || [];
  const summary = [
    ['Overall progress', student.totalTopics > 0 ? percent(student.progressPct) : '—'],
    ['XP', student.xpPoints?.toLocaleString() ?? '—'],
    ['Streak', student.currentStreak == null ? '—' : `${student.currentStreak} day${student.currentStreak === 1 ? '' : 's'}`],
    [scoped.length === 1 ? `${scoped[0]} topics completed` : scoped.length ? 'Topics completed in your subjects' : 'Topics completed', student.totalTopics > 0 ? `${student.completedTopics.length} / ${student.totalTopics}` : '—'],
  ];
  const learningTime = [['Learning Path', student.learningPathTime], ['Assignments', student.assignmentTime], ['Challenges', student.challengeTime]] as const;
  const total = learningTime.reduce((sum, [, value]) => sum + (Number.isFinite(value) ? value : 0), 0);
  const columns = wide ? styles.columns : styles.stack;
  const tests = detail.report?.tests.filter(test => test.score != null && Number.isFinite(test.score)).sort((a, b) => Date.parse(a.takenAt) - Date.parse(b.takenAt)).slice(-6) || [];
  const points = tests.map((test, index) => ({ x: tests.length === 1 ? 150 : 12 + index * (276 / (tests.length - 1)), y: 112 - (test.score ?? 0) * 0.95 }));
  return <>
    <View style={styles.panel}>
      <View style={styles.controls}>
        {student.photoUrl ? <Image accessibilityIgnoresInvertColors source={{ uri: student.photoUrl }} style={styles.avatar} /> :
          <View style={[styles.avatar, styles.initials]}><Text style={styles.heading}>{student.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('')}</Text></View>}
        <View style={styles.column}><Text style={[styles.heading, { fontSize: 25 }]}>{student.name}</Text>
          <Text style={styles.text}>{/^[0-9]+$/.test(student.grade) ? `Grade ${student.grade}` : student.grade}{student.section ? ` · Section ${student.section}` : ''} · {student.curriculum || 'Curriculum unavailable'}</Text>
          <Text style={styles.muted}>Last seen · {dateLabel(student.lastActive)}</Text>
          {attention(student) && <Text style={{ color: colors.accentRed }}>Needs Attention</Text>}
        </View>
        <View style={styles.controls}>
          <Action label="Assign Practice" onPress={onAssign} primary styles={styles} />
          {onMessage && <Action label="Message Student" onPress={onMessage} styles={styles} />}
          <Action label="View Report" onPress={onReport} styles={styles} />
        </View>
      </View>
      <View style={styles.metrics}>{summary.map(([label, value]) => <View key={label} style={styles.metric}>
        <View><Text style={styles.metricValue}>{value}</Text><Text style={styles.muted}>{label}</Text></View>
      </View>)}</View>
    </View>
    <View style={columns}>
      <View style={[wide && styles.column, styles.panel]}><Text style={styles.heading}>Subject-wise Mastery</Text><Bars cards={mastery ? computeSubjectSummary([mastery], topics) : []} styles={styles} /></View>
      <View style={[wide && styles.column, styles.panel]}><Text style={styles.heading}>Topic Completion</Text>
        {!completion.totalTouched ? <Text style={styles.muted}>Topic completion is unavailable.</Text> : statusGroups.map(group => {
          const count = group.states.reduce((sum, status) => sum + completion.counts[status], 0);
          return <View key={group.label} style={styles.barRow}><Text style={styles.barLabel}>{group.label}</Text>
            <View style={styles.track}><View style={[styles.fill, { width: safeWidth(count / completion.totalTouched * 100), backgroundColor: group.color }]} /></View>
            <Text style={styles.text}>{count} / {completion.totalTouched}</Text>
          </View>;
        })}
      </View>
      <View style={[wide && styles.column, styles.panel]}><Text style={styles.heading}>Learning Time</Text>
        {learningTime.map(([label, value]) => <View key={label} style={styles.barRow}>
          <Text style={styles.barLabel}>{label}</Text><View style={styles.track}><View style={[styles.fill, { width: safeWidth(total && Number.isFinite(value) ? value / total * 100 : 0), backgroundColor: colors.accentBlue }]} /></View>
          <Text style={styles.text}>{minutes(value)}</Text></View>)}
        <Text style={styles.muted}>{learningTime.every(([, value]) => Number.isFinite(value)) ? `Total learning time · ${minutes(total)}` : 'Some learning time is unavailable.'}</Text>
      </View>
    </View>
    <View style={columns}>
      <View style={[wide && styles.column, styles.panel]}>
        <Text style={styles.heading}>Quiz Performance Trend</Text>
        {tests.length ? <>
          <Svg width="100%" height={128} viewBox="0 0 300 124" accessibilityLabel="Quiz scores over recent attempts">
            {[17, 64, 112].map(y => <Line key={y} x1={0} y1={y} x2={300} y2={y} stroke={colors.borderColor} />)}
            <Polyline points={points.map(point => `${point.x},${point.y}`).join(' ')} stroke={colors.primary} strokeWidth={3} fill="none" />
            {points.map((point, index) => <Circle key={tests[index].attemptId} cx={point.x} cy={point.y} r={4} fill={colors.primary} />)}
          </Svg>
          {tests.map(test => <View key={test.attemptId} style={styles.row}>
            <Text style={[styles.text, styles.column]}>{test.topic} · {dateLabel(test.takenAt)}</Text><Text style={styles.label}>{percent(test.score)}</Text>
          </View>)}
        </> : <Text style={styles.muted}>{detail.pending ? 'Loading quiz history…' : detail.report ? 'No scored quizzes yet.' : 'Quiz history is unavailable.'}</Text>}
      </View>
      {topicBlock('Strong Topics', entries.filter(([, state]) => state.status === 'mastered').sort((a, b) => (b[1].bestScore ?? -1) - (a[1].bestScore ?? -1)))}
      {topicBlock('Areas Needing Improvement', entries.filter(([, state]) => state.status === 'stuck' || state.status === 'dropped'))}
    </View>
    <View style={columns}>
      <View style={[wide && styles.column, styles.panel]}><Text style={styles.heading}>Recent Activity</Text>
        {detail.activity?.length ? detail.activity.map((event, index) => <View key={`${event.timestamp}:${index}`} style={styles.divider}><Text style={styles.text}>{event.text}</Text><Text style={styles.muted}>{dateLabel(event.timestamp)}</Text></View>)
          : <Text style={styles.muted}>{detail.pending ? 'Loading activity…' : detail.activity ? 'No recent activity recorded.' : 'Recent activity is unavailable.'}</Text>}
      </View>
      <View style={[wide && styles.column, styles.panel]}><Text style={styles.heading}>Incomplete Assignments</Text>
        {detail.assignments?.length ? detail.assignments.map(assignment => <View key={assignment.id} style={[styles.divider, styles.row]}>
          <View style={styles.column}><Text style={styles.label}>{assignment.title}</Text><Text style={styles.muted}>{assignment.dueDate ? `Due ${assignment.dueDate}` : 'No due date'}</Text></View>
          <Text style={styles.muted}>{assignment.closed ? 'Overdue' : 'Pending'}</Text>
        </View>) : <Text style={styles.muted}>{detail.pending ? 'Loading assignments…' : detail.assignments ? 'No incomplete assignments.' : 'Assignments are unavailable.'}</Text>}
      </View>
    </View>
    {topicBlock('Topics', entries)}
  </>;
}

function makeStyles(colors: AppColors) {
  return StyleSheet.create({
    panel: { backgroundColor: colors.cardDark, borderColor: colors.borderColor, borderWidth: 1, borderRadius: 15, padding: 16, gap: 10 },
    columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    stack: { gap: 12 },
    // minWidth: rows wrap their button below instead of squeezing a name to one letter per line.
    column: { flexGrow: 1, flexBasis: 0, minWidth: 140, gap: 10 },
    controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 5 },
    barRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
    track: { backgroundColor: colors.borderColor, height: 8, borderRadius: 8, flexDirection: 'row', overflow: 'hidden', flexGrow: 1, flexBasis: 0, minWidth: 50, marginVertical: 4 },
    fill: { height: 8 },
    metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    metric: { flexDirection: 'row', alignItems: 'center', gap: 12, flexGrow: 1, flexBasis: 175, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.bgDark },
    metricValue: { fontSize: 24, fontWeight: '800', color: colors.textHeading },
    heading: { fontSize: 18, fontWeight: '800', color: colors.textHeading },
    barLabel: { flexBasis: '35%', fontSize: 13, fontWeight: '700', color: colors.textMain },
    label: { fontSize: 14, fontWeight: '700', color: colors.textMain },
    text: { fontSize: 14, color: colors.textMain },
    muted: { fontSize: 13, lineHeight: 18, color: colors.textMuted },
    action: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', borderColor: colors.borderColor, borderWidth: 1, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
    primary: { backgroundColor: '#b84402', borderColor: '#b84402' },
    buttonText: { fontSize: 13, fontWeight: '700', color: colors.textMain },
    white: { color: '#fff' },
    divider: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.borderColor },
    avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.bgDark },
    initials: { justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.borderColor },
    legendItem: { flexDirection: 'row', gap: 5, alignItems: 'center' },
    dot: { width: 8, height: 8, borderRadius: 4 },
  });
}
