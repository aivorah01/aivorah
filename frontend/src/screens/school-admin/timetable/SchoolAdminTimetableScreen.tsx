/**
 * School Admin -> Timetable Management. Tabs: Overview, Teacher Timetables,
 * Class Timetables, Period Settings. Opening a teacher or class shows its
 * workspace (view / update / history); uploads run the step-by-step wizard.
 * Backend: aivorah-timetable-resources-service /timetable/manage.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import type { ManageOptions, Overview, Target, TimetableKind } from '../../../features/timetable/types';
import { fetchOptions, fetchOverview } from '../../../features/timetable/api';
import OverviewPanel, { type OverviewAction } from '../../../features/timetable/components/OverviewPanel';
import TeacherListPanel from '../../../features/timetable/components/TeacherListPanel';
import ClassListPanel from '../../../features/timetable/components/ClassListPanel';
import PeriodSettingsPanel from '../../../features/timetable/components/PeriodSettingsPanel';
import TargetWorkspace, { type WorkspaceMode } from '../../../features/timetable/components/TargetWorkspace';
import UploadWizard from '../../../features/timetable/components/UploadWizard';
import TeachingAssignmentsPanel from '../../../features/timetable/components/TeachingAssignmentsPanel';
import { TT_SCOPE, TTBanner, TTError, TTLoading, TTTabs, useTTFocusStyles, useTTLayout } from '../../../features/timetable/ui/TimetableUi';

export type HubTab = 'overview' | 'teachers' | 'classes' | 'assignments' | 'periods';
type View_ =
  | { name: 'hub'; tab: HubTab }
  | { name: 'target'; target: Target; mode: WorkspaceMode }
  | { name: 'upload'; kind?: TimetableKind; target?: Target | null };

export default function SchoolAdminTimetableScreen({ navigation, route }: any) {
  useTTFocusStyles();
  const { colors } = useTheme();
  const { isMobile, isTV } = useTTLayout();
  const pGrade: string | undefined = route?.params?.grade;
  const pSection: string = route?.params?.section || '';
  const pTeacherId: string | undefined = route?.params?.teacherId;
  const [view, setView] = useState<View_>(() => (pTeacherId ? { name: 'target', target: { kind: 'teacher', teacherId: pTeacherId }, mode: 'view' }
    : pGrade ? { name: 'target', target: { kind: 'class', grade: pGrade, section: pSection }, mode: 'view' } : { name: 'hub', tab: route?.params?.tab || 'overview' }));
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState('');
  const [options, setOptions] = useState<ManageOptions | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState('');

  const loadOverview = useCallback(async () => {
    setOverviewError('');
    try { setOverview(await fetchOverview()); } catch (e: any) { setOverviewError(e.message); }
  }, []);
  const loadOptions = useCallback(async () => {
    try { setOptions(await fetchOptions()); } catch { /* pickers show their own empty state; the overview shows the error */ }
  }, []);
  useFocusEffect(useCallback(() => { loadOverview(); loadOptions(); }, [loadOverview, loadOptions]));
  // Opened again for another class (e.g. from Class Detail).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow route params
    if (pTeacherId) setView({ name: 'target', target: { kind: 'teacher', teacherId: pTeacherId }, mode: 'view' });
    else if (pGrade) setView({ name: 'target', target: { kind: 'class', grade: pGrade, section: pSection }, mode: 'view' });
  }, [pGrade, pSection, pTeacherId]);

  const changed = () => { setRefreshKey((k) => k + 1); loadOverview(); loadOptions(); };
  const goTab = (tab: HubTab) => setView({ name: 'hub', tab });
  const open = (target: Target, mode: WorkspaceMode = 'view') => setView({ name: 'target', target, mode });

  const onOverview = (a: OverviewAction) => {
    if (a.type === 'tab') goTab(a.tab);
    else if (a.type === 'upload' || a.type === 'templates') setView({ name: 'upload', kind: a.type === 'upload' ? a.kind : undefined });
    else if (a.type === 'update') { setNotice('Choose the class or teacher to update, then use Update timetable.'); goTab('classes'); }
    else if (a.type === 'open') {
      open(a.kind === 'class' ? { kind: 'class', grade: a.grade || '', section: a.section || '' } : { kind: 'teacher', teacherId: a.teacherId || '' });
    }
  };

  const tabs = [
    { key: 'overview' as const, label: 'Overview', icon: 'home' as const },
    { key: 'teachers' as const, label: isMobile ? 'Teachers' : 'Teacher Timetables', icon: 'users' as const },
    { key: 'classes' as const, label: isMobile ? 'Classes' : 'Class Timetables', icon: 'layers' as const },
    { key: 'assignments' as const, label: isMobile ? 'Assignments' : 'Teaching Assignments', icon: 'users' as const },
    { key: 'periods' as const, label: isMobile ? 'Periods' : 'Period Settings', icon: 'clock' as const },
  ];

  let body: React.ReactNode;
  if (view.name === 'target') {
    body = (
      <TargetWorkspace key={JSON.stringify(view.target)} target={view.target} options={options} initialMode={view.mode}
        onBack={() => goTab(view.target.kind === 'teacher' ? 'teachers' : 'classes')}
        onUpload={(t) => setView({ name: 'upload', target: t, kind: t.kind })}
        onOpenPeriods={() => goTab('periods')} onChanged={changed} />
    );
  } else if (view.name === 'upload') {
    body = (
      <UploadWizard kind={view.kind} initialTarget={view.target} options={options}
        onClose={() => (view.target ? open(view.target) : goTab(view.kind === 'teacher' ? 'teachers' : view.kind === 'class' ? 'classes' : 'overview'))}
        onOpenPeriods={() => goTab('periods')}
        onDone={(message) => { setNotice(message); changed(); if (view.target) open(view.target); else goTab(view.kind === 'teacher' ? 'teachers' : 'classes'); }} />
    );
  } else {
    body = (
      <View style={{ gap: 16 }}>
        <TTTabs tabs={tabs} value={view.tab} onChange={goTab} />
        {!!notice && <TTBanner tone="success" title="Done" onDismiss={() => setNotice('')} testID="tt-notice">{notice}</TTBanner>}
        {view.tab === 'overview' && (overviewError ? <TTError message={overviewError} onRetry={loadOverview} /> : !overview ? <TTLoading label="Loading the timetable overview…" /> : <OverviewPanel data={overview} onAction={onOverview} />)}
        {view.tab === 'teachers' && (
          <TeacherListPanel refreshKey={refreshKey} onOpen={(t, mode) => open({ kind: 'teacher', teacherId: t.id }, mode)} onUpload={(t) => setView({ name: 'upload', kind: 'teacher', target: t ? { kind: 'teacher', teacherId: t.id } : null })} />
        )}
        {view.tab === 'classes' && (
          <ClassListPanel refreshKey={refreshKey} onOpen={(c, mode) => open({ kind: 'class', grade: c.grade, section: c.section }, mode)} onUpload={(c) => setView({ name: 'upload', kind: 'class', target: c ? { kind: 'class', grade: c.grade, section: c.section } : null })} />
        )}
        {view.tab === 'assignments' && <TeachingAssignmentsPanel refreshKey={refreshKey} onOpenClass={(grade, section) => open({ kind: 'class', grade, section })} />}
        {view.tab === 'periods' && <PeriodSettingsPanel onSaved={changed} />}
      </View>
    );
  }

  const subtitle = view.name === 'upload'
    ? 'Upload, check and publish a timetable. Nothing goes live until you publish.'
    : 'Create, upload, update and manage timetables for teachers and classes separately.';
  return (
    <ScreenLayout>
      <View style={{ flex: 1, backgroundColor: colors.bgDark }} {...TT_SCOPE}>
        <Header title={view.name === 'upload' ? 'Upload Timetable' : 'Timetable Management'} subtitle={subtitle} onMenuPress={() => navigation?.openDrawer?.()} />
        <ScrollView
          contentContainerStyle={{ padding: isMobile ? 12 : isTV ? 32 : 24, paddingBottom: 60, gap: 16, width: '100%', maxWidth: isTV ? 2400 : 1600, alignSelf: 'center' }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); changed(); await loadOverview(); setRefreshing(false); }} tintColor={colors.primary} />}
          keyboardShouldPersistTaps="handled"
        >
          {body}
          {view.name !== 'hub' && !!notice && <TTBanner tone="success" title="Done" onDismiss={() => setNotice('')}>{notice}</TTBanner>}
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}
