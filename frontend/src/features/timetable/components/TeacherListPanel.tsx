/**
 * Teacher Timetables: the school's teachers (search, status filter, pages)
 * with their subjects, timetable status and last update. Pick one to view,
 * upload, download its template, edit or update it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { TeacherList, TeacherRow } from '../types';
import { fetchTeachers } from '../api';
import { STATUS_LABEL, STATUS_TONE, fmtDateTime, initials } from '../utils';
import { TTBadge, TTButton, TTCard, TTChip, TTEmpty, TTError, TTField, TTIconButton, TTLoading, TTSectionTitle, TTSelect, TTStat, useTTLayout } from '../ui/TimetableUi';

const FILTERS = [
  { value: 'all', label: 'All statuses' }, { value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' }, { value: 'needs_attention', label: 'Needs attention' },
  { value: 'from_classes', label: 'From class timetables' }, { value: 'not_created', label: 'Not created' },
];

export default function TeacherListPanel({ onOpen, onUpload, refreshKey }: { onOpen: (t: TeacherRow, mode?: 'view' | 'edit') => void; onUpload: (t?: TeacherRow) => void; refreshKey: number }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TeacherList | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 250); return () => clearTimeout(t); }, [search]);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await fetchTeachers({ search: q, status, page, pageSize: 10 })); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [q, status, page]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch when filters change
  useEffect(() => { load(); }, [load, refreshKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <View style={{ gap: 14 }} testID="tt-teacher-list">
      {data && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          <TTStat icon="user" value={data.counts.teachers} label="Teachers" />
          <TTStat icon="check-square" value={data.counts.published} label="Timetables published" tone="success" />
          <TTStat icon="clock" value={data.counts.drafts} label="Drafts" tone="warning" />
          <TTStat icon="alert-triangle" value={data.counts.needsAttention} label="Needs attention" tone={data.counts.needsAttention ? 'error' : 'neutral'} />
        </View>
      )}
      <TTCard style={{ gap: 12 }}>
        <TTSectionTitle title="Teacher Timetables" subtitle="Each teacher's own weekly timetable. Synced against class timetables before publishing."
          right={<TTButton icon="upload-cloud" label="Upload teacher timetable" onPress={() => onUpload()} testID="tt-upload-teacher" />} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <TTField label="Search" value={search} onChangeText={setSearch} placeholder="Teacher name, email or subject" style={{ flexGrow: 1, flexBasis: 260 }} testID="tt-teacher-search" />
          <View style={{ flexBasis: 220, flexGrow: isMobile ? 1 : 0 }}><TTSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={FILTERS} /></View>
        </View>
        {error ? <TTError message={error} onRetry={load} /> : loading && !data ? <TTLoading label="Loading teachers…" /> : !data || data.teachers.length === 0 ? (
          <TTEmpty icon="users" title={q || status !== 'all' ? 'No teacher matches' : 'No teachers yet'}>
            {q || status !== 'all' ? 'Try another name or status.' : 'Add teachers in People → Teachers first; their timetables are managed here.'}
          </TTEmpty>
        ) : (
          <View style={{ opacity: loading ? 0.6 : 1 }}>
            {!isMobile && (
              <View style={{ flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceSubtle }}>
                {['Teacher', 'Subjects', 'Status', 'Last updated', 'Actions'].map((h, i) => (
                  <Text key={h} style={[{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 13, color: colors.textDim }, COLS[i]]}>{h.toUpperCase()}</Text>
                ))}
              </View>
            )}
            {data.teachers.map((t) => <Row key={t.id} t={t} onOpen={onOpen} onUpload={onUpload} />)}
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
              <Text style={{ flex: 1, fontFamily: fonts.sans, color: colors.textMuted }}>
                Showing {(data.page - 1) * data.pageSize + 1}–{Math.min(data.total, data.page * data.pageSize)} of {data.total} teachers
              </Text>
              <TTIconButton icon="chevron-left" label="Previous page" onPress={() => setPage((p) => p - 1)} disabled={page <= 1} />
              <Text style={{ fontFamily: fonts.sans, fontWeight: '700', color: colors.textHeading }}>{page} / {pages}</Text>
              <TTIconButton icon="chevron-right" label="Next page" onPress={() => setPage((p) => p + 1)} disabled={page >= pages} />
            </View>
          </View>
        )}
      </TTCard>
    </View>
  );
}

const COLS: any[] = [{ flex: 2.2, minWidth: 200 }, { flex: 2, minWidth: 160 }, { flex: 1.4, minWidth: 130 }, { flex: 1.6, minWidth: 150 }, { width: 140 }];

function Row({ t, onOpen, onUpload }: { t: TeacherRow; onOpen: (t: TeacherRow, mode?: 'view' | 'edit') => void; onUpload: (t?: TeacherRow) => void }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const who = (
    <View style={[{ flexDirection: 'row', gap: 10, alignItems: 'center' }, isMobile ? {} : COLS[0]]}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.sans, fontWeight: '800', color: colors.navActiveText }}>{initials(t.name)}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15.5, color: colors.textHeading }}>{t.name}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 13.5, color: colors.textMuted }}>{t.email}</Text>
      </View>
    </View>
  );
  const subjects = (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, isMobile ? {} : COLS[1]]}>
      {t.subjects.slice(0, 3).map((s) => <TTChip key={s} label={s} />)}
      {t.subjects.length > 3 && <TTChip label={`+${t.subjects.length - 3}`} />}
      {!t.subjects.length && <Text style={{ fontFamily: fonts.sans, color: colors.textDim }}>—</Text>}
    </View>
  );
  const status = <View style={isMobile ? {} : COLS[2]}><TTBadge tone={STATUS_TONE[t.status] || 'neutral'} label={STATUS_LABEL[t.status]} testID={`tt-teacher-status-${t.id}`} /></View>;
  const updated = (
    <Text style={[{ fontFamily: fonts.sans, fontSize: 14, color: colors.textMuted }, isMobile ? {} : COLS[3]]}>
      {t.lastUpdated ? fmtDateTime(t.lastUpdated.at) : t.status === 'from_classes' ? `${t.lessons} lessons in class timetables` : '—'}
    </Text>
  );
  const actions = (
    <View style={[{ flexDirection: 'row', gap: 6 }, isMobile ? {} : COLS[4]]}>
      <TTIconButton icon="eye" label={`View ${t.name}'s timetable`} onPress={() => onOpen(t, 'view')} testID={`tt-teacher-view-${t.id}`} />
      <TTIconButton icon="edit-2" label={`Edit ${t.name}'s timetable`} onPress={() => onOpen(t, 'edit')} />
      <TTIconButton icon="upload" label={`Upload ${t.name}'s timetable`} onPress={() => onUpload(t)} />
    </View>
  );
  if (isMobile) {
    return (
      <Pressable onPress={() => onOpen(t, 'view')} accessibilityRole="button" accessibilityLabel={`${t.name}, ${STATUS_LABEL[t.status]}`}
        style={{ gap: 8, padding: 12, borderTopWidth: 1, borderColor: colors.borderColor }}>
        {who}{subjects}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>{status}<View style={{ flex: 1 }} />{actions}</View>
        {updated}
      </Pressable>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.borderColor, gap: 8 }}>
      {who}{subjects}{status}{updated}{actions}
    </View>
  );
}

