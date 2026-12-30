import React, { useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, RefreshControl, Modal, Pressable } from 'react-native';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuth } from '../../../context/AuthContext';
import { useResponsive } from '../../../hooks/useResponsive';
import { normalizeCurriculum } from '../../../utils/curriculum';
import ScreenLayout from '../../../components/common/ScreenLayout';
import Header from '../../../components/common/Header';

import { makeStyles } from './styles';
import type { AddTab } from './types';
import { studentClassLabel } from './utils/studentDisplay';
import { computeStats, filterStudents } from './utils/studentFilters';
import { STUDENT_FILTERS } from './constants';
import { useStudentsList } from './hooks/useStudentsList';
import { useCreateStudent } from './hooks/useCreateStudent';
import { useLinkStudents } from './hooks/useLinkStudents';
import { useBulkImport } from './hooks/useBulkImport';
import StudentCard from './components/StudentCard';
import StudentStatsRow from './components/StudentStatsRow';
import StudentFilterTabs from './components/StudentFilterTabs';
import AddStudentModal from './components/AddStudentModal';
import CredentialsModal from './components/CredentialsModal';

const PAGE_SIZE = 9;
const GRID_GAP = 14;

export default function TeacherStudentsScreen({ navigation, route }: any) {
  const { colors, isDark } = useTheme();
  const gold = colors.accentYellow;
  const { user } = useAuth();
  const { isMobile } = useResponsive();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [curriculum, setCurriculum] = useState('');
  const [picker, setPicker] = useState<'class' | 'curriculum' | null>(null);
  const [page, setPage] = useState(0);
  const [gridWidth, setGridWidth] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const gridTop = useRef(0);
  const initialTab = route?.params?.initialTab || 'All';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Add student modal
  const [addModal, setAddModal] = useState(false);
  const [addTab,   setAddTab]   = useState<AddTab>('create');

  // Re-apply the requested tab whenever navigation passes a new initialTab — the
  // screen instance can be reused (not remounted) when re-navigating from the
  // dashboard, so a useState initializer alone would only apply on first mount.
  // Adjusted during render (React's documented "adjusting state when a prop
  // changes" pattern) instead of an effect.
  const [prevInitialTab, setPrevInitialTab] = useState(route?.params?.initialTab);
  if (prevInitialTab !== route?.params?.initialTab) {
    setPrevInitialTab(route?.params?.initialTab);
    if (route?.params?.initialTab) {
      setActiveTab(route.params.initialTab);
      setPage(0);
    }
  }

  const {
    students, loading, refreshing, setRefreshing, load,
    fetchedGrades, fetchedCurricula, teacherGrades, allowedGrades, allowedCurricula,
    removingId, handleRemoveStudent,
  } = useStudentsList(user);

  const create  = useCreateStudent(user, load);
  const link    = useLinkStudents(user, load);
  const bulk    = useBulkImport(user, load);

  const closeAddModal = () => setAddModal(false);
  const reloadLinkable = () => link.loadLinkableStudents(allowedGrades, teacherGrades);

  function openAddModal(tab: AddTab = 'create') {
    // Default to the teacher's first taught grade/curriculum so the preselected
    // values are always valid (allowed) options.
    const firstGrade = fetchedGrades[0] || user?.teaches?.[0]?.grade || user?.grade || 'Grade 3';
    const firstCurr  = fetchedCurricula[0] || user?.teaches?.[0]?.curriculum || user?.curriculum || 'IB PYP';
    setAddTab(tab);
    create.resetCreateForm(firstGrade, firstCurr);
    link.setLinkEmail(''); link.setLinkError('');
    link.setLinkSearch(''); link.setSelectedStudents([]);
    bulk.setBulkResults(null); bulk.setBulkSummary(null); bulk.setBulkError('');
    bulk.setBulkGrade(firstGrade);
    bulk.setBulkCurriculum(firstCurr);
    reloadLinkable();
    setAddModal(true);
  }

  const todayISO = new Date().toISOString().split('T')[0];
  const classes = [...new Set(students.map(studentClassLabel))].filter(label => label !== 'Class unavailable')
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const classStudents = selectedClass && classes.includes(selectedClass)
    ? students.filter(student => studentClassLabel(student) === selectedClass) : students;
  const curricula = [...new Set(students.map(student => normalizeCurriculum(student.curriculum)).filter(Boolean))] as string[];
  const filtered = filterStudents(classStudents, search, activeTab, todayISO)
    .filter(student => !curriculum || normalizeCurriculum(student.curriculum) === curriculum);
  const stats = computeStats(classStudents, todayISO);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  if (page !== currentPage) setPage(currentPage);
  const start = currentPage * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);
  const columns = gridWidth >= 1080 ? 3 : gridWidth >= 690 ? 2 : 1;
  const cardWidth = columns === 1 ? '100%' : (gridWidth - GRID_GAP * (columns - 1)) / columns;

  function setQuery(value: string) { setSearch(value); setPage(0); }

  function changePage(next: number) {
    setPage(next);
    scrollRef.current?.scrollTo({ y: gridTop.current, animated: false });
  }

  function renderPicker(type: 'class' | 'curriculum', label: string, icon: 'layers' | 'book-open') {
    return (
      <TouchableOpacity style={styles.pickerButton} onPress={() => setPicker(type)} accessibilityRole="button"
        accessibilityLabel={`Choose ${type}, ${label}`} accessibilityState={{ expanded: picker === type }}>
        <Feather name={icon} size={16} color={colors.textMuted} />
        <Text style={styles.pickerText}>{label}</Text>
        <Feather name="chevron-down" size={15} color={colors.textMuted} />
      </TouchableOpacity>
    );
  }

  return (
    <ScreenLayout>
      <View style={styles.screen}>
        <Header
          title="Students"
          subtitle="Manage your class roster and follow each student's learning progress."
          onMenuPress={() => navigation.openDrawer()}
        />
        <ScrollView
          testID="teacher-students-scroll"
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.content, isMobile && styles.compactContent]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.accentYellow} />}
        >
          <View style={styles.toolbar}>
            {renderPicker('class', selectedClass && classes.includes(selectedClass) ? selectedClass : 'All classes', 'layers')}
            <View style={styles.toolbarActions}>
              <TouchableOpacity style={styles.pickerButton} onPress={() => openAddModal('bulk')} accessibilityRole="button">
                <Feather name="upload" size={15} color={colors.textMuted} />
                <Text style={styles.pickerText}>Import Students</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="teacher-students-add-button" style={styles.addBtn} onPress={() => openAddModal()}
                accessibilityRole="button" activeOpacity={0.8}>
                <Feather name="plus" size={18} color="#fff" />
                <Text style={styles.addBtnText}>Add Student</Text>
              </TouchableOpacity>
            </View>
          </View>

          <StudentStatsRow stats={stats} loading={loading && students.length === 0} colors={colors} gold={gold} styles={styles} />

          <View style={styles.searchRow}>
            <View style={styles.searchWrap}>
              <Feather name="search" size={15} color={colors.textDim} />
              <TextInput
                testID="teacher-students-search-input"
                style={styles.searchInput}
                placeholder="Search students by name or email"
                accessibilityLabel="Search students"
                placeholderTextColor={colors.textDim}
                value={search}
                onChangeText={setQuery}
              />
              {search ? (
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear student search" onPress={() => setQuery('')}>
                  <Feather name="x" size={15} color={colors.textDim} />
                </TouchableOpacity>
              ) : null}
            </View>
            {renderPicker('curriculum', curriculum || 'All curricula', 'book-open')}
          </View>

          {/* Filter Tabs */}
          <StudentFilterTabs
            gradeTabs={STUDENT_FILTERS}
            activeTab={activeTab}
            setActiveTab={tab => { setActiveTab(tab); setPage(0); }}
            stats={stats}
            styles={styles}
          />

          {/* Student List */}
          {loading ? (
            <ActivityIndicator color={colors.accentYellow} style={{ marginTop: 40 }} />
          ) : filtered.length === 0 ? (
            <View testID="teacher-students-empty-state" style={styles.empty}>
              <Feather name="users" size={36} color={colors.textDim} />
              <Text style={styles.emptyText}>
                {students.length === 0 ? 'No students yet' : 'No students match'}
              </Text>
              {students.length === 0 && (
                <TouchableOpacity testID="teacher-students-empty-add-button" style={styles.emptyAddBtn} onPress={() => openAddModal()} activeOpacity={0.8}>
                  <Feather name="user-plus" size={14} color={colors.onPrimary} />
                  <Text style={styles.emptyAddBtnText}>Add your first student</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <>
              <View style={[styles.studentGrid, { gap: GRID_GAP }]} onLayout={({ nativeEvent: { layout } }) => {
                gridTop.current = layout.y;
                setGridWidth(layout.width);
              }}>
                {visible.map((s) => (
                  <StudentCard
                    key={s.id}
                    student={s}
                    colors={colors}
                    styles={styles}
                    width={cardWidth}
                    removingId={removingId}
                    onPress={() => navigation.navigate('TeacherProgress', { studentId: s.id })}
                    onMessage={() => navigation.navigate('TeacherMessages', { familyStudentId: s.id })}
                    onAssign={() => navigation.navigate('TeacherAssignments', { assignStudentId: s.id })}
                    onRemove={() => handleRemoveStudent(s.id, reloadLinkable)}
                  />
                ))}
              </View>
              <View style={styles.pagination}>
                <Text style={styles.studentMeta}>Showing {start + 1}–{start + visible.length} of {filtered.length} students</Text>
                {pages > 1 && <View style={styles.pageControls}>
                  <Pressable style={[styles.pageButton, currentPage === 0 && styles.pageDisabled]} accessibilityRole="button"
                    accessibilityLabel="Previous page" disabled={currentPage === 0} onPress={() => changePage(currentPage - 1)}>
                    <Feather name="chevron-left" size={18} color={colors.textMain} />
                  </Pressable>
                  <Text style={styles.pickerText}>Page {currentPage + 1} of {pages}</Text>
                  <Pressable style={[styles.pageButton, currentPage === pages - 1 && styles.pageDisabled]} accessibilityRole="button"
                    accessibilityLabel="Next page" disabled={currentPage === pages - 1} onPress={() => changePage(currentPage + 1)}>
                    <Feather name="chevron-right" size={18} color={colors.textMain} />
                  </Pressable>
                </View>}
              </View>
            </>
          )}
        </ScrollView>
      </View>

      {picker && <Modal transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.pickerModal} accessibilityViewIsModal>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{picker === 'class' ? 'Choose class' : 'Choose curriculum'}</Text>
              <Pressable style={styles.modalClose} accessibilityRole="button" accessibilityLabel="Close filter picker" onPress={() => setPicker(null)}>
                <Feather name="x" size={19} color={colors.textMain} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              {['', ...(picker === 'class' ? classes : curricula)].map(value => {
                const selected = (picker === 'class' ? selectedClass : curriculum) === value;
                return <Pressable key={value} style={[styles.optionRow, selected && styles.tabActive]} accessibilityRole="button"
                  accessibilityState={{ selected }} onPress={() => {
                    if (picker === 'class') {
                      setSelectedClass(value);
                      if (!STUDENT_FILTERS.includes(activeTab)) setActiveTab('All');
                    }
                    else setCurriculum(value);
                    setPage(0);
                    setPicker(null);
                  }}>
                  <Text style={styles.pickerText}>{value || (picker === 'class' ? 'All classes' : 'All curricula')}</Text>
                  {selected && <Feather name="check" size={16} color={colors.primary} />}
                </Pressable>;
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>}

      {/* ── Add Student Modal ── */}
      <AddStudentModal
        visible={addModal}
        onClose={() => { setAddModal(false); bulk.resetBulkState(); }}
        colors={colors}
        gold={gold}
        isDark={isDark}
        styles={styles}
        addTab={addTab}
        onSelectCreateTab={() => { setAddTab('create'); create.setCreateError(''); link.setLinkError(''); }}
        onSelectLinkTab={() => {
          setAddTab('link'); create.setCreateError(''); link.setLinkError('');
          link.setSelectedStudents([]); link.setLinkSearch(''); link.setLinkGradeFilter('All');
          reloadLinkable();
        }}
        onSelectBulkTab={() => {
          setAddTab('bulk'); create.setCreateError(''); link.setLinkError('');
          bulk.setBulkResults(null); bulk.setBulkSummary(null); bulk.setBulkError('');
        }}
        createProps={{
          colors, gold, styles, allowedGrades, allowedCurricula,
          newName: create.newName, setNewName: create.setNewName,
          newEmail: create.newEmail, setNewEmail: create.setNewEmail,
          newPassword: create.newPassword, setNewPassword: create.setNewPassword,
          newGrade: create.newGrade, setNewGrade: create.setNewGrade,
          newCurriculum: create.newCurriculum, setNewCurriculum: create.setNewCurriculum,
          creating: create.creating, createError: create.createError,
          onCancel: closeAddModal,
          onSubmit: () => create.handleCreateStudent(closeAddModal),
        }}
        linkProps={{
          colors, gold, isDark, styles, allowedGrades,
          linkSearch: link.linkSearch, setLinkSearch: link.setLinkSearch,
          linkGradeFilter: link.linkGradeFilter, setLinkGradeFilter: link.setLinkGradeFilter,
          linkableStudents: link.linkableStudents, linkableLoading: link.linkableLoading,
          selectedStudents: link.selectedStudents, toggleSelectedStudent: link.toggleSelectedStudent,
          linkEmail: link.linkEmail, linking: link.linking, linkError: link.linkError,
          onCancel: closeAddModal,
          onSubmit: () => link.handleLinkStudent(closeAddModal),
        }}
        bulkProps={{
          colors, styles, allowedGrades, allowedCurricula,
          bulkGrade: bulk.bulkGrade, setBulkGrade: bulk.setBulkGrade,
          bulkCurriculum: bulk.bulkCurriculum, setBulkCurriculum: bulk.setBulkCurriculum,
          bulkImporting: bulk.bulkImporting, bulkResults: bulk.bulkResults,
          bulkSummary: bulk.bulkSummary, bulkError: bulk.bulkError,
          selectedRows: bulk.selectedRows, toggleRow: bulk.toggleRow,
          fileInputRef: bulk.fileInputRef, previewBulkImport: bulk.previewBulkImport,
          onCommit: () => bulk.commitBulkImport(closeAddModal),
          onPreviewCancel: bulk.resetBulkState,
          downloadTemplate: bulk.downloadTemplate,
          downloadTemplateXlsx: bulk.downloadTemplateXlsx,
        }}
      />

      {/* ── Credentials Modal (shown after creating a new student) ── */}
      <CredentialsModal
        visible={create.credsModal}
        onClose={() => create.setCredsModal(false)}
        colors={colors}
        gold={gold}
        styles={styles}
        credsName={create.credsName}
        credsEmail={create.credsEmail}
        credsPassword={create.credsPassword}
        credsCopiedField={create.credsCopiedField}
        copyCredsField={create.copyCredsField}
        shareCredsToStudent={create.shareCredsToStudent}
        invited={create.credsInvited}
        inviteWarning={create.inviteWarning}
      />

    </ScreenLayout>
  );
}
