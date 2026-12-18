import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, type AppColors } from '../../../theme';
import { useWeekAtAGlance } from '../../../features/week-at-a-glance/hooks/useWeekAtAGlance';
import { ScheduleTabsBar, useScheduleTab } from '../../../features/week-at-a-glance/components/ScheduleTabs';
import type { WeekItem } from '../../../features/week-at-a-glance/api/weekAtAGlanceApi';
import { routeForItem, statusLabel } from '../../../features/week-at-a-glance/utils/itemMeta';
import { dateLabel, isValidISODate, monthRange, shiftDay, todayISO } from '../attendance/utils/attendanceUtils';
import { AttendanceCalendar, AttendanceModal } from '../attendance/components/AttendanceControls';
import { makeStyles as makeDateStyles } from '../attendance/styles';
import { makeStyles } from './styles';
import EventFormModal from './components/EventFormModal';
import EventDetailModal from './components/EventDetailModal';
import { useEventForm } from './hooks/useEventForm';
import { useStudents } from './hooks/useStudents';
import { deleteEvent } from './services/scheduleService';
import TeacherCalendarScreen from './TeacherCalendarScreen';

const accent = '#B84312';
const eventCount = (count: number) => `${count} ${count === 1 ? 'activity' : 'activities'}`;
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const timeLabel = (time: string) => timeFormat.format(new Date(`2000-01-01T${time.slice(0, 5)}:00Z`));
type Category = 'Teaching sessions' | 'Assignments' | 'Assessments' | 'Meetings' | 'Other activities';
const categories: Category[] = ['Teaching sessions', 'Assignments', 'Assessments', 'Meetings', 'Other activities'];

function category(item: WeekItem): Category {
  const type = `${item.eventType ?? ''} ${item.event?.tag ?? ''}`;
  if (item.kind === 'assessment' || /assess|quiz|exam|challenge/i.test(type)) return 'Assessments';
  if (item.kind === 'assignment' || /assignment|worksheet|deadline/i.test(type)) return 'Assignments';
  if (/meeting|conference/i.test(type)) return 'Meetings';
  if (/lesson|live class|teaching/i.test(type)) return 'Teaching sessions';
  return 'Other activities';
}

function categoryTone(value: Category, colors: AppColors) {
  return ({
    'Teaching sessions': { color: colors.accentGreen, icon: 'book-open', label: 'Teaching session' },
    Assignments: { color: colors.accentBlue, icon: 'file-text', label: 'Assignment' },
    Assessments: { color: colors.accentPurple, icon: 'check-square', label: 'Assessment' },
    Meetings: { color: colors.accentOrange, icon: 'users', label: 'Meeting' },
    'Other activities': { color: colors.primary, icon: 'calendar', label: 'Event' },
  } as const)[value];
}

export default function TeacherScheduleScreen({ navigation, route }: any) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const styles = useMemo(() => stylesFor(colors), [colors]);
  const modalStyles = useMemo(() => makeStyles(colors, isDark), [colors, isDark]);
  const dateStyles = useMemo(() => makeDateStyles(colors), [colors]);
  const today = todayISO();
  const linkedDate = typeof route?.params?.date === 'string' && isValidISODate(route.params.date) ? route.params.date : undefined;
  const linkedClass = route?.params?.classKey as string | undefined;
  const linkedEvent = route?.params?.highlightId as string | undefined;
  const [tab, setTab] = useScheduleTab(route, true);
  const w = useWeekAtAGlance({ classKey: linkedClass, teacherCalendar: true, initialDate: linkedDate });
  const [selectedDate, setSelectedDate] = useState(linkedDate ?? today);
  const [contentWidth, setContentWidth] = useState(0);
  const [pickedLink, setPickedLink] = useState<string | null>(null);
  const [dateMonth, setDateMonth] = useState<string | null>(null);
  const { students } = useStudents(user?.email);
  const form = useEventForm({
    todayISO: today, userEmail: user?.email, students, teacherWorkspace: true, onSaved: () => { void w.reload(); },
    removeEvent: async id => { await deleteEvent(id, true); void w.reload(); },
  });
  const days = Array.from({ length: 7 }, (_, index) => shiftDay(w.weekStart, index));
  const currentDate = days.includes(selectedDate) ? selectedDate : days[0];
  const consistent = w.data?.week.start === days[0] && w.data?.week.end === days[6]
    && (!w.classKey || w.classKey === w.data.class?.key);
  const snapshot = consistent ? w.data : null;
  const items = useMemo(() => {
    const unique = new Map((snapshot?.items ?? []).map(item => [item.id, item]));
    return [...unique.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title));
  }, [snapshot]);
  const daily = items.filter(item => item.date === currentDate);
  const upcoming = items.filter(item => item.date >= today && item.kind === 'event' && item.status !== 'completed');
  const deadlines = items.filter(item => item.date >= today && (item.kind === 'assignment' || item.kind === 'assessment') && item.status !== 'completed');
  const filteredStudents = students.filter(item => item.name.toLowerCase().includes(form.studentSearch.toLowerCase())
    || item.grade?.toLowerCase().includes(form.studentSearch.toLowerCase()));
  const goToDate = w.goToDate;
  const routeClass = w.setClassKey;
  useEffect(() => {
    if (linkedDate) { setSelectedDate(linkedDate); goToDate(linkedDate); }
    if (linkedClass) routeClass(linkedClass);
  }, [linkedDate, linkedClass, goToDate, routeClass]);

  function openItem(item: WeekItem) {
    if (item.event) {
      form.setSelectedEvent({ ...item.event, accent: categoryTone(category(item), colors).color });
      return;
    }
    const screen = routeForItem(item, 'teacher');
    if (screen) navigation.navigate(screen, item.sourceType === 'assignment' ? { assignmentId: item.sourceId } : undefined);
  }

  const linkedItem = linkedEvent ? items.find(item => item.sourceId === linkedEvent && item.event) : undefined;
  const linkedKey = linkedItem ? `${linkedItem.id}|${linkedDate ?? ''}|${route?.params?.openedAt ?? ''}` : null;
  if (linkedItem && linkedKey !== pickedLink) {
    setPickedLink(linkedKey);
    setSelectedDate(linkedItem.date);
    // On the Calendar tab the hourly calendar opens the event itself.
    if (tab !== 'calendar') openItem(linkedItem);
  }

  function selectDate(next: string) {
    if (!isValidISODate(next)) return;
    setSelectedDate(next);
    w.goToDate(next);
  }

  const button = (label: string, icon: React.ComponentProps<typeof Feather>['name'] | null, onPress: () => void, primary = false, iconOnly = false) =>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      testID={primary ? 'teacher-schedule-add-event-button' : undefined} style={[styles.button, primary && styles.primary]}>
      {icon && <Feather name={icon} size={17} color={primary ? '#fff' : colors.textMain} />}
      {!iconOnly && <Text style={[styles.buttonText, primary && { color: '#fff' }]}>{label}</Text>}
    </TouchableOpacity>;
  const panel = (title: string, rows: WeekItem[], empty: string) => <View style={styles.panel}>
    <Text style={styles.heading}>{title}</Text>
    {rows.length ? rows.slice(0, 5).map(item => <TouchableOpacity key={item.id} accessibilityRole="button" onPress={() => openItem(item)} style={styles.summaryRow}>
      <View style={styles.details}><Text style={styles.label}>{item.title}</Text><Text style={styles.muted}>
        {dateLabel(item.date, { weekday: 'short', day: 'numeric', month: 'short' })}{item.time && item.time !== '23:59' ? ` · ${timeLabel(item.time)}` : ''}
      </Text></View><Feather name="chevron-right" color={colors.textMuted} size={17} />
    </TouchableOpacity>) : <Text style={styles.muted}>{empty}</Text>}
  </View>;

  return <ScreenLayout>
    <View style={modalStyles.screen}>
      <Header title="Class Schedule" subtitle="Manage teaching sessions, events and deadlines." onMenuPress={() => navigation?.openDrawer?.()} />
      <ScheduleTabsBar value={tab} onChange={setTab} hideTimetable />
      {/* Calendar: the hourly calendar (time grid, click or drag to add). */}
      {tab === 'calendar' && <TeacherCalendarScreen embedded navigation={navigation} route={route} />}
      {tab !== 'calendar' && <ScrollView style={modalStyles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.controls} onLayout={event => setContentWidth(event.nativeEvent.layout.width)}>
          {w.data?.classes?.length ? <label style={{ color: colors.textMain, fontSize: 14, fontWeight: 600 }}>
            Class{' '}
            <select aria-label="Class" value={w.classKey || ''} onChange={event => w.setClassKey(event.currentTarget.value)}
              style={{ padding: '10px 12px', border: `1px solid ${colors.borderColor}`, borderRadius: 10, backgroundColor: colors.cardDark, color: colors.textMain, maxWidth: '75vw' }}>
              {w.data.classes.map(cls => <option key={cls.key} value={cls.key}>{cls.label}</option>)}
            </select>
          </label> : null}
          {button('New Event', 'plus', () => form.openModal(currentDate), true)}
        </View>
        <View style={[styles.panel, styles.controls]}>
          <View style={styles.buttonGroup}>
            {button('Previous week', 'chevron-left', () => selectDate(shiftDay(currentDate, -7)), false, true)}
            {button('Today', null, () => selectDate(today))}
            {button('Next week', 'chevron-right', () => selectDate(shiftDay(currentDate, 7)), false, true)}
          </View>
          <Text accessibilityRole="header" style={styles.heading}>{dateLabel(days[0])} – {dateLabel(days[6])}</Text>
          {button('Select Date', 'calendar', () => setDateMonth(monthRange(currentDate).from))}
        </View>
        <ScrollView horizontal contentContainerStyle={styles.days} showsHorizontalScrollIndicator={contentWidth < 720} accessibilityLabel="Days of the week">
          {days.map(day => {
            const active = currentDate === day;
            const count = items.filter(item => item.date === day).length;
            return <TouchableOpacity key={day} testID={`schedule-day-${day}`} accessibilityRole="button" accessibilityLabel={dateLabel(day)}
              accessibilityState={{ selected: active }} onPress={() => setSelectedDate(day)}
              style={[styles.day, { width: Math.max(93, (contentWidth - 48) / 7) }, active && styles.activeDay]}>
              <Text style={styles.label}>{dateLabel(day, { weekday: 'short' })}</Text>
              <Text style={styles.muted}>{dateLabel(day, { day: 'numeric', month: 'short' })}</Text>
              <Text style={[styles.count, active && styles.activeCount]}>{snapshot ? eventCount(count) : '—'}</Text>
            </TouchableOpacity>;
          })}
        </ScrollView>
        {w.error ? <View style={styles.panel}><Text accessibilityRole="alert" style={styles.error}>{w.error}</Text>
          {button('Retry', 'refresh-cw', () => { void w.reload(); })}
        </View> : w.loading || !snapshot ? <View style={styles.panel}>
          <Text accessibilityLiveRegion="polite" style={styles.muted}>{w.loading ? 'Loading your schedule…' : 'The schedule service returned a different week or class.'}</Text>
          {!w.loading && button('Retry', 'refresh-cw', () => { void w.reload(); })}
        </View> : !items.length ? <View style={styles.panel}>
          <Text style={styles.heading}>No activities scheduled for this week.</Text>
        </View> : <View style={tab === 'week' && contentWidth >= 950 ? styles.columns : styles.stack}>
          <View style={[styles.panel, { flexGrow: 1, minWidth: 0 }]} testID="teacher-schedule-agenda">
            <View style={styles.controls}><Text accessibilityRole="header" style={styles.heading}>{dateLabel(currentDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
              <Text style={styles.count}>{eventCount(daily.length)}</Text></View>
            {!daily.length ? <Text style={styles.muted}>No activities scheduled for this day.</Text> : daily.map(item => {
              const kind = categoryTone(category(item), colors);
              const time = !item.time || item.time === '23:59' ? (item.kind === 'event' ? 'All day' : 'Due this day')
                : [item.time, item.endTime].filter((value): value is string => !!value).map(timeLabel).join(' – ');
              return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => openItem(item)}
                style={[styles.activity, { borderLeftColor: kind.color, backgroundColor: kind.color + '12' }]}>
                <Text style={styles.time}>{time}</Text>
                <Feather name={kind.icon} size={19} color={kind.color} />
                <View style={styles.details}><Text style={styles.label}>{item.title}</Text>
                  <Text style={styles.muted}>{[snapshot.class?.label, item.event?.studentName, item.subtitle].filter(Boolean).join(' · ')}</Text>
                </View>
                <Text style={styles.count}>{kind.label} · {statusLabel(item, 'teacher')}</Text>
              </TouchableOpacity>;
            })}
          </View>
          {tab === 'week' && <View style={contentWidth >= 950 ? styles.side : styles.stack}>
            {panel('Upcoming events', upcoming, 'No upcoming events this week.')}
            {panel('Upcoming deadlines', deadlines, 'No upcoming deadlines this week.')}
            <View style={styles.panel}>
              <Text style={styles.heading}>This Week Summary</Text>
              {categories.map(name => <View key={name} style={styles.summaryRow}>
                <Feather name={categoryTone(name, colors).icon} color={categoryTone(name, colors).color} size={17} />
                <Text style={[styles.muted, styles.details]}>{name}</Text><Text style={styles.label}>{items.filter(item => category(item) === name).length}</Text>
              </View>)}
            </View>
          </View>}
        </View>}
      </ScrollView>}
      <EventFormModal {...form} colors={colors} gold={accent} styles={modalStyles} students={students} filteredStudents={filteredStudents} />
      <EventDetailModal {...form} colors={colors} gold={accent} styles={modalStyles} />
      {dateMonth && <AttendanceModal title="Select schedule date" colors={colors} styles={dateStyles} onClose={() => setDateMonth(null)}>
        <AttendanceCalendar colors={colors} styles={dateStyles} date={currentDate} month={dateMonth}
          onMonth={setDateMonth} onDate={next => { selectDate(next); setDateMonth(null); }} />
      </AttendanceModal>}
    </View>
  </ScreenLayout>;
}

function stylesFor(c: AppColors) {
  return StyleSheet.create({
    content: { alignSelf: 'center', width: '100%', maxWidth: 1700, padding: 16, paddingBottom: 36, gap: 14 },
    controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    buttonGroup: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    button: { minHeight: 42, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 10, borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark },
    primary: { backgroundColor: accent, borderColor: accent },
    buttonText: { color: c.textMain, fontSize: 14, fontWeight: '700' },
    panel: { backgroundColor: c.cardDark, padding: 13, borderWidth: 1, borderColor: c.borderColor, borderRadius: 14, gap: 11 },
    days: { gap: 8, paddingBottom: 4 },
    day: { minHeight: 93, backgroundColor: c.cardDark, borderRadius: 12, borderWidth: 1, borderColor: c.borderColor, gap: 5, alignItems: 'center', justifyContent: 'center' },
    activeDay: { borderColor: accent, backgroundColor: c.tintPeach },
    count: { color: c.textMain, fontSize: 12, backgroundColor: c.bgDark, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8 },
    activeCount: { backgroundColor: c.cardDark, fontWeight: '700' },
    columns: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    stack: { gap: 12 },
    side: { width: 300, gap: 12 },
    activity: { borderRadius: 10, borderLeftWidth: 4, padding: 11, minHeight: 62, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
    details: { flexGrow: 1, flexBasis: 130, minWidth: 0 },
    time: { color: c.textMain, fontSize: 13, minWidth: 93 },
    heading: { fontFamily: fonts.serif, fontSize: 18, fontWeight: '800', color: c.textHeading },
    label: { color: c.textMain, fontSize: 14, fontWeight: '700' },
    muted: { color: c.textMuted, fontSize: 13, lineHeight: 18 },
    error: { color: c.accentRed, fontWeight: '700' },
    summaryRow: { flexDirection: 'row', gap: 8, alignItems: 'center', borderTopWidth: 1, borderTopColor: c.borderColor, paddingTop: 8 },
  });
}
