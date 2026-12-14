/**
 * Teacher → My Classes: Home Classes (homeroom) and Teaching Classes (other
 * classes where they teach one or more subjects), one card per section with
 * subjects, students, timetable status and the next period. A Teaching Class
 * shows even before any period is scheduled. Open Class goes to ClassDetail.
 */
import React, { useCallback, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, radius } from '../../../theme';
import { fetchTeacherClasses, type TeacherClassCard, type TeacherClassesView } from '../api/classesApi';
import { TT_SCOPE, TTBadge, TTButton, TTEmpty, TTError, TTLoading, TTText, useTTFocusStyles, useTTLayout } from '../../timetable/ui/TimetableUi';

const DAY: Record<string, string> = { MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat', SUN: 'Sun' };

export default function TeacherMyClasses({ navigation }: { navigation: any }) {
  useTTFocusStyles();
  const [data, setData] = useState<TeacherClassesView | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setData(await fetchTeacherClasses()); } catch (e: any) { setError(e?.message || 'Could not load your classes'); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = (c: TeacherClassCard) => navigation?.navigate?.('ClassDetail', {
    grade: c.grade, section: c.section, label: c.label, code: `${c.grade}${c.section}`, classTeacherEmail: c.classTeacherEmail,
  });

  if (error) return <TTError message={error} onRetry={load} />;
  if (!data) return <TTLoading label="Loading your classes…" />;
  return (
    <View style={{ gap: 20 }} {...TT_SCOPE} testID="teacher-my-classes">
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <TTButton variant="secondary" icon="calendar" iconRight="chevron-right" label="My Timetable" onPress={() => navigation?.navigate?.('Timetable')} testID="my-timetable" />
      </View>
      <Section icon="home" title="Home Classes" subtitle="Classes where you are the Class Teacher (homeroom)" count={data.homeClasses.length} tone="home">
        {data.homeClasses.length === 0
          ? <TTText variant="small">You are not a Home Class teacher. Your school admin assigns Home Classes.</TTText>
          : data.homeClasses.map((c) => <ClassCard key={c.label} c={c} onOpen={() => open(c)} />)}
      </Section>
      <Section icon="book-open" title="Teaching Classes" subtitle="Other classes you teach (by subject assignment)" count={data.teachingClasses.length} tone="teaching">
        {data.teachingClasses.length === 0
          ? <TTText variant="small">No other classes assigned. Your school admin adds them under Teachers → Classes &amp; Subjects.</TTText>
          : data.teachingClasses.map((c) => <ClassCard key={c.label} c={c} onOpen={() => open(c)} />)}
      </Section>
      {data.homeClasses.length === 0 && data.teachingClasses.length === 0 && (
        <TTEmpty icon="layers" title="No classes yet">When your school admin makes you a Home Class teacher or assigns you a class and subject, it appears here.</TTEmpty>
      )}
    </View>
  );
}

function Section({ icon, title, subtitle, count, tone, children }: { icon: any; title: string; subtitle: string; count: number; tone: 'home' | 'teaching'; children: React.ReactNode }) {
  const { colors } = useTheme();
  const tint = tone === 'home' ? colors.navActiveBg : colors.tintMint;
  const fg = tone === 'home' ? colors.primary : colors.accentGreen;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name={icon} size={20} color={fg} />
        </View>
        <View style={{ flex: 1 }}>
          <TTText variant="h2">{title}</TTText>
          <TTText variant="small">{subtitle}</TTText>
        </View>
        <View style={{ paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: tint }}>
          <Text style={{ fontFamily: fonts.sans, fontWeight: '800', color: fg }}>{count} {count === 1 ? 'Class' : 'Classes'}</Text>
        </View>
      </View>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  );
}

function ClassCard({ c, onOpen }: { c: TeacherClassCard; onOpen: () => void }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  const home = c.kind === 'home';
  const t = c.timetable;
  const status = t.status === 'active'
    ? { tone: 'success' as const, label: t.periodsPerWeek ? `Timetable: ${t.periodsPerWeek} period${t.periodsPerWeek === 1 ? '' : 's'} / week` : 'Timetable: active' }
    : t.status === 'upcoming' ? { tone: 'info' as const, label: `Timetable from ${t.from}` }
      : { tone: 'info' as const, label: 'No periods scheduled yet' };
  const next = c.nextPeriod;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${c.label}, ${home ? 'Home Class' : 'Teaching Class'}. Open class`} testID={`class-card-${c.label}`}
      style={(s: any) => [{ flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 14, padding: 16, borderRadius: radius.md,
        borderWidth: 1, borderColor: home ? colors.primary + '55' : colors.borderColor, backgroundColor: home ? colors.navActiveBg : colors.cardDark }, s.hovered && { borderColor: colors.primary }]}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', flex: 1 }}>
        <View style={{ width: 56, height: 56, borderRadius: 14, backgroundColor: home ? colors.primary : colors.tintBlue, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name={home ? 'users' : 'book-open'} size={24} color={home ? colors.onPrimary : colors.accentBlue} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: fonts.serif, fontSize: 19, fontWeight: '800', color: colors.textHeading }}>{c.label}</Text>
            {home && <TTBadge tone="warning" icon="award" label="Home Class" />}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <Feather name="users" size={14} color={colors.textMuted} />
            <Text style={{ fontFamily: fonts.sans, color: colors.textMuted }}>{c.studentCount} student{c.studentCount === 1 ? '' : 's'}</Text>
            {c.subjects.map((s) => (
              <View key={s} style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.tintBlue }}>
                <Text style={{ fontFamily: fonts.sans, fontWeight: '700', fontSize: 13, color: colors.accentBlue }}>{s}</Text>
              </View>
            ))}
            {home && c.subjects.length === 0 && <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textDim }}>Homeroom</Text>}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <TTBadge tone={status.tone} icon="calendar" label={status.label} />
            {next && (
              <Text style={{ fontFamily: fonts.sans, fontSize: 13.5, color: colors.textMuted }}>
                Next: {next.isToday ? 'Today' : DAY[next.day] || next.day} {next.periodCode}{next.start ? ` · ${next.start}` : ''}{next.subject ? ` · ${next.subject}` : ''}{next.room ? ` · ${next.room}` : ''}
              </Text>
            )}
          </View>
        </View>
      </View>
      <TTButton variant={home ? 'primary' : 'secondary'} label="Open Class" iconRight="chevron-right" onPress={onOpen} />
    </Pressable>
  );
}
