import { useState } from 'react';
import { deriveTypeFromTag } from '../utils/dateHelpers';
import type { ScheduleEvent } from '../types';

export function useAddEventModal({
  todayISO,
  addEvent,
  updateEvent,
}: {
  todayISO: string;
  addEvent: (payload: {
    title: string; date: string; startTime: string; endTime: string;
    type: string; tag: string; note: string;
  }) => Promise<any>;
  updateEvent?: (event: ScheduleEvent, payload: {
    title: string; date: string; startTime: string; endTime: string;
    type: string; tag: string; note: string;
  }) => Promise<any>;
}) {
  const [editing, setEditing] = useState<ScheduleEvent | null>(null);
  const [saveError, setSaveError] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [modalDate, setModalDate] = useState(todayISO);
  const [newTitle, setNewTitle] = useState('');
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newEndTime, setNewEndTime] = useState('10:00');
  const [isAllDay, setIsAllDay] = useState(false);
  const [newTag, setNewTag] = useState('Study Session');
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Leaves nothing of an event that was being edited in the empty form.
  function startNew() {
    setSaveError('');
    if (!editing) return;
    setEditing(null);
    setNewTitle(''); setNewNote(''); setNewTag('Study Session'); setIsAllDay(false);
  }

  function openEditModal(ev: ScheduleEvent) {
    const allDay = ev.startTime === '23:59';
    setSaveError('');
    setEditing(ev);
    setModalDate(ev.date);
    setNewTitle(ev.title); setNewNote(ev.note || ''); setNewTag(ev.tag || 'Study Session');
    setIsAllDay(allDay);
    setNewStartTime(ev.startTime || '09:00');
    setNewEndTime(ev.endTime || ev.startTime || '10:00');
    setModalVisible(true);
  }

  function openSlotModal(dateISO: string, timeLabel?: string, presetAllDay?: boolean, presetTag?: string) {
    startNew();
    setModalDate(dateISO);
    setIsAllDay(!!presetAllDay);
    if (presetTag) setNewTag(presetTag);
    if (presetAllDay) {
      setNewStartTime('23:59');
      setNewEndTime('23:59');
    } else if (timeLabel) {
      const [h] = timeLabel.split(':');
      const startH = h.padStart(2, '0');
      const endH = String(Math.min(23, parseInt(startH) + 1)).padStart(2, '0');
      setNewStartTime(`${startH}:00`);
      setNewEndTime(`${endH}:00`);
    } else {
      setNewStartTime('09:00');
      setNewEndTime('10:00');
    }
    setModalVisible(true);
  }

  function openDragModal(dayIso: string, startT: string, endT: string) {
    startNew();
    setModalDate(dayIso);
    setNewStartTime(startT);
    setNewEndTime(endT);
    setModalVisible(true);
  }

  function openNewEventModal() {
    startNew();
    setModalDate(todayISO);
    setNewStartTime('09:00');
    setNewEndTime('10:00');
    setModalVisible(true);
  }

  function toggleAllDay() {
    const next = !isAllDay;
    setIsAllDay(next);
    if (next) {
      setNewStartTime('23:59');
      setNewEndTime('23:59');
      if (!newTag || newTag === 'Study Session') setNewTag('Holidays and vacations');
    } else {
      setNewStartTime('09:00');
      setNewEndTime('10:00');
    }
  }

  function onStartTimeChange(v: string) {
    setNewStartTime(v);
    if (v >= newEndTime) {
      const [h, m] = v.split(':').map(Number);
      const end = new Date(0, 0, 0, h, m + 30);
      setNewEndTime(`${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`);
    }
  }

  async function confirmAddEvent() {
    if (!newTitle.trim()) return;
    setSaving(true); setSaveError('');
    const payload = {
      title: newTitle,
      date: modalDate,
      startTime: isAllDay ? '23:59' : newStartTime,
      endTime: isAllDay ? '23:59' : newEndTime,
      type: deriveTypeFromTag(newTag),
      tag: newTag || 'Study Session',
      note: newNote,
    };
    const saved = editing && updateEvent ? await updateEvent(editing, payload) : await addEvent(payload);
    if (saved === null) {
      setSaving(false);
      setSaveError('The event could not be saved. Please check your connection and try again.');
      return;
    }
    setEditing(null);
    setNewTitle(''); setNewNote(''); setNewTag('Study Session'); setIsAllDay(false); setSaving(false); setModalVisible(false);
  }

  return {
    modalVisible, setModalVisible, modalDate, setModalDate, editing: !!editing, saveError, openEditModal,
    newTitle, setNewTitle, newStartTime, newEndTime, isAllDay,
    newTag, setNewTag, newNote, setNewNote, saving,
    openSlotModal, openDragModal, openNewEventModal,
    toggleAllDay, onStartTimeChange, setNewEndTime,
    confirmAddEvent,
  };
}
