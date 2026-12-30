/**
 * School Admin timetable overview: current state (published / sync / last
 * update), the two separate workflows, tools, real counts and recent activity.
 * Every number comes from the school's data (GET /timetable/manage/overview).
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import type { Overview, TimetableKind } from '../types';
import { DAY_SHORT, STATUS_LABEL, STATUS_TONE, fmtDateTime } from '../utils';
import { TTBadge, TTBanner, TTButton, TTCard, TTStat, TTText, useTTLayout, useTones } from '../ui/TimetableUi';

export type OverviewAction =
  | { type: 'tab'; tab: 'teachers' | 'classes' | 'periods' }
  | { type: 'upload'; kind?: TimetableKind }
  | { type: 'update' }
  | { type: 'templates' }
  | { type: 'history' }
  | { type: 'open'; kind: TimetableKind; teacherId?: string | null; grade?: string | null; section?: string | null };

export default function OverviewPanel({ data, onAction }: { data: Overview; onAction: (a: OverviewAction) => void }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const c = data.counts;
  const days = data.periodSettings.workingDays;
  const dayRange = days && days.length ? `${DAY_SHORT[days[0]]} – ${DAY_SHORT[days[days.length - 1]]}` : 'Not set';
  const syncTone = data.sync.status === 'in_sync' ? 'success' : data.sync.status === 'conflicts' ? 'error' : 'neutral';
  const anyPublished = c.classTimetables.published + c.teacherTimetables.published > 0;

  return (
    <View style={{ gap: 16 }} testID="tt-overview">
      <TTCard style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
        <Strip icon="calendar" title="Current timetable" badge={<TTBadge tone={anyPublished ? 'success' : 'neutral'} icon={anyPublished ? 'check-circle' : undefined} label={anyPublished ? `${c.classTimetables.published} of ${c.classTimetables.total} classes published` : 'Nothing published yet'} />}
          sub={[data.school.academicYear ? `Academic year ${data.school.academicYear}` : null, data.school.curriculum ? `Programme: ${data.school.curriculum}${c.programmes.length ? ` (${c.programmes.join(', ')})` : ''}` : null].filter(Boolean).join('  ·  ') || data.school.name} />
        <Strip icon={data.sync.status === 'conflicts' ? 'alert-triangle' : 'check-circle'} title="Synchronization" tone={syncTone}
          badge={<TTBadge tone={syncTone} label={data.sync.status === 'in_sync' ? 'In sync' : data.sync.status === 'conflicts' ? `${data.sync.errors} to fix` : 'Nothing to check yet'} testID="tt-sync-badge" />}
          sub={data.sync.status === 'in_sync' ? 'Teacher and class timetables are aligned' : data.sync.status === 'conflicts' ? `${data.sync.conflicts} double-bookings, ${data.sync.mismatches} teacher/class mismatches in published timetables` : 'Publish a timetable to start checking'} />
        <Strip icon="clock" title="Last updated" sub={data.lastUpdated ? `${fmtDateTime(data.lastUpdated.at)}\n${data.lastUpdated.label}${data.lastUpdated.by ? ` · by ${data.lastUpdated.by}` : ''}` : 'No timetable yet'} />
      </TTCard>

      {!data.periodSettings.configured && (
        <TTBanner tone="warning" title="Set up Period Settings first" action={<TTButton size="sm" icon="clock" label="Open Period Settings" onPress={() => onAction({ type: 'tab', tab: 'periods' })} />}>
          Templates, uploads and the grid are built from your bell schedule (working days, periods, breaks and lunch).
        </TTBanner>
      )}
      {data.sync.status === 'conflicts' && (
        <TTBanner tone="error" title="Published timetables disagree" testID="tt-sync-issues">
          {data.sync.issues.slice(0, 4).map((i) => `• ${i.message}`).join('\n')}
        </TTBanner>
      )}
      <TTBanner tone="info" title="Teacher and class timetables are managed separately">
        Uploads and edits stay drafts. Before publishing, every change is checked against all published timetables for teacher, room and time clashes and for teacher/class mismatches. Nothing is overwritten silently.
      </TTBanner>

      <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 16 }}>
        <Workflow icon="user" title="Teacher Timetables" body="Upload, create and manage each teacher's own timetable: subjects, classes and rooms."
          stats={`${c.teacherTimetables.published} published · ${c.teacherTimetables.drafts} drafts · ${c.teachers} teachers`}
          cta="Manage teacher timetables" onPress={() => onAction({ type: 'tab', tab: 'teachers' })} testID="tt-card-teachers" />
        <Workflow icon="layers" title="Class Timetables" body="Upload, create and manage class timetables by programme, grade and section."
          stats={`${c.classTimetables.published} published · ${c.classTimetables.drafts} drafts · ${c.classes} classes`}
          cta="Manage class timetables" onPress={() => onAction({ type: 'tab', tab: 'classes' })} testID="tt-card-classes" />
      </View>

      <TTText variant="h2">Timetable tools</TTText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Tool icon="clock" title="Periods" body="Period timings, breaks and working days" onPress={() => onAction({ type: 'tab', tab: 'periods' })} />
        <Tool icon="upload" title="Upload timetable" body="Teacher or class, from the Excel/CSV template" onPress={() => onAction({ type: 'upload' })} />
        <Tool icon="refresh-cw" title="Update timetable" body="Import a new file or edit the current one" onPress={() => onAction({ type: 'update' })} />
        <Tool icon="file-text" title="Download templates" body="Teacher and class templates from your periods" onPress={() => onAction({ type: 'templates' })} />
      </View>

      <TTText variant="h2">Schedule summary</TTText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <TTStat icon="users" value={c.teachers} label="Teachers" sub={`${c.teacherTimetables.published} with their own timetable`} onPress={() => onAction({ type: 'tab', tab: 'teachers' })} />
        <TTStat icon="layers" value={c.classes} label="Classes" sub={`${c.grades} grades · ${c.classTimetables.published} published`} onPress={() => onAction({ type: 'tab', tab: 'classes' })} />
        <TTStat icon="grid" value={c.lessons} label="Lessons a week" sub="Across all published classes" />
        <TTStat icon="calendar" value={days ? days.length : '–'} label="Working days" sub={dayRange} onPress={() => onAction({ type: 'tab', tab: 'periods' })} />
        <TTStat icon="alert-triangle" value={c.teacherTimetables.needsAttention + c.classTimetables.needsAttention} label="Need attention" tone={c.teacherTimetables.needsAttention + c.classTimetables.needsAttention ? 'error' : 'neutral'} sub="Drafts or timetables with problems" />
      </View>

      <TTCard style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="activity" size={18} color={colors.primary} />
          <TTText variant="h3" style={{ flex: 1 }}>Recent timetable activity</TTText>
        </View>
        {data.recent.length === 0 ? <TTText variant="small">No timetables yet. Upload one or start from the Teacher or Class tab.</TTText> : data.recent.map((r) => (
          <Pressable key={r.id} onPress={() => onAction({ type: 'open', kind: r.kind, teacherId: r.teacherId, grade: r.grade, section: r.section })} accessibilityRole="button"
            accessibilityLabel={`${r.label}, ${STATUS_LABEL[r.status as keyof typeof STATUS_LABEL] || r.status}. Open`}
            style={(s: any) => [{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 6, borderTopWidth: 1, borderColor: colors.borderColor, borderRadius: radius.sm }, s.hovered && { backgroundColor: colors.cardHover }]}>
            <Feather name={r.kind === 'class' ? 'layers' : 'user'} size={17} color={colors.primary} />
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15, color: colors.textHeading }}>{r.label}</Text>
              <Text style={{ fontFamily: fonts.sans, fontSize: 13.5, color: colors.textMuted }}>{r.kind === 'class' ? 'Class timetable' : 'Teacher timetable'} · v{r.versionNo}{r.lessons == null ? '' : ` · ${r.lessons} lessons`}{r.source === 'upload' ? ' · uploaded' : r.source === 'restore' ? ' · restored' : ''}</Text>
            </View>
            <Text style={{ fontFamily: fonts.sans, fontSize: 13.5, color: colors.textMuted }}>{fmtDateTime(r.updatedAt)}{r.updatedBy ? ` · ${r.updatedBy}` : ''}</Text>
            <TTBadge tone={STATUS_TONE[r.status] || 'neutral'} label={STATUS_LABEL[r.status as keyof typeof STATUS_LABEL] || r.status} />
          </Pressable>
        ))}
      </TTCard>
    </View>
  );
}

function Strip({ icon, title, sub, badge, tone }: { icon: any; title: string; sub: string; badge?: React.ReactNode; tone?: 'success' | 'error' | 'neutral' }) {
  const { colors } = useTheme();
  const tones = useTones();
  const fg = tone && tone !== 'neutral' ? tones[tone].fg : colors.primary;
  return (
    <View style={{ flexGrow: 1, flexBasis: 260, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: tone && tone !== 'neutral' ? tones[tone].bg : colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={20} color={fg} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 16, color: colors.textHeading }}>{title}</Text>
          {badge}
        </View>
        <Text style={{ fontFamily: fonts.sans, fontSize: 14, color: colors.textMuted, lineHeight: 20 }}>{sub}</Text>
      </View>
    </View>
  );
}

function Workflow({ icon, title, body, stats, cta, onPress, testID }: { icon: any; title: string; body: string; stats: string; cta: string; onPress: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <TTCard testID={testID} style={{ flex: 1, flexDirection: 'row', gap: 16, alignItems: 'center' }}>
      <View style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={32} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <TTText variant="h2">{title}</TTText>
        <TTText variant="small">{body}</TTText>
        <TTText variant="small" color={colors.textHeading}>{stats}</TTText>
        <View style={{ flexDirection: 'row' }}><TTButton label={cta} iconRight="arrow-right" onPress={onPress} /></View>
      </View>
    </TTCard>
  );
}

function Tool({ icon, title, body, onPress }: { icon: any; title: string; body: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`}
      style={(s: any) => [{ flexGrow: 1, flexBasis: 220, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.cardDark }, s.hovered && { borderColor: colors.primary }]}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.sans, fontWeight: '800', fontSize: 15.5, color: colors.textHeading }}>{title}</Text>
        <Text style={{ fontFamily: fonts.sans, fontSize: 13.5, color: colors.textMuted }}>{body}</Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}
