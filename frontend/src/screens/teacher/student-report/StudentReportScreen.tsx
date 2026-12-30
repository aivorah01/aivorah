/**
 * Teacher Portal > Resources > Student Report, for the current academic year.
 * The class selector lists only the teacher's own classes (Home Class first,
 * then grades → sections they teach). In their home class the teacher can
 * view the full report (all subjects), Download it as PDF and Share it with
 * the student and linked parents; in any class they upload marks and view
 * marks only for their own subject(s). The API (aivorah-attendance-service
 * /reports) enforces all of this; the buttons below just follow its answer.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Modal, Image, useWindowDimensions } from 'react-native';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuth } from '../../../context/AuthContext';
import ScreenLayout from '../../../components/common/ScreenLayout';
import Header from '../../../components/common/Header';
import { useToast } from '../../../components/common/Toast';
import { makeStyles } from './styles';
import { fetchClassReportInfo, fetchReportClasses } from './services/studentReportApi';
import type { ClassReportInfo, ReportClassRef, ReportClasses, ReportStudent } from './services/studentReportApi';
import ClassSelector from './components/ClassSelector';
import UploadMarksModal from './components/UploadMarksModal';
import ViewReportModal from './components/ViewReportModal';
import TeacherPromoteDialog, { type PromotionStudent } from './components/TeacherPromoteDialog';
import { fetchStudentsByTeacher, promoteStudents } from '../students/services/studentsService';
import { useClassWorkspaceRedirect } from '../../../features/classes/hooks/useClassWorkspaceRedirect';
import { downloadReport, shareReport } from './utils/reportActions';
import { downloadLearningReport } from '../../shared/learning-report/learningReport';

const reportStatuses = { ready: 'Ready', draft: 'Draft', no_marks: 'No marks' } as const;
const PAGE_SIZE = 8;

export default function StudentReportScreen({ navigation, route, embedded = false }: any) {
  // Opened from My Classes → a class: start on that class.
  const wanted = route?.params?.grade && typeof route?.params?.section === 'string' ? { grade: String(route.params.grade), section: String(route.params.section) } : null;
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 900;
  const wide = width >= 1370;
  const { user } = useAuth();
  useClassWorkspaceRedirect({ navigation, params: route?.params, email: user?.email, enabled: !embedded && user?.role === 'teacher', tab: 'reports' });
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { showToast, ToastComponent } = useToast();

  const [classes, setClasses] = useState<ReportClasses | null>(null);
  const [classesError, setClassesError] = useState('');
  const [grade, setGrade] = useState<string | null>(null); // null = a Home Class is selected
  const [selected, setSelected] = useState<ReportClassRef | null>(null);
  // The last class loaded, tagged with its grade|section, so a newly picked class shows as loading.
  const [loaded, setLoaded] = useState<{ key: string; info?: ClassReportInfo; error?: string } | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReportStudent['reportStatus']>();
  const [curriculum, setCurriculum] = useState('');
  const [page, setPage] = useState(0);
  const [uploadFor, setUploadFor] = useState<ReportStudent | null>(null);
  const [viewFor, setViewFor] = useState<ReportStudent | null>(null);
  const [shareFor, setShareFor] = useState<ReportStudent | null>(null);
  const [busy, setBusy] = useState(false);
  const [promoteFor, setPromoteFor] = useState<PromotionStudent | null>(null);
  const [rosterRevision, setRosterRevision] = useState(0);

  useEffect(() => {
    let alive = true;
    fetchReportClasses()
      .then((c) => {
        if (!alive) return;
        setClasses(c);
        const homeMatch = wanted && c.homeClasses.find((h) => h.grade === wanted.grade && h.section === wanted.section);
        const taughtMatch = wanted && c.grades.find((g) => g.grade === wanted.grade && g.sections.some((s) => s.section === wanted.section));
        if (homeMatch) {
          setSelected({ grade: homeMatch.grade, section: homeMatch.section });
        } else if (taughtMatch) {
          setGrade(taughtMatch.grade);
          setSelected({ grade: wanted!.grade, section: wanted!.section });
        } else if (embedded && wanted) {
          setSelected(null);
          setClassesError('You do not have report access for this class.');
        } else if (c.homeClasses[0]) {
          setSelected({ grade: c.homeClasses[0].grade, section: c.homeClasses[0].section });
        } else if (c.grades[0]) {
          setGrade(c.grades[0].grade);
          const first = c.grades[0].sections[0];
          if (first) setSelected({ grade: c.grades[0].grade, section: first.section });
        }
      })
      .catch((e) => alive && setClassesError(e?.message || 'Could not load your classes'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when another class is requested
  }, [wanted?.grade, wanted?.section]);

  const selectedKey = selected ? `${selected.grade}|${selected.section}` : '';
  useEffect(() => {
    if (!selected) return;
    let alive = true;
    fetchClassReportInfo(selected)
      .then((i) => { if (alive) setLoaded({ key: selectedKey, info: i }); })
      .catch((e) => { if (alive) setLoaded({ key: selectedKey, error: e?.message || 'Could not load this class' }); });
    return () => { alive = false; };
  }, [selected, selectedKey, rosterRevision]);
  const current = selected && loaded?.key === selectedKey ? loaded : null;
  const info = current?.info ?? null;
  const infoError = current?.error ?? '';
  const infoLoading = !!selected && !current;

  const pickGrade = (g: string) => {
    setGrade(g);
    const sections = classes?.grades.find((x) => x.grade === g)?.sections || [];
    setSelected(sections.length === 1 ? { grade: g, section: sections[0].section } : null);
  };
  const pickHomeClass = (c: ReportClassRef) => { setGrade(null); setSelected(c); };

  const roster = info?.students || [];
  const curricula = Array.from(new Set(roster.flatMap(student => student.curriculum ? [student.curriculum] : []))).sort();
  const hasStatuses = roster.some(student => student.reportStatus);
  const query = search.trim().toLowerCase();
  const shown = roster.filter(student => (
    (!query || [student.name, student.admissionNumber].some(value => value?.toLowerCase().includes(query))) &&
    (!status || student.reportStatus === status) && (!curriculum || student.curriculum === curriculum)
  ));
  const { length: totalShown } = shown;
  const pageIndex = Math.min(page, Math.max(0, Math.ceil(totalShown / PAGE_SIZE) - 1));
  const first = pageIndex * PAGE_SIZE;
  const visible = shown.slice(first, first + PAGE_SIZE);
  const focusedId = route?.params?.studentId as string | undefined;
  const [openedStudent, setOpenedStudent] = useState<string>();
  if (info && focusedId && openedStudent !== focusedId) {
    setOpenedStudent(focusedId);
    const student = roster.find(item => item.id === focusedId);
    if (student) setViewFor(student);
  }

  async function beginPromotion(student: ReportStudent) {
    if (!user?.email || busy) return;
    setBusy(true);
    try {
      const response = await fetchStudentsByTeacher(user.email);
      const linked = response.ok ? await response.json() : null;
      const match: PromotionStudent | undefined = Array.isArray(linked) ? linked.find(item => item.id === student.id) : undefined;
      if (!match) {
        showToast({ title: 'This student is not available for promotion.', type: 'error' });
        return;
      }
      setViewFor(null);
      setPromoteFor(match);
    } catch {
      showToast({ title: 'Could not check promotion eligibility.', type: 'error' });
    } finally { setBusy(false); }
  }

  async function confirmPromotion(grade: string) {
    if (!promoteFor || !user?.email) return 'Student is unavailable.';
    try {
      const response = await promoteStudents(user.email, { studentIds: [promoteFor.id], grade });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.promoted !== 1) return result.error || 'This student could not be promoted.';
      setPromoteFor(null);
      setLoaded(null);
      setRosterRevision(revision => revision + 1);
      showToast({ title: 'Student promoted', subtitle: grade, type: 'success' });
      return null;
    } catch {
      return 'Could not promote this student. Try again.';
    }
  }
  const classRef = useMemo(() => (info ? { grade: info.grade, section: info.section } : null), [info]);

  // Practice tests + follow-up practice (any teacher linked to the student; the server checks).
  const onLearningReport = useCallback(async (s: ReportStudent) => {
    setBusy(true);
    try {
      const name = await downloadLearningReport(s.id);
      showToast({ title: 'Learning report downloaded', subtitle: name, type: 'success' });
    } catch (e: any) {
      showToast({ title: 'Could not download', subtitle: /authoris/i.test(e?.message || '') ? 'You can download learning reports only for students linked to you.' : e?.message, type: 'error' });
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  const onDownload = useCallback(async (s: ReportStudent) => {
    setBusy(true);
    try {
      const name = await downloadReport(s.id);
      showToast({ title: 'Report downloaded', subtitle: name, type: 'success' });
    } catch (e: any) {
      showToast({ title: 'Could not download', subtitle: e?.message, type: 'error' });
    } finally {
      setBusy(false);
    }
  }, [showToast]);

  const confirmShare = useCallback(async () => {
    const s = shareFor;
    if (!s) return;
    setBusy(true);
    try {
      const res = await shareReport(s.id);
      const parents = res.sentTo.filter((r) => r.role === 'parent').length;
      const student = res.sentTo.some((r) => r.role === 'student');
      const to = [student ? s.name : null, parents ? `${parents} linked parent${parents > 1 ? 's' : ''}` : null].filter(Boolean).join(' and ');
      showToast({ title: 'Report shared', subtitle: `Sent to ${to} in Messages`, type: 'success' });
      setShareFor(null);
    } catch (e: any) {
      showToast({ title: 'Could not share', subtitle: e?.message, type: 'error' });
    } finally {
      setBusy(false);
    }
  }, [shareFor, showToast]);

  const noClasses = !!classes && classes.homeClasses.length === 0 && classes.grades.length === 0;

  const body = (
    <>
      {!embedded && <Header title="Student Reports" subtitle="Marks and report cards" onMenuPress={() => navigation?.openDrawer?.()} />}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.reportPage}>
        {!classes && !classesError ? (
          <ActivityIndicator size="large" color={colors.accentYellow} style={{ marginTop: 40 }} />
        ) : classesError ? (
          <View testID="report-error" style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color={colors.accentRed} />
            <Text style={styles.errorText}>{classesError}</Text>
          </View>
        ) : noClasses ? (
          <View testID="report-empty" style={styles.emptyContainer}>
            <Feather name="layers" size={32} color={colors.textDim} style={{ marginBottom: 10 }} />
            <Text style={styles.emptyText}>No classes assigned</Text>
            <Text style={styles.emptyText}>You will see a class here once you are its class teacher or teach it on the timetable.</Text>
          </View>
        ) : (
          <>
            {!embedded && <ClassSelector
              classes={classes!}
              selected={selected}
              grade={grade}
              onPickGrade={pickGrade}
              onPickHomeClass={pickHomeClass}
              onPickSection={value => { setSelected(value); setCurriculum(''); setStatus(undefined); setPage(0); }}
              styles={styles}
              colors={colors}
            />}

            {!selected ? (
              <Text style={styles.roleNote}>Choose a section.</Text>
            ) : infoLoading ? (
              <ActivityIndicator size="large" color={colors.accentYellow} style={{ marginTop: 40 }} />
            ) : infoError ? (
              <View testID="report-class-error" style={styles.errorBox}>
                <Feather name="alert-circle" size={16} color={colors.accentRed} />
                <Text style={styles.errorText}>{infoError}</Text>
              </View>
            ) : info && (
              <>
                <View style={styles.reportBanner}>
                  <Feather name="file-text" size={31} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bannerTitle}>Student Reports</Text>
                    <Text style={styles.roleNote}>{[info.grade, info.section].filter(Boolean).join(' ')} · Academic year {info.academicYear}</Text>
                  </View>
                </View>
                <View style={styles.reportStats}>
                  {[
                    { name: 'Students', count: roster.length, tone: colors.primary },
                    ...(hasStatuses ? [
                      { name: 'Reports ready', count: roster.filter(student => student.reportStatus === 'ready').length, tone: colors.accentGreen },
                      { name: 'Draft reports', count: roster.filter(student => student.reportStatus === 'draft').length, tone: colors.accentBlue },
                    ] : []),
                  ].map(metric => <View key={metric.name} style={[styles.reportStat, { backgroundColor: metric.tone + '15' }]}>
                    <Text style={styles.bannerTitle}>{metric.count}</Text>
                    <Text style={styles.roleNote}>{metric.name}</Text>
                  </View>)}
                </View>
                <Text style={styles.roleNote} testID="report-role-note">
                  {info.isHomeClass
                    ? `Your home class. View, download and share each student's full report${info.mySubjects.length ? `; upload marks for ${info.mySubjects.join(', ')}` : ''}.`
                    : `You teach ${info.mySubjects.join(', ')} here. Upload and view marks for ${info.mySubjects.length > 1 ? 'these subjects' : 'this subject'}.`}
                </Text>
                <View style={styles.actionsBar}>
                  <View style={styles.searchContainer}>
                    <Feather name="search" size={16} color={colors.textDim} style={{ marginRight: 8 }} />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Search students by name or roll number"
                      accessibilityLabel="Search students by name or roll number"
                      placeholderTextColor={colors.textDim}
                      value={search}
                      onChangeText={value => { setSearch(value); setPage(0); }}
                    />
                  </View>
                </View>

                {(hasStatuses || curricula.length > 1) && <View style={styles.reportFilters}>
                  {hasStatuses && [undefined, ...Object.keys(reportStatuses) as Array<keyof typeof reportStatuses>].map(value => (
                    <TouchableOpacity key={value || 'all'} style={[styles.actionBtn, value === status && styles.activeFilter]}
                      accessibilityRole="button" accessibilityState={{ selected: value === status }}
                      onPress={() => { setStatus(value); setPage(0); }}>
                      <Text style={styles.actionBtnText}>{value ? reportStatuses[value] : 'All statuses'}</Text>
                    </TouchableOpacity>
                  ))}
                  {curricula.length > 1 && ['', ...curricula].map(value => (
                    <TouchableOpacity key={value || 'all-curricula'} style={[styles.actionBtn, value === curriculum && styles.activeFilter]}
                      accessibilityRole="button" accessibilityState={{ selected: value === curriculum }}
                      onPress={() => { setCurriculum(value); setPage(0); }}>
                      <Text style={styles.actionBtnText}>{value || 'All curricula'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>}
                {shown.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Feather name="users" size={32} color={colors.textDim} style={{ marginBottom: 10 }} />
                    <Text style={styles.emptyText}>No students found in this class.</Text>
                  </View>
                ) : (
                  <View style={compact ? styles.studentReportCards : styles.studentsListCard}>
                    {wide && <View style={[styles.reportRow, styles.tableHeader]}>
                      <Text style={[styles.sectionLabel, styles.tableStudent]}>Student</Text>
                      <Text style={[styles.sectionLabel, styles.tableStatus]}>Report status</Text>
                      <Text style={[styles.sectionLabel, { marginLeft: 'auto' }]}>Report actions</Text>
                    </View>}
                    {visible.map((s, i) => (
                      <View
                        key={s.id}
                        testID={`report-student-${s.id}`}
                        style={[styles.reportRow, compact ? styles.compactReportRow
                          : i < visible.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.borderColor }]}
                      >
                        <View style={[styles.studentInfoCol, wide && styles.tableStudent, compact && { width: '100%' }]}>
                          {s.photoUrl ? <Image source={{ uri: s.photoUrl }} style={styles.studentAvatar} />
                            : <View style={styles.studentAvatar}><Text style={styles.studentAvatarText}>{s.name.charAt(0).toUpperCase()}</Text></View>}
                          <View style={{ flex: 1 }}>
                            <Text style={styles.studentNameText}>{s.name}</Text>
                            <Text style={styles.roleNote}>{[s.admissionNumber, s.curriculum].filter(Boolean).join(' · ')}</Text>
                            {!wide && !!s.reportStatus && <Text style={styles.roleNote}>
                              {reportStatuses[s.reportStatus]}{s.lastUpdated ? ` · Updated ${new Date(s.lastUpdated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                            </Text>}
                          </View>
                        </View>
                        {wide && <View style={styles.tableStatus}>
                          <Text style={styles.roleNote}>{s.reportStatus ? reportStatuses[s.reportStatus] : 'Unavailable'}</Text>
                          {!!s.lastUpdated && <Text style={styles.roleNote}>{new Date(s.lastUpdated).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>}
                        </View>}
                        <View style={[styles.rowActions, compact && styles.compactReportActions]}>
                          {info.mySubjects.length > 0 && (
                            <TouchableOpacity testID={`upload-${s.id}`} style={styles.actionBtn} onPress={() => setUploadFor(s)} accessibilityRole="button">
                              <Feather name="edit-3" size={13} color={colors.textMain} />
                              <Text style={styles.actionBtnText}>Upload Marks</Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity testID={`view-${s.id}`} style={styles.actionBtn} onPress={() => setViewFor(s)} accessibilityRole="button">
                            <Feather name="eye" size={13} color={colors.textMain} />
                            <Text style={styles.actionBtnText}>View Report</Text>
                          </TouchableOpacity>
                          {info.canDownload && (
                            <TouchableOpacity testID={`download-${s.id}`} style={styles.actionBtn} onPress={() => onDownload(s)} disabled={busy} accessibilityRole="button">
                              <Feather name="download" size={13} color={colors.textMain} />
                              <Text style={styles.actionBtnText}>Download</Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity testID={`learning-${s.id}`} style={styles.actionBtn} onPress={() => onLearningReport(s)} disabled={busy} accessibilityRole="button">
                            <Feather name="trending-up" size={13} color={colors.textMain} />
                            <Text style={styles.actionBtnText}>Learning Report</Text>
                          </TouchableOpacity>
                          {info.canShare && (
                            <TouchableOpacity testID={`share-${s.id}`} style={[styles.actionBtn, styles.actionBtnPrimary]} onPress={() => setShareFor(s)} disabled={busy} accessibilityRole="button">
                              <Feather name="send" size={13} color="#fff" />
                              <Text style={[styles.actionBtnText, styles.actionBtnTextPrimary]}>Share</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>
                )}
                {totalShown > 0 && <View style={styles.reportPager}>
                  <Text style={styles.roleNote}>Showing {first + 1}–{first + visible.length} of {totalShown} students</Text>
                  {totalShown > PAGE_SIZE && <View style={styles.reportFilters}>
                    <TouchableOpacity style={styles.actionBtn} accessibilityRole="button" disabled={pageIndex === 0}
                      accessibilityState={{ disabled: pageIndex === 0 }} onPress={() => setPage(pageIndex - 1)}><Text style={styles.actionBtnText}>Previous</Text></TouchableOpacity>
                    <TouchableOpacity style={styles.actionBtn} accessibilityRole="button" disabled={first + PAGE_SIZE >= totalShown}
                      accessibilityState={{ disabled: first + PAGE_SIZE >= totalShown }} onPress={() => setPage(pageIndex + 1)}><Text style={styles.actionBtnText}>Next</Text></TouchableOpacity>
                  </View>}
                </View>}
              </>
            )}
          </>
        )}
      </ScrollView>

      {classRef && info && (
        <UploadMarksModal
          student={uploadFor}
          classRef={classRef}
          subjects={info.mySubjects}
          onClose={() => setUploadFor(null)}
          onSaved={(msg) => { setUploadFor(null); setRosterRevision(revision => revision + 1); showToast({ title: msg, type: 'success' }); }}
          styles={styles}
          colors={colors}
        />
      )}
      {promoteFor && <TeacherPromoteDialog selectedStudents={[promoteFor]} colors={colors} onClose={() => setPromoteFor(null)} onConfirm={confirmPromotion} />}
      <ViewReportModal
        student={viewFor}
        onClose={() => setViewFor(null)}
        onDownload={onDownload}
        onShare={(s) => setShareFor(s)}
        onPromote={user?.email ? beginPromotion : undefined}
        busy={busy}
        styles={styles}
        colors={colors}
      />
      <Modal visible={!!shareFor} transparent animationType="fade" onRequestClose={() => setShareFor(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxWidth: 420 }]} testID="share-confirm">
            <View style={styles.modalHeader}>
              <Feather name="send" size={18} color={colors.accentYellow} />
              <Text style={styles.modalTitle}>Share report</Text>
            </View>
            <View style={styles.modalBody}>
              <Text style={styles.ratingText}>
                Send {shareFor?.name}&apos;s full report card (PDF) to {shareFor?.name} and their linked parents in Messages?
              </Text>
            </View>
            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.actionBtn} onPress={() => setShareFor(null)} disabled={busy} accessibilityRole="button">
                <Text style={styles.actionBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="share-send" style={[styles.actionBtn, styles.actionBtnPrimary]} onPress={confirmShare} disabled={busy} accessibilityRole="button">
                {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={[styles.actionBtnText, styles.actionBtnTextPrimary]}>Send</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {ToastComponent}
    </>
  );
  return embedded ? <View style={{ flex: 1 }}>{body}</View> : <ScreenLayout>{body}</ScreenLayout>;
}
