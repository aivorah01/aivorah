import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Platform } from 'react-native';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuth } from '../../../context/AuthContext';
import ScreenLayout from '../../../components/common/ScreenLayout';
import Header from '../../../components/common/Header';
import TealActionButton from '../../../components/common/TealActionButton';
import { useResponsive } from '../../../hooks/useResponsive';

import { TIMES, HOUR_HEIGHT } from './constants';
import { useScheduleScroll } from '../../../hooks/useScheduleScroll';
import { makeStyles } from './styles';
import { useScheduleEvents } from './hooks/useScheduleEvents';
import { useStudents } from './hooks/useStudents';
import { useWeekNav } from './hooks/useWeekNav';
import { useTagFilters } from './hooks/useTagFilters';
import { useEventForm } from './hooks/useEventForm';
import { useDragToMove } from './hooks/useDragToMove';
import { useDragToCreate } from './hooks/useDragToCreate';
import WeekNavBar from './components/WeekNavBar';
import CalendarGrid from './components/CalendarGrid';
import EventFormModal from './components/EventFormModal';
import EventDetailModal from './components/EventDetailModal';
import { ScheduleTabsBar, useScheduleTab } from '../../../features/week-at-a-glance/components/ScheduleTabs';
import WeekAtAGlanceView from '../../../features/week-at-a-glance/components/WeekAtAGlanceView';
import TimetableScreen from '../../shared/timetable/TimetableScreen';
import { dateISO, tagColors } from './utils/scheduleUtils';

const agendaDateFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * The hourly calendar (time grid, click or drag to add an event).
 * embedded: shown inside the web Schedule screen's Calendar tab, which already
 * has the header and tabs, so only the calendar itself is drawn.
 */
export default function TeacherCalendarScreen({ navigation, route, embedded = false }: any) {
  const { colors, isDark } = useTheme();
  const { isMobile } = useResponsive();
  const gold = colors.accentYellow;
  const styles = useMemo(() => makeStyles(colors, isDark, isMobile), [colors, isDark, isMobile]);
  const { user } = useAuth();
  // Week at a Glance | Calendar | Timetable — the Calendar stays mounted (hidden).
  const [routeTab, setTab] = useScheduleTab(route);
  const tab = embedded ? 'calendar' : routeTab;

  // Shared between the week-scroll effect and the initial data fetch so the
  // "scroll to today's column" behavior only fires once, on first load —
  // same dual-purpose ref the monolithic screen used.
  const firstLoadDoneRef = useRef(false);

  const scrollToNowRef = useRef<((animated?: boolean) => void) | null>(null);
  const [gridWidth, setGridWidth] = useState<number | null>(null);
  const { week, todayISO, weekBase, setWeekBase, colWidth, hScrollRef, goToday, onGridContentSizeChange, scrollToCurrentTime } =
    useWeekNav(firstLoadDoneRef, scrollToNowRef, gridWidth, false);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);
  const selectedISO = week[selectedDayIndex ?? weekBase.getDay()]?.iso ?? dateISO(weekBase);
  const linkedDate = route?.params?.date;
  const linkedEventId = route?.params?.highlightId;
  useEffect(() => {
    if (!linkedEventId || typeof linkedDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(linkedDate)) return;
    const date = new Date(`${linkedDate}T12:00:00`);
    if (!Number.isFinite(date.getTime()) || dateISO(date) !== linkedDate) return;
    setWeekBase(date);
    setSelectedDayIndex(date.getDay());
  }, [linkedDate, linkedEventId, setWeekBase]);

  function selectDate(iso: string) {
    const index = week.findIndex(day => day.iso === iso);
    if (index >= 0) setSelectedDayIndex(index);
  }

  const { eventsMap, setEventsMap, loading, nowTime, removeEvent } =
    useScheduleEvents(week, user?.email, firstLoadDoneRef);

  const { students } = useStudents(user?.email);

  const { passesTagFilter, allDayHeight } = useTagFilters(eventsMap, week);
  const dayEvents = (eventsMap[selectedISO] ?? []).filter(passesTagFilter)
    .sort((a, b) => Number(!!b.isAllDay) - Number(!!a.isAllDay) || (a.startTime || '').localeCompare(b.startTime || ''));

  const form = useEventForm({
    todayISO,
    userEmail: user?.email,
    students,
    setEventsMap,
    removeEvent,
  });

  // A notification or class link (highlightId + date) opens that event once it has loaded.
  const openedLinkRef = useRef<string | null>(null);
  const linkedEvent = linkedEventId && typeof linkedDate === 'string'
    ? (eventsMap[linkedDate] ?? []).find(event => String(event.id) === String(linkedEventId)) : undefined;
  const linkKey = linkedEvent ? `${linkedEvent.id}|${route?.params?.openedAt ?? ''}` : null;
  const { setSelectedEvent } = form;
  useEffect(() => {
    if (!linkedEvent || !linkKey || openedLinkRef.current === linkKey) return;
    openedLinkRef.current = linkKey;
    const [accent, fill, textCol] = tagColors(linkedEvent.tag, linkedEvent.type);
    setSelectedEvent({ ...linkedEvent, accent, fill, textCol });
  }, [linkedEvent, linkKey, setSelectedEvent]);

  const { startDrag, wasDragRef } = useDragToMove(setEventsMap);
  const { dragPreviewTeacher, makeOnMouseDown } = useDragToCreate({
    setModalDate: form.setModalDate,
    setNewStartTime: form.setNewStartTime,
    setNewEndTime: form.setNewEndTime,
    setModalVisible: form.setModalVisible,
  });

  const filteredStudents = useMemo(() =>
    students.filter(s =>
      s.name?.toLowerCase().includes(form.studentSearch.toLowerCase()) ||
      s.grade?.toLowerCase().includes(form.studentSearch.toLowerCase())
    ),
    [students, form.studentSearch]
  );

  const gridHeight = TIMES.length * HOUR_HEIGHT;
  const { scrollRef: scheduleScrollRef, onGridLayout: onScheduleGridLayout, scrollToNow: scrollScheduleToNow } = useScheduleScroll({ ready: !loading, allDayHeight, hourHeight: HOUR_HEIGHT, pinnedHeader: Platform.OS === 'web', openAtCurrentTime: false });
  useEffect(() => { scrollToNowRef.current = scrollScheduleToNow; });

  const Frame = embedded ? EmbeddedFrame : ScreenLayout;
  return (
    <Frame>
      <View style={styles.screen}>
        {!embedded && <Header title="Class Schedule" subtitle="Create sessions and deadlines for students." onMenuPress={navigation?.openDrawer ? () => navigation.openDrawer() : undefined} />}

        {!embedded && <ScheduleTabsBar value={tab} onChange={setTab} />}

        {!embedded && tab === 'week' && (
          <WeekAtAGlanceView key={route?.params?.classKey || 'week'} role="teacher" navigation={navigation}
            initialClassKey={route?.params?.classKey} onShowCalendar={() => setTab('calendar')} />
        )}
        {!embedded && tab === 'timetable' && <TimetableScreen embedded navigation={navigation} />}

        <ScrollView ref={scheduleScrollRef} style={[styles.scroll, tab !== 'calendar' && { display: 'none' }]} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

          {/* Info banner */}
          <View style={styles.infoBanner}>
            <Feather name="info" size={14} color={colors.accentCyan} />
            <Text style={styles.infoText}>Events you create here are visible to students and parents in their Schedule screen.</Text>
          </View>

          <WeekNavBar colors={colors} styles={styles} week={week} weekBase={weekBase} setWeekBase={setWeekBase}
            compact={isMobile}
            goToday={() => { setSelectedDayIndex(null); goToday(); }}
            selectedISO={selectedISO} onSelectDate={selectDate}
            action={<TealActionButton testID="teacher-schedule-add-event-button" label="New Event" icon="plus" onPress={() => form.openModal(selectedISO)} />}
          />

          <View style={styles.agenda} testID="teacher-schedule-agenda">
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.agendaHeading}>
              {agendaDateFormat.format(new Date(selectedISO + 'T12:00:00'))}
            </Text>
            {eventsMap[selectedISO] === undefined ? (
              <Text style={styles.agendaEmpty}>Loading events…</Text>
            ) : dayEvents.length === 0 ? (
              <Text style={styles.agendaEmpty}>No events scheduled for this day.</Text>
            ) : dayEvents.map(event => {
              const [accent, fill, textCol] = tagColors(event.tag, event.type);
              return (
                <TouchableOpacity key={event.id} accessibilityRole="button"
                  onPress={() => form.setSelectedEvent({ ...event, accent, fill, textCol })}
                  style={[styles.agendaEvent, { borderLeftWidth: 3, borderLeftColor: accent }]}>
                  <Text style={styles.agendaTime}>{event.isAllDay || event.startTime === '23:59' ? 'All day' : [event.startTime, event.endTime].filter(Boolean).join(' – ')}</Text>
                  <Text style={styles.agendaTitle}>{event.title}</Text>
                  <Feather name="chevron-right" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* ── Grid: fixed time labels + horizontally scrollable day columns ── */}
          {loading ? (
            <ActivityIndicator size="large" color={gold} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.mainLayout} onLayout={(e) => { if (e.nativeEvent.layout.width <= 0) return; onScheduleGridLayout(e); setGridWidth(e.nativeEvent.layout.width); }}>
              <CalendarGrid
                colors={colors}
                gold={gold}
                styles={styles}
                week={week}
                todayISO={todayISO}
                eventsMap={eventsMap}
                passesTagFilter={passesTagFilter}
                allDayHeight={allDayHeight}
                colWidth={colWidth}
                gridHeight={gridHeight}
                hScrollRef={hScrollRef}
                onGridContentSizeChange={onGridContentSizeChange}
                nowTime={nowTime}
                students={students}
                dragPreviewTeacher={dragPreviewTeacher}
                makeOnMouseDown={makeOnMouseDown}
                startDrag={startDrag}
                wasDragRef={wasDragRef}
                removeEvent={removeEvent}
                openModal={form.openModal}
                setSelectedEvent={form.setSelectedEvent}
                onDayHeaderPress={(iso) => { selectDate(iso); if (iso === todayISO) scrollToCurrentTime(); }}
              />

            </View>
          )}
        </ScrollView>

        {/* ── Create / Edit Event Modal ── */}
        <EventFormModal
          colors={colors}
          gold={gold}
          styles={styles}
          modalVisible={form.modalVisible}
          closeModal={form.closeModal}
          editingEventId={form.editingEventId}
          modalDate={form.modalDate}
          newTitle={form.newTitle}
          setNewTitle={form.setNewTitle}
          newNote={form.newNote}
          setNewNote={form.setNewNote}
          newTag={form.newTag}
          setNewTag={form.setNewTag}
          isAllDay={form.isAllDay}
          setIsAllDay={form.setIsAllDay}
          newStartTime={form.newStartTime}
          setNewStartTime={form.setNewStartTime}
          newEndTime={form.newEndTime}
          setNewEndTime={form.setNewEndTime}
          targetStudents={form.targetStudents}
          setTargetStudents={form.setTargetStudents}
          selectedStudent={form.selectedStudent}
          setSelectedStudent={form.setSelectedStudent}
          studentSearch={form.studentSearch}
          setStudentSearch={form.setStudentSearch}
          filteredStudents={filteredStudents}
          students={students}
          saveError={form.saveError}
          setSaveError={form.setSaveError}
          saving={form.saving}
          saveEvent={form.saveEvent}
        />

        {/* ── Event Detail Modal — view, edit, or delete an event ── */}
        <EventDetailModal
          colors={colors}
          gold={gold}
          styles={styles}
          selectedEvent={form.selectedEvent}
          setSelectedEvent={form.setSelectedEvent}
          openEditModal={form.openEditModal}
          confirmDeleteEvent={form.confirmDeleteEvent}
        />
      </View>
    </Frame>
  );
}

function EmbeddedFrame({ children }: { children: React.ReactNode }) {
  return <View style={{ flex: 1 }}>{children}</View>;
}
