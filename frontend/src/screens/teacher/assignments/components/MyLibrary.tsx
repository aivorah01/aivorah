/**
 * My Library - every assignment this teacher has created, private to them
 * (aivorah-assignments-service /assignments/library). Tapping a card previews it; Assign sends it again
 * with a new due date to the whole class or one student (e.g. a new joiner);
 * Remove takes it out of the library (the assignments already given stay).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, TextInput, Platform, Alert, Linking } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { fonts, type AppColors } from '../../../../theme';
import { useTheme } from '../../../../context/ThemeContext';
import { themeWorksheetHtml } from '../utils/worksheetTheme';
import DatePicker from '../../../../components/common/DatePicker';
import { SUBJECT_COLORS } from '../constants';
import type { StudentItem } from '../types';
import { fetchMyLibrary, fetchLibraryItem, fetchQuizPreviewHtml, editLibraryTemplate, removeLibraryItem, assignFromLibrary, LibraryItem } from '../services/libraryService';
import { sameGrade, normalizeSubject, TeacherScope } from '../utils/teacherScope';

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Everything a student is asked to do in a saved template, as plain text lines.
function previewLines(content: Record<string, any> | undefined): string[] {
  const list = (value: any): any[] => (Array.isArray(value) ? value : []);
  const lines = [
    ...list(content?.questions),
    ...list(content?.quizQuestions),
    ...list(content?.taskSteps).flatMap(step => [step?.instructions || step?.label, step?.provocation, ...list(step?.problems), ...list(step?.reflectionPrompts)]),
    ...list(content?.interactiveQuiz?.tasks).flatMap(task => list(task?.questions).length ? task.questions : [task?.title]),
  ].map(q => (typeof q === 'string' ? q : q?.question || q?.text || q?.prompt || q?.title));
  return [...new Set(lines.filter((line): line is string => typeof line === 'string' && !!line.trim()))];
}

export function MyLibrary({ active, teacherEmail, students, scope, subject, grade, colors, gold, styles, onAssigned }: {
  active: boolean;
  teacherEmail: string;
  students: StudentItem[];
  scope: TeacherScope;
  subject: string;           // '' = all of the teacher's subjects
  grade: string;             // '' = all of the teacher's grades
  colors: AppColors;
  gold: string;
  styles: any;
  onAssigned: (row: any) => void;
}) {
  const { isDark } = useTheme();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [assigning, setAssigning] = useState<LibraryItem | null>(null);
  const [search, setSearch] = useState('');
  const [subjectSelection, setSubject] = useState('');
  const [gradeSelection, setGrade] = useState('');
  const [gridWidth, setGridWidth] = useState(0);
  const [detail, setDetail] = useState<{ id: string; mode: 'preview' | 'edit'; item?: LibraryItem; html?: string; error?: string } | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setItems(await fetchMyLibrary()); }
    catch (e: any) { setError(e?.message || 'Could not load your library'); }
    finally { setLoading(false); setLoaded(true); }
  }, [teacherEmail]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- (re)load whenever the tab is shown
  useEffect(() => { if (active) load(); }, [active, load]);

  const chosenGrade = Platform.OS === 'web' ? gradeSelection : grade;
  const chosenSubject = Platform.OS === 'web' ? subjectSelection : subject;
  const shown = useMemo(() => items.filter((it) =>
    (!chosenGrade || sameGrade(it.grade, chosenGrade))
    && (!chosenSubject || normalizeSubject(it.subject || '') === normalizeSubject(chosenSubject))
    && [it.title, it.subject, it.grade, it.description, it.chapter].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()))
  ), [items, chosenGrade, chosenSubject, search]);

  async function openDetail(item: LibraryItem, mode: 'preview' | 'edit') {
    setDetail({ id: item.id, mode });
    try {
      const full = await fetchLibraryItem(item.id);
      setTitle(full.title); setNote(full.content?.note ?? '');
      // An interactive quiz is shown as the student sees it; if that can't load, its questions are listed.
      const html = mode === 'preview' ? await fetchQuizPreviewHtml(full.content?.interactiveQuiz) : undefined;
      setDetail(current => current?.id === item.id ? { id: item.id, mode, item: full, html } : current);
    } catch (err) {
      setDetail(current => current?.id === item.id ? { ...current, error: err instanceof Error ? err.message : 'Could not open this template.' } : current);
    }
  }

  async function saveEdit() {
    if (!detail?.item || !title.trim() || working) return;
    setWorking(true);
    try {
      const row = await editLibraryTemplate(detail.id, title, note);
      setItems(prev => prev.map(item => item.id === row.id ? row : item));
      setDetail(null);
    } catch (err) {
      setDetail(current => current && { ...current, error: err instanceof Error ? err.message : 'Could not update the template.' });
    } finally { setWorking(false); }
  }

  const confirmRemove = (it: LibraryItem) => {
    const go = async () => {
      try { await removeLibraryItem(it.id); setItems((prev) => prev.filter((x) => x.id !== it.id)); }
      catch (e: any) { setError(e?.message || 'Could not remove this library item'); }
    };
    const msg = `Remove "${it.title}" from your library? Assignments you already gave stay as they are.`;
    if (Platform.OS === 'web') { if (typeof window !== 'undefined' && window.confirm(msg)) go(); }
    else Alert.alert('Remove from library', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: go }]);
  };

  if (loading && !loaded) return <ActivityIndicator color={gold} style={{ marginTop: 32 }} />;
  if (error && !items.length) {
    return (
      <View style={styles.empty}>
        <Feather name="alert-circle" size={30} color={colors.textDim} />
        <Text style={styles.emptyText}>{error}</Text>
        <TouchableOpacity onPress={load} style={[styles.createBtn, { marginTop: 12, paddingHorizontal: 20 }]} activeOpacity={0.85}>
          <Text style={styles.createBtnText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }
  const columns = gridWidth >= 1440 ? 4 : gridWidth >= 890 ? 3 : gridWidth >= 580 ? 2 : 1;
  const cardWidth = columns === 1 ? '100%' : Math.floor((gridWidth - 14 * (columns - 1)) / columns);
  const action = (label: string, icon: React.ComponentProps<typeof Feather>['name'], onPress: () => void, primary = false, testID?: string) =>
    <TouchableOpacity testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{
      minHeight: 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: primary ? '#B84312' : colors.borderColor,
      backgroundColor: primary ? '#B84312' : colors.cardDark, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center',
    }}>
      <Feather name={icon} size={15} color={primary ? '#fff' : colors.textMain} />
      <Text style={{ fontSize: 13, color: primary ? '#fff' : colors.textMain, fontWeight: '700' }}>{label}</Text>
    </TouchableOpacity>;
  const content = detail?.item?.content;
  const lines = previewLines(content);
  const attachments = [...new Set([...(Array.isArray(content?.documentUrls) ? content.documentUrls : []), content?.documentUrl])]
    .filter((url): url is string => typeof url === 'string' && /^https?:\/\//.test(url));
  const select = (label: string, value: string, setValue: (v: string) => void, options: (string | null)[]) => <select
    aria-label={label} value={value} onChange={e => setValue(e.currentTarget.value)}
    style={{ minHeight: 42, minWidth: 150, maxWidth: '100%', borderRadius: 10, border: `1px solid ${colors.borderColor}`, color: colors.textMain, backgroundColor: colors.cardDark, padding: '6px 9px', fontSize: 14 }}>
    <option value="">All {label.toLowerCase()}s</option>
    {Array.from(new Set(options.filter((value): value is string => !!value))).sort().map(option => <option key={option}>{option}</option>)}
  </select>;
  return (
    <>
      {!!error && <Text style={[styles.errorText, { marginBottom: 8 }]}>{error}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.cardDark }}>
        <View style={{ flexGrow: 1, flexBasis: 245, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Feather name="search" color={colors.textMuted} size={17} />
        <TextInput accessibilityLabel="Search assignments in My Library" placeholder="Search assignments in My Library" placeholderTextColor={colors.textMuted}
          value={search} onChangeText={setSearch} style={{ flex: 1, minHeight: 30, color: colors.textMain, fontSize: 14 }} />
        </View>
        {Platform.OS === 'web' && select('Subject', subjectSelection, setSubject, items.map(item => item.subject))}
        {Platform.OS === 'web' && select('Grade', gradeSelection, setGrade, items.map(item => item.grade))}
      </View>
      <Text accessibilityRole="header" style={{ color: colors.textHeading, fontFamily: fonts.serif, fontSize: 22, fontWeight: '800', marginVertical: 14 }}>
        Saved Assignment Templates ({shown.length})
      </Text>
      {loaded && !shown.length && <View style={styles.empty}><Feather name="archive" size={30} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>{items.length ? 'Nothing matches these filters' : 'Your library is empty'}</Text>
        {!items.length && <Text style={styles.emptyText}>Publish an assignment or save a template from the assignment form.</Text>}
      </View>}
      <View testID="my-library-grid" onLayout={event => setGridWidth(event.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {shown.map((it) => {
          const c = SUBJECT_COLORS[it.subject || ''] || gold;
          return (
            <TouchableOpacity key={it.id} testID="my-library-card" activeOpacity={0.9} accessible={false} onPress={() => void openDetail(it, 'preview')} style={[styles.card, { width: cardWidth, minWidth: 0, flexDirection: 'column', borderRadius: 15, padding: 14, gap: 12 }]}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <View style={{ width: 45, height: 45, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: c + '20' }}>
                  <Feather name={it.type === 'quiz' ? 'check-square' : 'file-text'} color={c} size={22} />
                </View>
                <Text style={[styles.cardTitle, { flex: 1, fontFamily: fonts.serif, fontSize: 18 }]}>{it.title}</Text>
                <TouchableOpacity testID="my-library-remove" onPress={() => confirmRemove(it)} accessibilityRole="button" accessibilityLabel={`Remove ${it.title} from your library`} style={{ padding: 6 }}>
                  <Feather name="trash-2" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {[it.subject, it.grade, it.times_assigned === 0 ? 'Saved draft' : null].filter(Boolean).map((label, index) =>
                  <Text key={index} style={{ color: colors.textMain, backgroundColor: index ? colors.bgDark : c + '20', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, fontSize: 13 }}>{label}</Text>)}
              </View>
              {!!(it.description || it.chapter) && <Text numberOfLines={3} style={{ color: colors.textMuted, lineHeight: 19 }}>{it.description || it.chapter}</Text>}
              <View style={{ marginTop: 'auto', borderTopWidth: 1, borderColor: colors.borderColor, paddingTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {action('Preview', 'eye', () => void openDetail(it, 'preview'))}
                {action('Edit', 'edit-2', () => void openDetail(it, 'edit'))}
                {action('Assign', 'send', () => setAssigning(it), true, 'my-library-assign')}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
      {!!detail && <Modal visible transparent animationType="fade" onRequestClose={() => { if (!working) setDetail(null); }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 14, backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <View style={{ width: '100%', maxWidth: detail.html ? 960 : 640, maxHeight: '90%', ...(detail.html ? { height: '90%' } : {}), backgroundColor: colors.cardDark, borderRadius: 16, padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[styles.cardTitle, { flex: 1 }]}>{detail.mode === 'edit' ? 'Edit template' : detail.item?.title || 'Template preview'}</Text>
              {detail.mode === 'preview' && !!detail.item && action('Assign', 'send', () => { setAssigning(detail.item!); setDetail(null); }, true, 'my-library-preview-assign')}
              {action('Close', 'x', () => { if (!working) setDetail(null); })}
            </View>
            {!!detail.error && <Text accessibilityRole="alert" style={{ color: colors.accentRed }}>{detail.error}</Text>}
            {!detail.item && !detail.error && <ActivityIndicator color={gold} />}
            {!!detail.html && (Platform.OS === 'web'
              ? <iframe title="Quiz preview" srcDoc={themeWorksheetHtml(detail.html, isDark ? 'dark' : 'light')} sandbox="allow-scripts" style={{ flex: 1, minHeight: 0, width: '100%', border: 'none', borderRadius: 10 }} />
              : <WebView source={{ html: themeWorksheetHtml(detail.html, isDark ? 'dark' : 'light') }} originWhitelist={['*']} style={{ flex: 1 }} />)}
            {!!detail.item && !detail.html && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
              {detail.mode === 'edit' ? <>
                <Text style={{ color: colors.textMain, fontWeight: '700' }}>Title</Text>
                <TextInput accessibilityLabel="Template title" value={title} onChangeText={setTitle} maxLength={200} style={{ color: colors.textMain, borderWidth: 1, borderColor: colors.borderColor, padding: 9, borderRadius: 8 }} />
                <Text style={{ color: colors.textMain, fontWeight: '700' }}>Instructions</Text>
                <TextInput accessibilityLabel="Template instructions" value={note} onChangeText={setNote} multiline maxLength={8000} style={{ color: colors.textMain, borderWidth: 1, borderColor: colors.borderColor, padding: 9, minHeight: 90, borderRadius: 8 }} />
              </> : <>
                <Text style={{ color: colors.textMuted }}>{[detail.item.subject, detail.item.grade, detail.item.type].filter(Boolean).join(' · ')}</Text>
                {!!content?.note && <Text style={{ color: colors.textMain }}>{content.note}</Text>}
                {lines.map((body, index) => <Text key={body} style={{ color: colors.textMain }}>{index + 1}. {body}</Text>)}
                {!lines.length && !content?.note && !attachments.length && <Text style={{ color: colors.textMuted }}>This template has no questions or instructions yet.</Text>}
                {attachments.map((url, index) =>
                    <TouchableOpacity key={url} accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => setDetail(current => current && { ...current, error: 'Could not open attachment.' }))}>
                      <Text style={{ color: colors.primary, paddingVertical: 6 }}>Open attachment {index + 1}</Text>
                    </TouchableOpacity>)}
              </>}
            </ScrollView>}
            {detail.mode === 'edit' && !!detail.item && action(working ? 'Saving…' : 'Save changes', 'save', () => void saveEdit(), true)}
          </View>
        </View>
      </Modal>}

      <AssignFromLibraryModal
        item={assigning}
        students={students}
        scope={scope}
        teacherEmail={teacherEmail}
        colors={colors}
        gold={gold}
        onClose={() => setAssigning(null)}
        onAssigned={(row) => { setAssigning(null); onAssigned(row); load(); }}
      />
    </>
  );
}

function AssignFromLibraryModal({ item, students, scope, teacherEmail, colors, gold, onClose, onAssigned }: {
  item: LibraryItem | null;
  students: StudentItem[];
  scope: TeacherScope;
  teacherEmail: string;
  colors: AppColors;
  gold: string;
  onClose: () => void;
  onAssigned: (row: any) => void;
}) {
  const [dueDate, setDueDate] = useState('');
  const [to, setTo] = useState<'all' | 'specific'>('all');
  const [student, setStudent] = useState<StudentItem | null>(null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fresh form for each item opened
  useEffect(() => { setDueDate(''); setTo('all'); setStudent(null); setSearch(''); setError(''); setSaving(false); }, [item?.id]);

  // Students of the item's grade (any of the teacher's grades if it has none).
  const pool = useMemo(() => students.filter((s) => (item?.grade ? sameGrade(s.grade, item.grade) : scope.allows(s.grade, null))), [students, item, scope]);
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (q ? pool.filter((s) => s.name.toLowerCase().includes(q)) : pool).slice(0, 8);
  }, [pool, search]);

  const canAssign = !!item && !!dueDate && (to === 'all' || !!student) && !saving;
  const assign = async () => {
    if (!item || !canAssign) return;
    setSaving(true); setError('');
    const res = await assignFromLibrary(item, { dueDate, studentId: to === 'specific' ? student!.id : null, teacherEmail });
    setSaving(false);
    if (res.ok) onAssigned(res.data);
    else setError(res.error);
  };

  const chip = (on: boolean) => ({ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1.5, borderColor: on ? gold : colors.borderColor, backgroundColor: on ? gold + '20' : 'transparent' });

  return (
    <Modal visible={!!item} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
        <View style={{ width: '100%', maxWidth: 440, backgroundColor: colors.cardDark, borderRadius: 18, borderWidth: 1, borderColor: colors.borderColor, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textMain, flex: 1 }} numberOfLines={2}>Assign “{item?.title}”</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Close"><Feather name="x" size={18} color={colors.textMuted} /></TouchableOpacity>
          </View>
          <Text style={{ fontSize: 12.5, color: colors.textMuted }}>{[item?.subject, item?.grade].filter(Boolean).join(' · ')}</Text>

          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textDim, textTransform: 'uppercase', letterSpacing: 0.5 }}>Due date</Text>
          <View style={{ zIndex: 10 }}>
            <DatePicker value={dueDate} onChange={setDueDate} placeholder="Select a due date" minDate={todayKey()} />
          </View>

          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.textDim, textTransform: 'uppercase', letterSpacing: 0.5 }}>Assign to</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={chip(to === 'all')} onPress={() => { setTo('all'); setStudent(null); }} accessibilityRole="button">
              <Text style={{ fontSize: 13, fontWeight: '700', color: to === 'all' ? gold : colors.textMuted }}>{item?.grade ? `Whole class (${item.grade})` : 'Whole class'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={chip(to === 'specific')} onPress={() => setTo('specific')} accessibilityRole="button">
              <Text style={{ fontSize: 13, fontWeight: '700', color: to === 'specific' ? gold : colors.textMuted }}>One student</Text>
            </TouchableOpacity>
          </View>

          {to === 'specific' && (student ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: gold, borderRadius: 10, padding: 10 }}>
              <Feather name="user" size={14} color={gold} />
              <Text style={{ flex: 1, color: colors.textMain, fontWeight: '700' }}>{student.name}</Text>
              <TouchableOpacity onPress={() => setStudent(null)} accessibilityRole="button" accessibilityLabel="Change student"><Feather name="x" size={14} color={colors.textMuted} /></TouchableOpacity>
            </View>
          ) : (
            <>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search student by name…"
                placeholderTextColor={colors.textDim}
                style={{ borderWidth: 1, borderColor: colors.borderColor, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, color: colors.textMain }}
              />
              <ScrollView style={{ maxHeight: 180 }}>
                {matches.map((s) => (
                  <TouchableOpacity key={s.id} onPress={() => setStudent(s)} style={{ paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.borderColor }} accessibilityRole="button">
                    <Text style={{ color: colors.textMain }}>{s.name} <Text style={{ color: colors.textDim }}>· {s.grade}</Text></Text>
                  </TouchableOpacity>
                ))}
                {!matches.length && <Text style={{ color: colors.textMuted, paddingVertical: 8 }}>No students found{item?.grade ? ` in ${item.grade}` : ''}.</Text>}
              </ScrollView>
            </>
          ))}

          {!!error && <Text style={{ color: colors.accentRed, fontSize: 12.5 }}>{error}</Text>}

          <TouchableOpacity
            testID="my-library-assign-confirm"
            onPress={assign}
            disabled={!canAssign}
            style={{ backgroundColor: canAssign ? gold : gold + '55', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 4 }}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 14.5 }}>Assign</Text>}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
