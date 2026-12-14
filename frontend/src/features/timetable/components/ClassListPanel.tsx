/**
 * Class Timetables: Programme (IB schools) -> Grade -> Section, with each
 * class's timetable status. Open a class to view, upload, edit or update it.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { ClassList, ClassRow } from '../types';
import { fetchClasses } from '../api';
import { STATUS_LABEL, STATUS_TONE, fmtDateTime } from '../utils';
import { TTBadge, TTButton, TTCard, TTEmpty, TTError, TTIconButton, TTLoading, TTSectionTitle, TTSelect, TTStat, useTTLayout } from '../ui/TimetableUi';

export default function ClassListPanel({ onOpen, onUpload, refreshKey }: { onOpen: (c: ClassRow, mode?: 'view' | 'edit') => void; onUpload: (c?: ClassRow) => void; refreshKey: number }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const [data, setData] = useState<ClassList | null>(null);
  const [error, setError] = useState('');
  const [programme, setProgramme] = useState('');
  const [grade, setGrade] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setData(await fetchClasses()); } catch (e: any) { setError(e.message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch
  useEffect(() => { load(); }, [load, refreshKey]);

  const grades = useMemo(() => [...new Set((data?.classes || []).filter((c) => !programme || c.programme === programme).map((c) => c.grade))], [data, programme]);
  const shown = useMemo(() => (data?.classes || []).filter((c) => (!programme || c.programme === programme) && (!grade || c.grade === grade)), [data, programme, grade]);

  if (error) return <TTError message={error} onRetry={load} />;
  if (!data) return <TTLoading label="Loading classes…" />;
  const count = (s: string) => data.classes.filter((c) => c.status === s).length;

  return (
    <View style={{ gap: 14 }} testID="tt-class-list">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <TTStat icon="layers" value={data.classes.length} label="Classes" />
        <TTStat icon="check-square" value={data.classes.filter((c) => c.live).length} label="Timetables published" tone="success" />
        <TTStat icon="clock" value={data.classes.filter((c) => c.draft).length} label="Drafts" tone="warning" />
        <TTStat icon="alert-circle" value={count('not_created')} label="Without a timetable" tone={count('not_created') ? 'warning' : 'neutral'} />
      </View>
      <TTCard style={{ gap: 12 }}>
        <TTSectionTitle title="Class Timetables" subtitle="Choose the programme, grade and section. Synced against teacher timetables before publishing."
          right={<TTButton icon="upload-cloud" label="Upload class timetable" onPress={() => onUpload()} testID="tt-upload-class" />} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          {data.programmes.length > 0 && (
            <View style={{ flexBasis: 200, flexGrow: isMobile ? 1 : 0 }}>
              <TTSelect label="Programme" value={programme} onChange={(v) => { setProgramme(v); setGrade(''); }}
                options={[{ value: '', label: 'All programmes' }, ...data.programmes.map((p) => ({ value: p, label: `IB ${p}` }))]} testID="tt-programme" />
            </View>
          )}
          <View style={{ flexBasis: 220, flexGrow: isMobile ? 1 : 0 }}>
            <TTSelect label="Grade" value={grade} onChange={setGrade} options={[{ value: '', label: 'All grades' }, ...grades.map((g) => ({ value: g, label: g }))]} testID="tt-grade" />
          </View>
        </View>
        {shown.length === 0 ? (
          <TTEmpty icon="layers" title="No classes yet">Add grades and sections in Academic Structure → Grades & Sections first.</TTEmpty>
        ) : (
          <View>
            {!isMobile && (
              <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle }}>
                {['Class', 'Class teacher', 'Status', 'Lessons', 'Last updated', 'Actions'].map((h, i) => (
                  <Text key={h} style={[{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 13, color: colors.textDim }, COLS[i]]}>{h.toUpperCase()}</Text>
                ))}
              </View>
            )}
            {shown.map((c) => (
              <Pressable key={c.label} onPress={() => onOpen(c, 'view')} accessibilityRole="button" accessibilityLabel={`${c.label}, ${STATUS_LABEL[c.status]}. Open`} testID={`tt-class-row-${c.label}`}
                style={(s: any) => [{ flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'flex-start' : 'center', gap: isMobile ? 6 : 8, padding: 12, borderBottomWidth: 1, borderColor: colors.borderColor }, s.hovered && { backgroundColor: colors.cardHover }]}>
                <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, isMobile ? {} : COLS[0]]}>
                  <Feather name="layers" size={18} color={colors.primary} />
                  <View>
                    <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15.5, color: colors.textHeading }}>{c.label}</Text>
                    <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }}>{[c.programme ? `IB ${c.programme}` : null, `${c.students} student${c.students === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</Text>
                  </View>
                </View>
                <Text style={[{ fontFamily: fonts.sans, color: colors.textMuted }, isMobile ? {} : COLS[1]]}>{c.classTeacher || '—'}</Text>
                <View style={isMobile ? {} : COLS[2]}>
                  <TTBadge tone={STATUS_TONE[c.status] || 'neutral'} label={STATUS_LABEL[c.status]} />
                  {c.scheduled.length > 0 && <Text style={{ fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted, marginTop: 2 }}>New version from {c.scheduled[0].effectiveFrom}</Text>}
                </View>
                <Text style={[{ fontFamily: fonts.sans, color: colors.textMuted }, isMobile ? {} : COLS[3]]}>{c.live ? `${c.lessons} a week` : '—'}</Text>
                <Text style={[{ fontFamily: fonts.sans, fontSize: 14, color: colors.textMuted }, isMobile ? {} : COLS[4]]}>{c.lastUpdated ? fmtDateTime(c.lastUpdated.at) : '—'}</Text>
                <View style={[{ flexDirection: 'row', gap: 6 }, isMobile ? {} : COLS[5]]}>
                  <TTIconButton icon="eye" label={`View ${c.label}`} onPress={() => onOpen(c, 'view')} />
                  <TTIconButton icon="edit-2" label={`Edit ${c.label}`} onPress={() => onOpen(c, 'edit')} />
                  <TTIconButton icon="upload" label={`Upload ${c.label}`} onPress={() => onUpload(c)} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </TTCard>
    </View>
  );
}

const COLS: any[] = [{ flex: 2, minWidth: 180 }, { flex: 1.5, minWidth: 140 }, { flex: 1.5, minWidth: 140 }, { flex: 1, minWidth: 90 }, { flex: 1.5, minWidth: 140 }, { width: 140 }];
