import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import type { AppColors } from '../../../../theme';
import { fetchStudentsByTeacher, promoteStudents } from '../../students/services/studentsService';
import type { StudentReportStyles } from '../styles';
import TeacherPromoteDialog, { type PromotionStudent } from './TeacherPromoteDialog';

export default function StudentPromotion({ email, colors, styles, onBack, onPromoted }: {
  email: string;
  colors: AppColors;
  styles: StudentReportStyles;
  onBack: () => void;
  onPromoted: (count: number, skipped: number) => void;
}) {
  const [students, setStudents] = useState<PromotionStudent[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [promoteFor, setPromoteFor] = useState<PromotionStudent[]>([]);

  useEffect(() => {
    let active = true;
    fetchStudentsByTeacher(email)
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load students for promotion.');
        const roster: PromotionStudent[] = await res.json();
        if (!Array.isArray(roster)) throw new Error('Invalid student roster.');
        if (active) setStudents(roster);
      })
      .catch(() => { if (active) setError('Could not load students for promotion.'); });
    return () => { active = false; };
  }, [email]);

  async function confirmPromotion(grade: string): Promise<string | null> {
    const studentIds = promoteFor.map((student) => student.id);
    try {
      const res = await promoteStudents(email, { studentIds, grade });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return data?.error || 'Could not promote students.';
      if (!data.promoted) return 'None of the selected students could be promoted. Check that they are still linked to you.';

      const skipped: string[] = data.skipped ?? [];
      const promotedIds = studentIds.filter((id) => !skipped.includes(id));
      setStudents((current) => current?.map((student) =>
        promotedIds.includes(student.id) ? { ...student, grade } : student,
      ) ?? null);
      setSelected((current) => current.filter((id) => !promotedIds.includes(id)));
      setPromoteFor([]);
      onPromoted(data.promoted, skipped.length);
      return null;
    } catch {
      return 'Failed to promote. Check your connection.';
    }
  }

  const shown = students?.filter((student) => student.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <>
      <View style={styles.promotionBar}>
        <TouchableOpacity style={styles.actionBtn} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to Student Report">
          <Feather name="arrow-left" size={13} color={colors.textMain} />
          <Text style={styles.actionBtnText}>Back to Student Report</Text>
        </TouchableOpacity>
        {selected.length > 0 && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnPrimary]}
            onPress={() => setPromoteFor(students?.filter((student) => selected.includes(student.id)) ?? [])}
            accessibilityRole="button"
          >
            <Text style={[styles.actionBtnText, styles.actionBtnTextPrimary]}>Promote selected ({selected.length})</Text>
          </TouchableOpacity>
        )}
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : !shown ? (
        <ActivityIndicator size="large" color={colors.accentYellow} />
      ) : (
        <>
          <View style={styles.searchContainer}>
            <Feather name="search" size={16} color={colors.textDim} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search student..."
              placeholderTextColor={colors.textDim}
              value={search}
              onChangeText={setSearch}
            />
          </View>
          {shown.length === 0 ? (
            <Text style={styles.emptyText}>{students?.length ? 'No students match your search.' : 'No students linked to you.'}</Text>
          ) : (
            <View style={styles.studentsListCard}>
              {shown.map((student, index) => {
                const checked = selected.includes(student.id);
                return (
                  <View
                    key={student.id}
                    style={[styles.studentRow, index < shown.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderColor }]}
                  >
                    <TouchableOpacity
                      style={styles.actionBtn}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Select ${student.name} for promotion`}
                      accessibilityState={{ checked }}
                      onPress={() => setSelected((current) => current.includes(student.id)
                        ? current.filter((id) => id !== student.id)
                        : [...current, student.id])}
                    >
                      <Feather name={checked ? 'check-square' : 'square'} size={16} color={colors.textMain} />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.studentNameText}>{student.name}</Text>
                      <Text style={styles.studentEmailText}>{student.grade || 'Grade not set'}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => setPromoteFor([student])}
                      accessibilityRole="button"
                      accessibilityLabel={`Promote ${student.name}`}
                    >
                      <Feather name="arrow-up-circle" size={13} color={colors.textMain} />
                      <Text style={styles.actionBtnText}>Promote</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}
      {promoteFor.length > 0 && (
        <TeacherPromoteDialog
          selectedStudents={promoteFor}
          colors={colors}
          onClose={() => setPromoteFor([])}
          onConfirm={confirmPromotion}
        />
      )}
    </>
  );
}
