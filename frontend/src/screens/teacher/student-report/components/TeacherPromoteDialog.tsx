import React, { useMemo, useRef, useState } from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import { IB_PROGRAMS } from '../../students/constants';
import { gradeNum, gradesForProgram } from '../../students/utils/studentDisplay';

export type PromotionStudent = { id: string; name: string; grade: string | null; curriculum: string | null };

export default function TeacherPromoteDialog({ selectedStudents, colors, onClose, onConfirm }: {
  selectedStudents: PromotionStudent[]; colors: AppColors;
  onClose: () => void; onConfirm: (targetGrade: string) => Promise<string | null>;
}) {
  const gold = colors.accentYellow;
  const [targetGrade, setTargetGrade] = useState('');
  const [targetProgram, setTargetProgram] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const inFlight = useRef(false);

  const close = () => { if (!submitting) onClose(); };
  const currentGrades = useMemo(() => Array.from(new Set(selectedStudents.map((s) => s.grade).filter((grade): grade is string => Boolean(grade)))), [selectedStudents]);
  const maxCurrentGradeNum = useMemo(() => {
    const nums = currentGrades.map(gradeNum).filter((n): n is number => n !== null);
    return nums.length ? Math.max(...nums) : null;
  }, [currentGrades]);
  const isIBSelection = useMemo(
    () => selectedStudents.some((s) => (s.curriculum || '').toUpperCase().startsWith('IB')),
    [selectedStudents]
  );
  const gradeChoices = useMemo(() => {
    const pool = isIBSelection
      ? (targetProgram ? gradesForProgram(targetProgram) : [])
      : ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
    if (maxCurrentGradeNum === null) return pool;
    return pool.filter((g) => {
      const n = gradeNum(g);
      return n === null || n > maxCurrentGradeNum;
    });
  }, [isIBSelection, targetProgram, maxCurrentGradeNum]);

  async function handleConfirm() {
    if (inFlight.current) return;
    if (!targetGrade.trim()) { setErr('Pick a target grade.'); return; }
    inFlight.current = true;
    setErr('');
    setSubmitting(true);
    try {
      const error = await onConfirm(targetGrade.trim());
      if (error) setErr(error);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={dialogStyles.overlay}>
        <View testID="report-promote-dialog" style={[dialogStyles.card, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]}>
          <View style={dialogStyles.header}>
            <Text style={[dialogStyles.title, { color: colors.textHeading }]}>
              {selectedStudents.length === 1 ? 'Promote Student' : 'Promote Students'}
            </Text>
            <TouchableOpacity onPress={close} disabled={submitting} accessibilityRole="button" accessibilityLabel="Close">
              <Feather name="x" size={18} color={colors.textDim} />
            </TouchableOpacity>
          </View>

          <Text style={[dialogStyles.hint, { color: colors.textDim }]}>
            {selectedStudents.length === 1 ? selectedStudents[0].name : `${selectedStudents.length} students selected`} · currently {currentGrades.length > 0 ? currentGrades.join(', ') : 'an unset grade'}
          </Text>

          {isIBSelection && (
            <>
              <Text style={[dialogStyles.label, { color: colors.textMuted }]}>Target programme</Text>
              <View style={dialogStyles.chipRow}>
                {IB_PROGRAMS.map((p) => (
                  <TouchableOpacity
                    key={p}
                    testID={`report-promote-program-${p.toLowerCase().replace(/\s+/g, '-')}`}
                    style={[dialogStyles.chip, { borderColor: colors.borderColor }, targetProgram === p && { borderColor: gold, backgroundColor: gold + '18' }]}
                    onPress={() => { setTargetProgram(p); setTargetGrade(''); }}
                    disabled={submitting}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: targetProgram === p ? gold : colors.textMuted }}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Text style={[dialogStyles.label, { color: colors.textMuted }]}>Target grade</Text>
          {gradeChoices.length > 0 ? (
            <View style={dialogStyles.chipRow}>
              {gradeChoices.map((g) => (
                <TouchableOpacity
                  key={g}
                  testID={`report-promote-grade-${g.toLowerCase().replace(/\s+/g, '-')}`}
                  style={[dialogStyles.chip, { borderColor: colors.borderColor }, targetGrade === g && { borderColor: gold, backgroundColor: gold + '18' }]}
                  onPress={() => setTargetGrade(g)}
                  disabled={submitting}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: targetGrade === g ? gold : colors.textMuted }}>{g}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: 12, color: colors.textDim, marginBottom: 8 }}>
              {isIBSelection && !targetProgram ? 'Pick a programme above to see its grades.' : 'No higher grade available.'}
            </Text>
          )}

          {!!err && <Text testID="report-promote-error" style={{ color: colors.accentRed, fontSize: 12, marginTop: 8 }}>{err}</Text>}
          {!!targetGrade && <Text style={{ color: colors.textMain, fontSize: 13 }}>
            Confirm promotion from {currentGrades.join(', ') || 'the current grade'} to {targetGrade}.
          </Text>}

          <View style={dialogStyles.footer}>
            <TouchableOpacity style={[dialogStyles.cancelBtn, { borderColor: colors.borderColor }]} onPress={close} disabled={submitting} accessibilityRole="button">
              <Text style={{ color: colors.textMuted, fontWeight: '600', fontSize: 13 }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="report-promote-confirm"
              style={[dialogStyles.submitBtn, { backgroundColor: '#B84312' }, (submitting || !targetGrade.trim()) && { opacity: 0.5 }]}
              onPress={handleConfirm}
              disabled={submitting || !targetGrade.trim()}
              accessibilityRole="button"
            >
              {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Promote</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const dialogStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, borderRadius: 16, borderWidth: 1, padding: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 17, fontWeight: '700' },
  hint: { fontSize: 12, marginBottom: 14, lineHeight: 17 },
  label: { fontSize: 11.5, fontWeight: '600', marginBottom: 6, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  submitBtn: { flex: 1, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
});
