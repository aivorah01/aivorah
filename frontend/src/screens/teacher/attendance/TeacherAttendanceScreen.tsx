import { dateTimeLabel } from '../../../utils/dateLabels';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { usePreventRemove } from '@react-navigation/native';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useTheme } from '../../../context/ThemeContext';
import type { AttendanceClass, AttendanceStatus } from '../../../services/attendanceClient';
import { useAttendanceClasses } from './hooks/useAttendanceClasses';
import { useClassAttendance } from './hooks/useClassAttendance';
import { makeStyles } from './styles';
import { attendanceStats, attendanceStatuses, classKey, dateLabel, isValidISODate, monthRange, shiftDay, statusLabels, todayISO } from './utils/attendanceUtils';
import { Action, AttendanceCalendar, AttendanceModal } from './components/AttendanceControls';
import ClassChips from './components/ClassChips';
import StatsRow from './components/StatsRow';
import StudentRow from './components/StudentRow';
import AttendanceHistory from './components/AttendanceHistory';
import AttendanceInsights from './components/AttendanceInsights';

const tabs = [
  ['mark', 'Mark Attendance', 'Mark', 'check-square'],
  ['history', 'Attendance History', 'History', 'calendar'],
  ['analytics', 'Analytics', 'Analytics', 'bar-chart-2'],
  ['reports', 'Reports & Export', 'Reports', 'file-text'],
] as const;
type Tab = typeof tabs[number][0];
type Filter = 'all' | 'unmarked' | AttendanceStatus;
type Confirmation = { title: string; message: string; label: string; run: () => void };
const PAGE_SIZE = 10;

export default function TeacherAttendanceScreen({ navigation, route }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const ui = { styles, colors };
  const { width } = useWindowDimensions();
  const [workspaceWidth, setWorkspaceWidth] = useState<number>();
  const availableWidth = workspaceWidth ?? width;
  const phone = availableWidth < 600;
  const wide = availableWidth >= 790;
  const today = todayISO();
  const linked = route?.params?.grade && route?.params?.section ? classKey(route.params) : null;
  const linkedDate = typeof route?.params?.date === 'string' && isValidISODate(route.params.date) ? route.params.date : null;
  const { classes, loading: loadingClasses, error: classesError, retry: retryClasses } = useAttendanceClasses();
  const [picked, setPicked] = useState<string | null>(linked);
  const selected = (picked ? classes.find((item) => classKey(item) === picked) : classes[0]) ?? null;
  const unavailable = !!picked && !selected && !loadingClasses && !classesError;
  const [date, setDate] = useState(linkedDate ?? today);
  const [tab, setTab] = useState<Tab>('mark');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [pageState, setPage] = useState({ scope: '', page: 0 });
  const [checked, setChecked] = useState<string[]>([]);
  const [modal, setModal] = useState<'class' | 'date' | 'bulk' | null>(null);
  const [month, setMonth] = useState(() => monthRange(date).from);
  const [dateText, setDateText] = useState(date);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const attendance = useClassAttendance(selected, date);
  const { day, students, dirty, locked, loading, loadError, saving, message } = attendance;
  const [lastRoute, setLastRoute] = useState(JSON.stringify([linked, linkedDate]));
  const routeKey = JSON.stringify([linked, linkedDate]);
  const formDisabled = saving || !!locked;

  function discardOrRun(run: () => void) {
    if (saving) return;
    if (dirty) setConfirmation({
      title: 'Discard unsaved changes?', message: 'Your unsaved marks and notes will be lost.', label: 'Discard changes',
      run: () => { attendance.reset(); run(); },
    });
    else run();
  }

  function applyClass(item: AttendanceClass) {
    if (classKey(item) === classKey(selected ?? item) && selected) { setModal(null); return; }
    discardOrRun(() => { setPicked(classKey(item)); setChecked([]); setFilter('all'); setSearch(''); });
    setModal(null);
  }

  function applyDate(next: string) {
    if (!isValidISODate(next)) return;
    if (next !== date) discardOrRun(() => { setDate(next); setChecked([]); setFilter('all'); });
    setModal(null);
  }

  function openHistoryDay(next: string) {
    if (next === date) { setTab('mark'); return; }
    discardOrRun(() => { setDate(next); setChecked([]); setFilter('all'); setTab('mark'); });
  }

  useEffect(() => {
    if (routeKey === lastRoute || saving) return;
    // A reused drawer route can receive a link from My Classes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLastRoute(routeKey);
    const openLink = () => {
      setPicked(linked);
      if (linkedDate) setDate(linkedDate);
      setChecked([]);
      setFilter('all');
      setTab('mark');
    };
    if (dirty) {
      setConfirmation({
        title: 'Discard unsaved changes?', message: 'Your unsaved marks and notes will be lost.', label: 'Discard changes',
        run: () => { attendance.reset(); openLink(); },
      });
    } else openLink();
    // Route parameters drive this transition; resetting the form is part of confirming it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, lastRoute, saving]);

  usePreventRemove(dirty || saving, ({ data }) => {
    discardOrRun(() => navigation.dispatch(data.action));
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || (!dirty && !saving)) return;
    const onReload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', onReload);
    return () => window.removeEventListener('beforeunload', onReload);
  }, [dirty, saving]);

  const stats = attendanceStats(students);
  const query = search.trim().toLowerCase();
  const shown = students.filter((student) =>
    (filter === 'all' || filter === (student.status ?? 'unmarked'))
    && [student.name, student.identifier, student.email].some((value) => value?.toLowerCase().includes(query)),
  );
  const pageScope = JSON.stringify([selected && classKey(selected), date, search, filter]);
  const pageCount = Math.ceil(shown.length / PAGE_SIZE);
  const page = pageState.scope === pageScope ? Math.min(pageState.page, Math.max(0, pageCount - 1)) : 0;
  const start = page * PAGE_SIZE;
  const visible = shown.slice(start, start + PAGE_SIZE);
  const allShownChecked = !!visible.length && visible.every((student) => checked.includes(student.id));
  const canFinish = !formDisabled && !!students.length && !stats.unmarked;
  const stateLabel = !day ? '' : { unmarked: 'Unmarked', draft: 'Draft saved', recorded: 'Saved record', submitted: 'Submitted' }[day.state];

  function toggleChecked(id: string) {
    setChecked((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  function toggleShown() {
    const idsOnPage = new Set(visible.map((student) => student.id));
    setChecked((ids) => allShownChecked ? ids.filter((id) => !idsOnPage.has(id)) : [...new Set([...ids, ...idsOnPage])]);
  }

  function bulk(status: AttendanceStatus) {
    setModal(null);
    if (!checked.length) { attendance.bulkMark(status); return; }
    setConfirmation({
      title: `Mark ${checked.length} selected students ${status}?`,
      message: 'This changes their marks for the selected date. Notes are kept.',
      label: `Mark ${statusLabels[status]}`,
      run: () => { attendance.bulkMark(status, checked); setChecked([]); },
    });
  }

  function submit() {
    const correct = day?.state === 'submitted';
    setConfirmation({
      title: correct ? 'Save attendance correction?' : 'Submit attendance?',
      message: correct ? 'The corrected marks will be visible to students and families.'
        : 'Students and families will see these marks. Only a school admin can correct them after submission.',
      label: correct ? 'Save correction' : 'Submit attendance',
      run: () => { void attendance.save(correct ? 'correct' : 'submit'); setChecked([]); },
    });
  }

  const navigationTabs = <View style={[styles.tabs, phone && styles.tabsCompact]}>
    {tabs.map(([key, title, short, icon]) => (
      <TouchableOpacity key={key} style={[styles.tab, phone && styles.tabCompact, tab === key && styles.tabActive]}
        accessibilityRole="tab" accessibilityLabel={title} accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} disabled={saving}>
        <Feather name={icon} size={17} color={tab === key ? colors.accentYellow : colors.textMuted} />
        <Text style={[styles.tabText, phone && { fontSize: 11 }, tab === key && { color: colors.accentYellow }]}>{phone ? short : title}</Text>
      </TouchableOpacity>
    ))}
  </View>;

  return (
    <ScreenLayout>
      <View style={styles.frame} onLayout={({ nativeEvent }) => setWorkspaceWidth(nativeEvent.layout.width)}>
        <Header title="Attendance" compactMobileTitle onMenuPress={() => navigation?.openDrawer?.()} />
        {!phone && navigationTabs}
        <ScrollView key={JSON.stringify([tab, selected && classKey(selected), date])} style={styles.scroll}
          contentContainerStyle={[styles.workspaceContent, phone && styles.workspaceCompact]} keyboardShouldPersistTaps="handled">
          {loadingClasses ? <ActivityIndicator color={colors.accentYellow} size="large" /> : classesError ? (
            <View style={styles.panel} testID="attendance-error"><Text style={styles.errorText}>{classesError}</Text>
              <Action {...ui} label="Retry" icon="refresh-cw" onPress={retryClasses} />
            </View>
          ) : !classes.length ? (
            <View testID="attendance-empty" style={styles.emptyContainer}>
              <Feather name="layers" size={30} color={colors.textDim} /><Text style={styles.title}>No classes assigned</Text>
              <Text style={styles.muted}>Ask your school admin to make you the class teacher of a section.</Text>
            </View>
          ) : <>
            <View style={styles.footerRow}>
              <Action {...ui} label={selected?.label || (selected ? `${selected.grade} · ${selected.section}` : 'Choose class')} icon="layers"
                testID="attendance-class-picker" onPress={() => setModal('class')} disabled={saving} />
              {tab === 'mark' && <View style={styles.toolbar}>
                <Action {...ui} label="Previous day" icon="chevron-left" iconOnly onPress={() => applyDate(shiftDay(date, -1))} disabled={saving} />
                <Action {...ui} label={dateLabel(date)} icon="calendar" testID="attendance-date-picker" disabled={saving}
                  onPress={() => { setMonth(monthRange(date).from); setDateText(date); setModal('date'); }} />
                <Action {...ui} label="Next day" icon="chevron-right" iconOnly onPress={() => applyDate(shiftDay(date, 1))} disabled={saving} />
                <Action {...ui} label="Today" onPress={() => applyDate(today)} disabled={saving || date === today} />
              </View>}
              {tab === 'mark' && !!stateLabel && <Text style={styles.label} testID="attendance-day-state">{stateLabel}</Text>}
            </View>
            {unavailable && <View testID="attendance-error" style={styles.errorBox}><Text style={styles.errorText}>You are not the class teacher of this class</Text></View>}
            {selected && (tab === 'mark' ? (
              loading ? <View style={styles.panel}><ActivityIndicator color={colors.accentYellow} />
                <Text accessibilityLiveRegion="polite" style={styles.muted}>Loading class attendance…</Text>
              </View> : loadError ? (
                <View testID="attendance-error" style={styles.panel}><Text style={styles.errorText}>{loadError}</Text>
                  <Action {...ui} label="Retry" icon="refresh-cw" onPress={() => { void attendance.reload(); }} />
                </View>
              ) : <>
                {!!day?.noSectionCount && <View style={styles.panel} testID="attendance-no-section"><Text style={styles.label}>
                  {day.noSectionCount === 1 ? '1 student' : `${day.noSectionCount} students`} of {selected.grade} {day.noSectionCount === 1 ? 'has' : 'have'} no section, so they are not in any attendance list. The school admin can set the section in Students.
                </Text></View>}
                <StatsRow stats={stats} compact={phone} {...ui} />
                {locked && <View style={styles.panel}><Text style={styles.label}>Submitted attendance is locked for teachers.</Text></View>}
                <View style={styles.toolbar}>
                  <View style={[styles.searchContainer, { minWidth: 160 }]}>
                    <Feather name="search" size={16} color={colors.textDim} style={{ marginRight: 8 }} />
                    <TextInput style={styles.searchInput} accessibilityLabel="Search students" placeholder="Search students by name or ID"
                      placeholderTextColor={colors.textDim} value={search} onChangeText={setSearch} />
                  </View>
                  {!locked && <>
                    <Action {...ui} label="Mark All Present" icon="check-square" onPress={() => attendance.bulkMark('present')} disabled={saving || !stats.unmarked} />
                    <Action {...ui} label={checked.length ? `Bulk actions (${checked.length})` : 'Bulk actions'} icon="chevron-down"
                      onPress={() => setModal('bulk')} disabled={saving || !students.length || (!checked.length && !stats.unmarked)} />
                  </>}
                </View>
                <View style={styles.toolbar}>
                  {(['all', ...attendanceStatuses, 'unmarked'] as const).map((key) => (
                    <TouchableOpacity key={key} style={[styles.chip, filter === key && styles.chipActive]} accessibilityRole="button"
                      accessibilityState={{ selected: filter === key }} onPress={() => setFilter(key)}>
                      <Text style={styles.label}>{key === 'all' ? 'All' : statusLabels[key]} ({key === 'all' ? stats.total : stats[key]})</Text>
                    </TouchableOpacity>
                  ))}
                  {!locked && !!shown.length && <Action {...ui} label={allShownChecked ? 'Deselect visible' : 'Select visible'} icon="check-square" disabled={saving} onPress={toggleShown} />}
                  {!!checked.length && <Action {...ui} label={`Clear ${checked.length} selected`} icon="x" disabled={saving} onPress={() => setChecked([])} />}
                  {!locked && dirty && <Action {...ui} label="Reset changes" icon="rotate-ccw" disabled={saving} onPress={() => discardOrRun(() => { setChecked([]); })} />}
                  {attendance.canUndo && <Action {...ui} label="Undo bulk" icon="corner-up-left" onPress={attendance.undoBulk} disabled={saving} />}
                  {message?.kind === 'error' && <Action {...ui} label="Reload" icon="refresh-cw" onPress={() => discardOrRun(() => { void attendance.reload(); })} />}
                </View>
                {!shown.length ? <View style={styles.emptyContainer}>
                  <Text style={styles.muted}>{students.length ? 'No students match your search or filter.' : 'No students enrolled in this class.'}</Text>
                </View> : <View style={styles.studentsListCard}>
                  {wide && <View style={styles.tableHeading}>
                    <Text style={[styles.label, styles.studentColumn]}>Student ({shown.length})</Text>
                    <Text style={[styles.label, styles.statusColumn]}>Status</Text>
                    <Text style={[styles.label, styles.rowNote]}>Reason or note</Text>
                  </View>}
                  {visible.map((student, index) => <StudentRow key={`${date}:${student.id}`} student={student} last={index === visible.length - 1}
                    onMark={attendance.mark} onNote={attendance.note} onSelect={toggleChecked} checked={checked.includes(student.id)}
                    compact={!wide} phone={phone} disabled={formDisabled} {...ui} />)}
                </View>}
                {!!shown.length && <View style={styles.footerRow}>
                  <Text style={styles.muted}>Showing {start + 1}–{start + visible.length} of {shown.length} students</Text>
                  {pageCount > 1 && <View style={styles.toolbar}>
                    <Action {...ui} label="Previous page" icon="chevron-left" iconOnly disabled={page === 0} onPress={() => setPage({ scope: pageScope, page: page - 1 })} />
                    <Text style={styles.label}>Page {page + 1} of {pageCount}</Text>
                    <Action {...ui} label="Next page" icon="chevron-right" iconOnly disabled={page + 1 >= pageCount} onPress={() => setPage({ scope: pageScope, page: page + 1 })} />
                  </View>}
                </View>}
              </>
            ) : tab === 'history' ? <AttendanceHistory key={classKey(selected)} selected={selected} initialDate={date} wide={wide} onOpen={openHistoryDay} {...ui} />
              : <AttendanceInsights key={`${classKey(selected)}:${tab}`} selected={selected} initialDate={date} reports={tab === 'reports'} wide={wide} {...ui} />)}
          </>}
        </ScrollView>
        {tab === 'mark' && selected && !!day && (!!students.length || !!message) && <View style={styles.footer}>
          <View style={styles.footerRow}>
            {dirty && <Text testID="attendance-unsaved" style={styles.label}>You have unsaved changes.</Text>}
            {!dirty && !message && day.updatedAt && <Text style={styles.muted}>{`Last saved ${dateTimeLabel(day.updatedAt)}`}</Text>}
            {!!message && <Text testID="attendance-save-message" accessibilityLiveRegion="polite"
              style={[styles.muted, { color: message.kind === 'success' ? colors.accentGreen : colors.accentRed }]}>{message.text}</Text>}
          </View>
          {!locked && <View style={styles.footerRow}>
            {!!stats.unmarked && <Text style={styles.muted}>Mark every student before submitting.</Text>}
            <View style={styles.toolbar}>
              {day.state !== 'submitted' && <Action {...ui} testID="attendance-save" primary label={saving ? 'Saving…' : 'Save Attendance'} icon="save"
                disabled={saving || !dirty} onPress={() => { void attendance.save('draft'); }} />}
              <Action {...ui} testID="attendance-submit" primary={day.state === 'submitted'} label={day.state === 'submitted' ? 'Save correction' : 'Submit Attendance'}
                icon="send" disabled={!canFinish || (day.state === 'submitted' && !dirty)} onPress={submit} />
            </View>
          </View>}
        </View>}
        {phone && navigationTabs}
      </View>
      {modal === 'class' && <AttendanceModal {...ui} title="Choose class" onClose={() => setModal(null)}>
        <ScrollView contentContainerStyle={{ gap: 8 }}><ClassChips classes={classes} selected={selected} onSelect={applyClass} {...ui} /></ScrollView>
      </AttendanceModal>}
      {modal === 'date' && <AttendanceModal {...ui} title="Attendance date" onClose={() => setModal(null)}>
        <AttendanceCalendar {...ui} date={date} month={month} onMonth={setMonth} onDate={applyDate} />
        <View style={styles.toolbar}>
          <TextInput testID="attendance-date" accessibilityLabel="Attendance date" style={[styles.input, { flex: 1 }]}
            value={dateText} onChangeText={setDateText} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textDim} maxLength={10} />
          <Action {...ui} label="Go to date" onPress={() => applyDate(dateText)} disabled={!isValidISODate(dateText)} />
        </View>
      </AttendanceModal>}
      {modal === 'bulk' && <AttendanceModal {...ui} title="Bulk actions" onClose={() => setModal(null)}>
        <Text style={styles.muted}>{checked.length ? `Apply to ${checked.length} selected students.` : `Apply to ${stats.unmarked} unmarked students.`}</Text>
        {attendanceStatuses.map((status) => <Action key={status} {...ui} label={statusLabels[status]} onPress={() => bulk(status)} />)}
      </AttendanceModal>}
      {!!confirmation && <AttendanceModal {...ui} title={confirmation.title} onClose={() => setConfirmation(null)}>
        <Text style={styles.muted}>{confirmation.message}</Text>
        <View style={styles.toolbar}>
          <Action {...ui} label="Cancel" onPress={() => setConfirmation(null)} />
          <Action {...ui} label={confirmation.label} primary onPress={() => { setConfirmation(null); confirmation.run(); }} />
        </View>
      </AttendanceModal>}
    </ScreenLayout>
  );
}
