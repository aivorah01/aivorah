import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Image, TextInput } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AttendanceStatus, RosterStudent } from '../../../../services/attendanceClient';
import { attendanceColor } from '../../../../theme/attendanceColors';
import type { AttendanceIcon, AttendanceUI } from './AttendanceControls';

const BUTTONS: { status: AttendanceStatus; label: string; icon: AttendanceIcon }[] = [
  { status: 'present', label: 'Present', icon: 'check' },
  { status: 'absent', label: 'Absent', icon: 'x' },
  { status: 'late', label: 'Late', icon: 'clock' },
  { status: 'excused', label: 'Excused', icon: 'calendar' },
];

export default function StudentRow({ student, last, onMark, onNote, onSelect, checked, compact, phone, disabled, styles, colors }: AttendanceUI & {
  student: RosterStudent;
  last: boolean;
  onMark: (id: string, status: AttendanceStatus) => void;
  onNote: (id: string, note: string) => void;
  onSelect: (id: string) => void;
  checked: boolean;
  compact: boolean;
  phone: boolean;
  disabled: boolean;
}) {
  const initials = student.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const [showNote, setShowNote] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const identity = student.identifier || student.email;
  const noteField = disabled ? (
    !!student.note && <Text style={[styles.muted, !compact && styles.rowNote]}>{student.note}</Text>
  ) : (
    <TextInput value={student.note || ''} onChangeText={(text) => onNote(student.id, text)}
      accessibilityLabel={`Note for ${student.name}`} placeholder="Add a note (optional)" placeholderTextColor={colors.textDim}
      style={[styles.input, !compact && styles.rowNote]} maxLength={500} multiline />
  );
  return (
    <View
      testID={`attendance-row-${student.id}`}
      style={[compact ? styles.cardRow : styles.studentRow, !last && { borderBottomWidth: 1, borderBottomColor: colors.borderColor }]}
    >
      <View style={[styles.studentInfoCol, !compact && styles.studentColumn]}>
        {!disabled && <TouchableOpacity style={styles.checkbox} accessibilityRole="checkbox"
          accessibilityLabel={`Select ${student.name}`} accessibilityState={{ checked }} onPress={() => onSelect(student.id)}>
          <Feather name={checked ? 'check-square' : 'square'} size={15} color={checked ? colors.accentYellow : colors.textDim} />
        </TouchableOpacity>}
        {student.photoUrl && !imageFailed
          ? <Image source={{ uri: student.photoUrl }} style={styles.studentAvatar} onError={() => setImageFailed(true)} />
          : <View style={styles.studentAvatar}><Text style={styles.studentAvatarText}>{initials}</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={styles.studentNameText}>{student.name}</Text>
          {!!identity && <Text style={styles.studentEmailText} numberOfLines={1}>{identity}</Text>}
        </View>
        {compact && (!disabled || student.note) && <TouchableOpacity style={styles.checkbox} accessibilityRole="button"
          accessibilityLabel={`Notes for ${student.name}`} accessibilityState={{ expanded: showNote }} onPress={() => setShowNote(!showNote)}>
          <Feather name="message-square" size={18} color={student.note ? colors.accentYellow : colors.textMuted} />
        </TouchableOpacity>}
      </View>
      <View style={[styles.attendanceButtonsCol, compact ? styles.cardStatusColumn : styles.statusColumn]}>
        {BUTTONS.map((b) => {
          const on = student.status === b.status;
          const color = attendanceColor(colors, b.status);
          return (
            <TouchableOpacity
              key={b.status}
              testID={`attendance-status-${student.id}-${b.status}`}
              style={[styles.attendanceButton, compact && styles.cardStatus, phone && styles.touchStatus,
                on && { backgroundColor: `${color}22`, borderColor: color }]}
              onPress={() => onMark(student.id, b.status)}
              disabled={disabled}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${b.label}: ${student.name}`}
              accessibilityState={{ selected: on, disabled }}
              aria-selected={on}
            >
              <Feather name={on ? 'check-circle' : b.icon} size={13} color={on ? color : colors.textDim} />
              <Text style={[styles.attendanceBtnLabel, on && { color, fontWeight: '700' }]}>{b.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {(!compact || showNote) && (noteField || <View style={styles.rowNote} />)}
    </View>
  );
}
