import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../context/AuthContext';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, type AppColors } from '../../../theme';
import PortfolioFeed, { ClassPortfolioFeed } from '../../class-portfolio/components/PortfolioFeed';
import { usePortfolioPosts } from '../../class-portfolio/hooks/usePortfolioPosts';
import { fetchClassWorkspace, type ClassWorkspace, type PortfolioPost } from '../../class-portfolio/api/classPortfolioApi';
import WeekAtAGlanceCard from '../../week-at-a-glance/components/WeekAtAGlanceCard';
import StudentReportScreen from '../../../screens/teacher/student-report/StudentReportScreen';
import TeacherStudentProgressScreen from '../../../screens/teacher/student-progress/TeacherStudentProgressScreen';
import { useStudentProgress } from '../../../screens/teacher/student-progress/hooks/useStudentProgress';
import { useStudentRoster } from '../../../screens/teacher/student-progress/hooks/useStudentRoster';
import { computeSubjectSummary } from '../../../screens/teacher/student-progress/utils/subjectSummary';
import { resolveStudentStatus } from '../../../utils/studentStatus';
import ClassResources from './ClassResources';

const tabs = [
  ['overview', 'Overview', 'home'],
  ['feed', 'Class Feed', 'message-square'],
  ['reports', 'Student Reports', 'file-text'],
  ['progress', 'Student Progress', 'bar-chart-2'],
] as const;
type ClassTab = typeof tabs[number][0];
type ClassScope = { grade: string; section: string };
type Icon = React.ComponentProps<typeof Feather>['name'];
type Styles = ReturnType<typeof makeStyles>;

export default function ClassDetailScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const params = route?.params || {};
  const { grade, section, label, code, classTeacherEmail, postId } = params;
  const title = label || [grade, section].filter(Boolean).join(' ') || 'Class';
  const teacher = user?.role === 'teacher';
  return (
    <ScreenLayout>
      <View style={styles.screen}>
        <Header title={title} subtitle={teacher ? 'Class activity, reports and learning progress' : code || ''}
          onMenuPress={() => navigation?.openDrawer?.()} />
        {teacher && grade ? (
          <TeacherClassWorkspace key={JSON.stringify([grade, section, params.tab, postId, params.studentId, params.skillNonce, user?.email])}
            params={params} scope={{ grade, section: section || '' }} email={user?.email || ''}
            navigation={navigation} colors={colors} styles={styles} />
        ) : <PortfolioFeed grade={grade} section={section} classTeacherEmail={classTeacherEmail} initialOpenPostId={postId} />}
      </View>
    </ScreenLayout>
  );
}

function TeacherClassWorkspace({ scope, params, email, navigation, colors, styles }: {
  scope: ClassScope; params: any; email: string; navigation: any; colors: AppColors; styles: Styles;
}) {
  const { grade, section } = scope;
  const classScope = useMemo(() => ({ grade, section }), [grade, section]);
  const startTab = tabs.find(([key]) => key === params.tab)?.[0];
  const [tab, setTab] = useState<ClassTab>(params.postId ? 'feed' : startTab || 'overview');
  const [postId, setPostId] = useState<string | undefined>(params.postId);
  const [studentId, setStudentId] = useState<string | undefined>(params.studentId);
  const [filterAttention, setFilterAttention] = useState(false);
  const [data, setData] = useState<ClassWorkspace>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [resources, setResources] = useState(false);
  const model = usePortfolioPosts(grade, section, email);
  useEffect(() => navigation?.addListener?.('focus', () => setRevision(n => n + 1)), [navigation]);
  useEffect(() => {
    if (!email) return;
    let active = true;
    fetchClassWorkspace(grade, section)
      .then(value => { if (active) { setData(value); setError(''); } })
      .catch(err => { if (active) setError(err.message || 'Could not load class activity.'); });
    return () => { active = false; };
  }, [email, grade, section, revision]);

  const navigate = (screen: string, extras = {}) => navigation?.navigate?.(screen, { grade, section, ...extras });
  const embeddedNavigation = {
    ...navigation,
    setParams: (next: { studentId?: string }) => setStudentId(next.studentId),
    navigate: (screen: string, next: any) => {
      if (screen === 'TeacherProgress') { setStudentId(next?.studentId); setTab('progress'); }
      else if (screen === 'TeacherStudentReport') { setStudentId(next?.studentId); setTab('reports'); }
      else navigation.navigate(screen, next);
    },
  };
  function pickTab(next: ClassTab) {
    setTab(next); setResources(false); setStudentId(undefined); setFilterAttention(false);
  }

  return <>
    <View style={styles.tabs} accessibilityRole="tablist">
      {tabs.map(([key, title, icon]) => (
        <TouchableOpacity key={key} testID={key === 'reports' ? 'class-student-reports' : `class-tab-${key}`}
          style={[styles.tab, tab === key && styles.tabActive]} accessibilityRole="tab" accessibilityLabel={title}
          accessibilityState={{ selected: tab === key }} onPress={() => pickTab(key)}>
          <Feather name={icon} size={16} color={tab === key ? '#fff' : colors.textMuted} />
          <Text style={[styles.label, tab === key && styles.activeText]}>{title}</Text>
        </TouchableOpacity>
      ))}
    </View>
    {tab === 'overview' && (resources ? (
      <>
        <View style={styles.resourceHeader}>
          <Action title="Back to overview" icon="arrow-left" onPress={() => setResources(false)} styles={styles} colors={colors} />
          <Text style={styles.heading}>Class resources</Text>
        </View>
        <ClassResources {...classScope} curricula={data?.students.flatMap(student => student.curriculum ? [student.curriculum] : []) || []}
          onManage={() => navigate('Resources')} />
      </>
    ) : (
      <ClassOverview scope={classScope} email={email} data={data} error={error} model={model} styles={styles} colors={colors}
        navigation={navigation} onRetry={() => setRevision(n => n + 1)} onFeed={id => { setPostId(id); setTab('feed'); }}
        onReports={() => pickTab('reports')} onProgress={attention => { pickTab('progress'); setFilterAttention(attention); }}
        onResources={() => setResources(true)} />
    ))}
    {tab === 'feed' && <ClassPortfolioFeed {...classScope} classTeacherEmail={params.classTeacherEmail} model={model}
      workspace={data} initialOpenPostId={postId} classFeed />}
    {tab === 'reports' && <StudentReportScreen navigation={embeddedNavigation} route={{ params: { ...classScope, studentId } }} embedded />}
    {tab === 'progress' && <TeacherStudentProgressScreen navigation={embeddedNavigation}
      route={{ params: { ...classScope, studentId, attention: filterAttention, skillId: params.studentId === studentId ? params.skillId : undefined, skillNonce: params.skillNonce } }}
      embedded onBackToClass={() => pickTab('progress')} />}
  </>;
}

function Action({ title, icon, onPress, styles, colors }: { title: string; icon: Icon; onPress: () => void; styles: Styles; colors: AppColors }) {
  return <TouchableOpacity style={styles.action} accessibilityRole="button" onPress={onPress}>
    <Feather name={icon} size={16} color={colors.primary} /><Text style={styles.label}>{title}</Text>
  </TouchableOpacity>;
}

function ClassOverview({ scope, email, data, error, model, styles, colors, navigation, onRetry, onFeed, onReports, onProgress, onResources }: {
  scope: ClassScope; email: string; data?: ClassWorkspace; error: string; model: ReturnType<typeof usePortfolioPosts>; styles: Styles; colors: AppColors;
  navigation: any; onRetry: () => void; onFeed: (id?: string) => void; onReports: () => void; onProgress: (attention: boolean) => void; onResources: () => void;
}) {
  const progress = useStudentProgress(email, undefined, scope);
  const roster = useStudentRoster(email);
  const rosterIds = new Set(data?.students.map(student => student.id));
  const statuses = roster.students.filter(student => rosterIds.has(student.id));
  const attention = data && !roster.loading && statuses.length === data.students.length
    ? statuses.filter(student => resolveStudentStatus(student) === 'needs_attention').length : undefined;
  const subjects = computeSubjectSummary(progress.summaryStudents, progress.summaryTopics);
  const recent = model.posts.filter(post => post.status === 'published').slice(0, 3);
  const go = (screen: string, extra = {}) => navigation.navigate(screen, { ...scope, ...extra });
  const action = (title: string, icon: Icon, onPress: () => void) => <Action key={title} {...{ title, icon, onPress, colors, styles }} />;
  const tiles = [
    { label: 'Students', value: data?.students.length, tone: colors.primary, icon: 'users', press: () => onProgress(false) },
    { label: 'Assignments', value: data?.assignmentCount, tone: colors.accentBlue, icon: 'clipboard', press: () => go('TeacherAssignments') },
    { label: 'Needs Attention', value: attention, tone: colors.accentRed, icon: 'alert-triangle', press: () => onProgress(true) },
  ] as const;
  return <ScrollView style={styles.screen} contentContainerStyle={styles.page}>
    {error ? <View style={styles.row}><Text accessibilityRole="alert" style={styles.muted}>{error}</Text>{action('Retry', 'refresh-cw', onRetry)}</View>
      : !data && <Text style={styles.muted}>Loading class overview…</Text>}
    {data?.role && !data.role.homeClass && (
      <View style={styles.row} testID="class-subject-role">
        <Feather name="book-open" size={16} color={colors.accentBlue} />
        <Text style={[styles.label, { flex: 1 }]}>Subject teacher · {data.role.subjects.join(', ') || 'no subjects'}. Marks, reports and progress here are for your subjects; attendance and the full report stay with the Home Class teacher.</Text>
      </View>
    )}
    <View style={styles.row}>
      {tiles.map(tile => <TouchableOpacity key={tile.label} style={[styles.tile, { backgroundColor: tile.tone + '16' }]}
        accessibilityRole="button" onPress={tile.press}>
        <View style={[styles.metricIcon, { backgroundColor: tile.tone + '24' }]}><Feather name={tile.icon} size={23} color={tile.tone} /></View>
        <View style={{ flex: 1 }}><Text style={styles.heading}>{tile.label}</Text><Text style={styles.metric}>{tile.value ?? '—'}</Text></View>
      </TouchableOpacity>)}
    </View>
    <View style={styles.row}>
      <View style={[styles.panel, styles.flexPanel]}>
        <View style={styles.panelHead}><Text style={styles.heading}>Recent Class Activity</Text>{action('View feed', 'message-square', () => onFeed())}</View>
        {!!model.error && <Text style={styles.muted}>{model.error}</Text>}
        {!model.error && !recent.length && <Text style={styles.muted}>{model.loading ? 'Loading posts…' : 'No published posts yet.'}</Text>}
        {recent.map(post => <RecentPost key={post.id} post={post} onPress={() => onFeed(post.id)} {...{ colors, styles }} />)}
      </View>
      <View style={styles.panel}>
        <View style={styles.panelHead}><Text style={styles.heading}>Upcoming Class Actions</Text>
          {action('View schedule', 'calendar', () => go('TeacherSchedule', { tab: 'week', classKey: `${scope.grade}|${scope.section}`, openedAt: Date.now() }))}</View>
        {data && !data.upcoming.length && <Text style={styles.muted}>No upcoming class actions.</Text>}
        {data?.upcoming.slice(0, 4).map(item => <TouchableOpacity key={item.id} style={styles.line} accessibilityRole="button"
          onPress={() => item.type === 'assignment'
            ? go('TeacherAssignments', { assignmentId: item.id })
            : go('TeacherSchedule', { tab: 'calendar', highlightId: item.id, date: item.date })}>
          <Text style={styles.dateBadge}>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}</Text>
          <View style={{ flex: 1 }}><Text style={styles.label}>{item.title}</Text>{!!item.time && <Text style={styles.muted}>{item.time}</Text>}</View>
        </TouchableOpacity>)}
      </View>
      <View style={[styles.panel, styles.quickPanel]}>
        <Text style={styles.heading}>Quick Actions</Text>
        <View style={styles.row}>
          {action('Create Assignment', 'edit-3', () => go('TeacherAssignments', { openNew: Date.now() }))}
          {data?.role?.homeClass !== false && action('Record Attendance', 'check-square', () => go('TeacherAttendance'))}
          {action('View Reports', 'file-text', onReports)}
          {action('Class Resources', 'folder', onResources)}
        </View>
      </View>
    </View>
    <View style={styles.row}>
      <View style={styles.panel}>
        <View style={styles.panelHead}><Text style={styles.heading}>Class Insights</Text>{action('View progress', 'bar-chart-2', () => onProgress(false))}</View>
        {!!data && <Text style={styles.muted}>{data.completedAssignments} of {data.assignmentCount} assignments completed</Text>}
        {subjects.length ? subjects.map(subject => <View key={subject.subject} style={styles.line}>
          <Text style={[styles.label, { flex: 1 }]}>{subject.subject}</Text>
          <View style={styles.track}><View style={{ height: '100%', width: `${subject.avgMasteryPct ?? 0}%`, backgroundColor: colors.accentGreen }} /></View>
          <Text style={styles.label}>{subject.avgMasteryPct == null ? '—' : `${subject.avgMasteryPct}%`}</Text>
        </View>) : <Text style={styles.muted}>{progress.loading ? 'Loading mastery…' : progress.error ? 'Mastery could not be loaded.' : 'No mastery data for this class yet.'}</Text>}
      </View>
      <View style={styles.week}><WeekAtAGlanceCard role="teacher" navigation={navigation} classKey={`${scope.grade}|${scope.section}`} /></View>
    </View>
  </ScrollView>;
}

function RecentPost({ post, onPress, styles, colors }: { post: PortfolioPost; onPress: () => void; styles: Styles; colors: AppColors }) {
  return <TouchableOpacity style={styles.line} accessibilityRole="button" onPress={onPress}>
    <Feather name={post.kind === 'announcement' ? 'volume-2' : 'file-text'} size={17} color={colors.accentBlue} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.label} numberOfLines={1}>{post.title || post.caption || 'Class post'}</Text>
      <Text style={styles.muted}>{new Date(post.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}{post.createdByName ? ` · ${post.createdByName}` : ''}</Text>
    </View>
    <Feather name="chevron-right" size={16} color={colors.textMuted} />
  </TouchableOpacity>;
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bgDark },
    tabs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', padding: 10, gap: 6, borderBottomWidth: 1, borderColor: c.borderColor },
    tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, minHeight: 42, borderRadius: 10 },
    tabActive: { backgroundColor: '#B84312' },
    activeText: { color: '#fff' },
    page: { width: '100%', maxWidth: 1670, alignSelf: 'center', padding: 14, paddingBottom: 32, gap: 14 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    tile: { flexGrow: 1, flexBasis: 210, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: c.borderColor, padding: 16 },
    metricIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
    metric: { fontFamily: fonts.serif, fontSize: 32, fontWeight: '800', color: c.textHeading },
    panel: { flexGrow: 1, flexBasis: 310, minWidth: 0, padding: 14, gap: 8, borderWidth: 1, borderColor: c.borderColor, borderRadius: 15, backgroundColor: c.cardDark },
    flexPanel: { flexBasis: 360 },
    quickPanel: { flexBasis: 220 },
    week: { flexGrow: 1, flexBasis: 430, minWidth: 0 },
    panelHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    heading: { fontFamily: fonts.serif, fontWeight: '800', fontSize: 19, color: c.textHeading },
    label: { fontSize: 14, fontWeight: '700', color: c.textMain },
    muted: { fontSize: 13, lineHeight: 19, color: c.textMuted },
    line: { flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderColor: c.borderColor, paddingVertical: 9, minHeight: 42 },
    action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 10, borderWidth: 1, borderColor: c.borderColor, borderRadius: 9 },
    dateBadge: { color: c.primary, backgroundColor: c.tintPeach, fontWeight: '700', padding: 8, borderRadius: 8, fontSize: 13 },
    track: { width: '35%', height: 7, borderRadius: 5, backgroundColor: c.borderColor, overflow: 'hidden' },
    resourceHeader: { padding: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  });
}
