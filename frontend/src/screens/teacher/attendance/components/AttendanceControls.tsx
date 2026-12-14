import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { AttendanceStyles } from '../styles';
import { calendarDays, dateLabel, monthRange } from '../utils/attendanceUtils';

export type AttendanceUI = { styles: AttendanceStyles; colors: AppColors };
export type AttendanceIcon = React.ComponentProps<typeof Feather>['name'];

export function Action({ label, icon, onPress, styles, colors, primary, disabled, testID, iconOnly }: AttendanceUI & {
  label: string; icon?: AttendanceIcon; onPress: () => void; primary?: boolean; disabled?: boolean; testID?: string; iconOnly?: boolean;
}) {
  const color = primary ? colors.onPrimary : colors.textMain;
  return (
    <TouchableOpacity testID={testID} style={[styles.action, primary && styles.primaryAction, disabled && styles.disabledAction]}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}>
      {icon && <Feather name={icon} size={15} color={color} />}
      {!iconOnly && <Text style={[styles.label, { color, flexShrink: 1 }]}>{label}</Text>}
    </TouchableOpacity>
  );
}

export function AttendanceModal({ title, onClose, children, styles, colors }: AttendanceUI & {
  title: string; onClose: () => void; children: React.ReactNode;
}) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard} accessibilityViewIsModal>
          <View style={styles.footerRow}>
            <Text style={styles.title}>{title}</Text>
            <Action label="Close" icon="x" onPress={onClose} styles={styles} colors={colors} iconOnly />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function AttendanceCalendar({ date, month, onMonth, onDate, markers = {}, styles, colors }: AttendanceUI & {
  date: string; month: string; onMonth: (date: string) => void; onDate: (date: string) => void;
  markers?: Record<string, string>;
}) {
  return (
    <View style={styles.panel}>
      <View style={styles.footerRow}>
        <Action label="Previous month" icon="chevron-left" onPress={() => onMonth(monthRange(month, -1).from)} styles={styles} colors={colors} iconOnly />
        <Text style={styles.label}>{dateLabel(month, { month: 'long', year: 'numeric' })}</Text>
        <Action label="Next month" icon="chevron-right" onPress={() => onMonth(monthRange(month, 1).from)} styles={styles} colors={colors} iconOnly />
      </View>
      <View style={styles.calendarRow}>
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
          <View key={day} style={styles.calendarCell}><Text style={styles.muted}>{day}</Text></View>
        ))}
        {calendarDays(month).map((day, index) => day ? (
          <TouchableOpacity key={day} style={[styles.calendarCell, day === date && styles.tabActive]} accessibilityRole="button"
            accessibilityLabel={`${dateLabel(day)}${markers[day] ? ', attendance saved' : ''}`}
            accessibilityState={{ selected: day === date }} onPress={() => onDate(day)}>
            <Text style={styles.label}>{Number(day.slice(-2))}</Text>
            <View style={[styles.marker, { backgroundColor: markers[day] || 'transparent' }]} />
          </TouchableOpacity>
        ) : <View key={index} style={styles.calendarCell} />)}
      </View>
    </View>
  );
}
