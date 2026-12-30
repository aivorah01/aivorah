import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import Header from '../../../components/common/Header';
import ScreenLayout from '../../../components/common/ScreenLayout';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { useAuth } from '../../../context/AuthContext';
import { useTheme } from '../../../context/ThemeContext';
import { fonts, type AppColors } from '../../../theme';
import { ComposerModal } from './AnnouncementManagerScreen';
import { adminArchiveAnnouncement, adminListAnnouncements, adminPublishAnnouncement, fetchInbox, markSeen } from './services/announcementsApi';
import { MarkdownBody, plainPreview } from './utils/markdown';
import { audienceLabel } from './utils/audience';
import { displayStatus } from './utils/displayStatus';
import { SEVERITY_LABEL, severityColor } from './utils/severity';
import type { Announcement } from './types';

const FILTERS = ['All', 'Unread', 'Important', 'Sent', 'Scheduled', 'Drafts', 'Archived'] as const;
type Filter = typeof FILTERS[number];
const when = (date: string) => new Date(date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const inboxFilters: Filter[] = ['All', 'Unread', 'Important'];
const accent = '#B84312';

export default function TeacherAnnouncementsWorkspace({ navigation, route, legacyComposer }: any) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const email = user?.email || '';
  const canCompose = !!user?.schoolId;
  const mobile = width < 900;
  const requestedTab: Filter = ({ draft: 'Drafts', scheduled: 'Scheduled', published: 'Sent', archived: 'Archived' } as Record<string, Filter>)[route?.params?.statusTab] || 'All';
  const [filter, setFilter] = useState<Filter>(requestedTab);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string | null>(route?.params?.openId || null);
  const [composer, setComposer] = useState<Announcement | 'new' | null>(canCompose && (legacyComposer || route?.params?.openComposer) ? 'new' : null);
  const [inbox, setInbox] = useState<Announcement[]>([]);
  const [outbox, setOutbox] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<{ inbox?: string; outbox?: string }>({});
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    if (!email) return;
    const key = ++request.current;
    setLoading(true);
    const [incoming, outgoing] = await Promise.allSettled([
      fetchInbox(email), canCompose ? adminListAnnouncements(email) : Promise.resolve([]),
    ]);
    if (key !== request.current) return;
    if (incoming.status === 'fulfilled') setInbox(incoming.value.items);
    if (outgoing.status === 'fulfilled') setOutbox(outgoing.value);
    setErrors({
      inbox: incoming.status === 'rejected' ? 'Could not load received announcements.' : undefined,
      outbox: outgoing.status === 'rejected' ? 'Could not load your announcements.' : undefined,
    });
    setLoading(false);
  }, [canCompose, email]);
  useFocusEffect(useCallback(() => { void load(); return () => { request.current += 1; }; }, [load]));
  useEffect(() => {
    if (route?.params?.openId) { setFilter('All'); setActive(route.params.openId); }
  }, [route?.params?.openId]);
  useEffect(() => {
    if (canCompose && route?.params?.openComposer) setComposer('new');
  }, [canCompose, route?.params?.openComposer]);

  const incoming = inboxFilters.includes(filter);
  const source = incoming ? inbox : outbox;
  const selected = source.find(item => item.id === active);
  useEffect(() => {
    if (!incoming || !selected || selected.isSeen || !email) return;
    const id = selected.id;
    void markSeen(id, email).then(() => setInbox(items => items.map(item => item.id === id ? { ...item, isSeen: true } : item)))
      .catch(() => setActionError('Could not mark this announcement as read.'));
  }, [incoming, selected, email]);

  const q = query.trim().toLowerCase();
  const now = new Date();
  const shown = source.filter(item => {
    const state = displayStatus(item, now);
    return (!q || [item.title, item.body, item.createdByName].some(value => value?.toLowerCase().includes(q)))
      && (filter === 'All' || (filter === 'Unread' && !item.isSeen)
        || (filter === 'Important' && item.severity !== 'info')
        || (filter === 'Sent' && ['published', 'expired'].includes(state))
        || (filter === 'Scheduled' && state === 'scheduled')
        || (filter === 'Drafts' && state === 'draft') || (filter === 'Archived' && state === 'archived'));
  });
  async function manage(action: 'publish' | 'archive') {
    if (!selected || incoming || busy) return;
    if (!window.confirm(action === 'publish' ? 'Publish now to the parents of your linked students?' : 'Archive this announcement?')) return;
    setBusy(true); setActionError('');
    try {
      await (action === 'publish' ? adminPublishAnnouncement(email, selected.id) : adminArchiveAnnouncement(email, selected.id));
      setActive(null); setFilter(action === 'publish' ? 'Sent' : 'Archived');
      await load();
    } catch (err) { setActionError(err instanceof Error ? err.message : 'Could not update announcement.'); }
    finally { setBusy(false); }
  }

  const action = (label: string, onPress: () => void, primary = false) => <TouchableOpacity accessibilityRole="button" disabled={busy}
    onPress={onPress} style={[styles.button, primary && styles.primary]}>
    <Text style={[styles.label, primary && styles.white]}>{label}</Text>
  </TouchableOpacity>;
  const loadError = incoming ? errors.inbox : errors.outbox;
  return <ScreenLayout>
    <View style={styles.screen}>
      <Header title="Announcements" subtitle="Read school updates and send announcements to families" onMenuPress={() => navigation?.openDrawer?.()} />
      <View style={styles.page}>
        {(!mobile || !selected) && <View style={styles.top}>
          <View style={styles.filters} accessibilityRole="tablist">
            {FILTERS.filter(value => canCompose || inboxFilters.includes(value)).map(value =>
              <TouchableOpacity key={value} accessibilityRole="tab" accessibilityState={{ selected: value === filter }}
                onPress={() => { setFilter(value); setActive(null); setActionError(''); }} style={[styles.button, value === filter && styles.primary]}>
                <Text style={[styles.label, value === filter && styles.white]}>{value}</Text>
              </TouchableOpacity>)}
          </View>
          {canCompose && action('New Announcement', () => setComposer('new'), true)}
        </View>}
        {!!actionError && <Text accessibilityRole="alert" style={{ color: colors.accentRed }}>{actionError}</Text>}
        <View style={[styles.panels, mobile && styles.stacked]}>
          {(!mobile || !selected) && <View style={[styles.list, mobile && { width: '100%' }]}>
            <View style={styles.search}><Feather name="search" size={17} color={colors.textMuted} />
              <TextInput accessibilityLabel="Search announcements" placeholder="Search announcements" placeholderTextColor={colors.textMuted}
                value={query} onChangeText={setQuery} style={styles.input} />
            </View>
            {loading ? <ActivityIndicator color={accent} /> : loadError ? <View style={styles.empty}><Text accessibilityRole="alert" style={styles.muted}>{loadError}</Text>{action('Retry', () => { void load(); })}</View>
              : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.rows}>
                {!shown.length && <Text style={styles.muted}>{query ? 'No announcements match your search.' : 'No announcements in this view.'}</Text>}
                {shown.map(item => <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === active }}
                  onPress={() => { setActive(item.id); setActionError(''); }} style={[styles.row, active === item.id && styles.selected]}>
                  <View style={styles.icon}><Feather name="volume-2" size={19} color={severityColor(colors, item.severity)} /></View>
                  <View style={styles.description}>
                    <Text style={styles.label} numberOfLines={2}>{item.title}{incoming && !item.isSeen ? ' •' : ''}</Text>
                    <Text style={styles.muted} numberOfLines={1}>{item.createdByName || (incoming ? 'School' : 'You')} · {when(item.startsAt || item.createdAt)}</Text>
                    <Text style={styles.muted} numberOfLines={2}>{plainPreview(item.body)}</Text>
                    {(item.severity !== 'info' || !!item.attachments.length) && <Text style={styles.muted}>{[item.severity !== 'info' ? SEVERITY_LABEL[item.severity] : '', item.attachments.length ? `${item.attachments.length} attachment${item.attachments.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</Text>}
                  </View>
                </TouchableOpacity>)}
              </ScrollView>}
          </View>}
          {(!mobile || selected) && <View style={styles.detail}>
            {mobile && action('Back to Announcements', () => setActive(null))}
            {selected ? <ScrollView contentContainerStyle={styles.detailContent}>
              <View style={styles.top}><View style={styles.icon}><Feather name="volume-2" size={22} color={severityColor(colors, selected.severity)} /></View>
                <Text accessibilityRole="header" style={styles.title}>{selected.title}</Text>
              </View>
              <Text style={styles.muted}>{selected.createdByName || (incoming ? 'School' : 'You')} · {when(selected.startsAt || selected.createdAt)}</Text>
              <View style={styles.filters}>
                <Text style={styles.tag}>{SEVERITY_LABEL[selected.severity]}</Text>
                <Text style={styles.tag}>{incoming ? audienceLabel(selected) : 'Parents of your linked students'}</Text>
              </View>
              <View style={styles.message}><MarkdownBody body={selected.body} colors={colors} /></View>
              {!!selected.attachments.length && <View style={styles.files}>
                <Text style={styles.label}>Attachments</Text>
                {selected.attachments.map(file => <TouchableOpacity key={file.id || file.url} accessibilityRole="link" style={styles.row}
                  onPress={() => Linking.openURL(file.url).catch(() => setActionError('Could not open this attachment.'))}>
                  <Feather name="paperclip" size={16} color={colors.textMuted} /><Text style={[styles.label, styles.description]}>{file.name}</Text><Feather name="download" size={16} color={colors.textMuted} />
                </TouchableOpacity>)}
              </View>}
              {!incoming && selected.status !== 'archived' && <View style={styles.filters}>
                {action('Edit', () => setComposer(selected))}
                {(selected.status === 'draft' || selected.status === 'scheduled') && action('Publish Now', () => { void manage('publish'); }, true)}
                {action('Archive', () => { void manage('archive'); })}
              </View>}
            </ScrollView> : <View style={styles.empty}><Feather name="volume-2" size={26} color={colors.textMuted} /><Text style={styles.muted}>Select an announcement to read it.</Text></View>}
          </View>}
        </View>
      </View>
      {composer && canCompose && <ComposerModal colors={colors} adminEmail={email} schools={[]} editTarget={composer === 'new' ? null : composer}
        isTeacher teacherWorkspace onClose={() => setComposer(null)} onSaved={status => {
          setComposer(null); setActive(null); setFilter(status === 'draft' ? 'Drafts' : status === 'scheduled' ? 'Scheduled' : 'Sent');
          void load();
        }} />}
    </View>
  </ScreenLayout>;
}

function makeStyles(c: AppColors) {
  return StyleSheet.create({
    screen: { flex: 1, minHeight: 0, backgroundColor: c.bgDark },
    page: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1680, alignSelf: 'center', padding: 14, gap: 12 },
    top: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
    filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    button: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: c.borderColor, borderRadius: 10, backgroundColor: c.cardDark },
    primary: { backgroundColor: accent, borderColor: accent },
    white: { color: '#fff' },
    panels: { flexGrow: 1, flexBasis: 0, minHeight: 0, flexDirection: 'row', gap: 12 },
    stacked: { flexDirection: 'column' },
    list: { width: '35%', minWidth: 0, minHeight: 0, borderRadius: 14, backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor, padding: 12, gap: 12 },
    detail: { flex: 1, minWidth: 0, minHeight: 0, padding: 12, gap: 10, borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark, borderRadius: 14 },
    search: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10, minHeight: 42, backgroundColor: c.bgDark, borderWidth: 1, borderColor: c.borderColor, borderRadius: 9 },
    input: { flex: 1, minWidth: 0, color: c.textMain, fontSize: 14 },
    rows: { gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: c.borderColor },
    selected: { backgroundColor: c.tintPeach, borderColor: accent },
    description: { minWidth: 0, flex: 1, gap: 3 },
    icon: { width: 39, height: 39, borderRadius: 11, backgroundColor: c.tintPeach, alignItems: 'center', justifyContent: 'center' },
    empty: { alignItems: 'center', gap: 12, padding: 18 },
    detailContent: { gap: 12, padding: 4 },
    title: { flex: 1, minWidth: 160, fontFamily: fonts.serif, fontSize: 25, fontWeight: '800', color: c.textHeading },
    label: { fontSize: 14, color: c.textMain, fontWeight: '700' },
    muted: { fontSize: 13, lineHeight: 19, color: c.textMuted },
    tag: { color: c.textMain, paddingHorizontal: 8, paddingVertical: 4, fontSize: 13, backgroundColor: c.bgDark, borderRadius: 8 },
    message: { borderTopWidth: 1, borderColor: c.borderColor, paddingTop: 12 },
    files: { gap: 6, padding: 12, borderRadius: 10, backgroundColor: c.bgDark },
  });
}
