import { StyleSheet, Platform } from 'react-native';
import { spacing, radius, fonts } from '../../../theme';
import type { AppColors } from '../../../theme';

export const makeStyles = (c: AppColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bgDark },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 36, gap: 14, width: '100%', maxWidth: 1660, alignSelf: 'center' },
  compactContent: { paddingHorizontal: 12, paddingTop: 12 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  toolbarActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  pickerButton: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 12, borderWidth: 1, borderColor: c.borderColor, backgroundColor: c.cardDark, maxWidth: '100%',
  },
  pickerText: { color: c.textMain, fontWeight: '700', fontSize: 13, flexShrink: 1 },

  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    flexGrow: 1, flexBasis: 145, flexDirection: 'row', borderWidth: 1, borderColor: c.borderColor,
    borderRadius: 14, padding: 10, alignItems: 'center', gap: 10,
  },
  statIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, color: c.textHeading },
  statLabel: { fontSize: 12, color: c.textMain, fontWeight: '500' },

  searchRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  searchWrap: {
    flexGrow: 1, flexBasis: 235, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44,
    backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor,
    borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 10,
  },
  searchInput: { flex: 1, minWidth: 0, color: c.textMain, fontSize: 14 },

  tabsScroll: { flexGrow: 0 },
  tabs: { gap: spacing.sm, paddingVertical: 2 },
  tab: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: spacing.md, paddingVertical: 8, minHeight: 42,
    borderRadius: radius.md, borderWidth: 1, borderColor: c.borderColor,
    backgroundColor: c.cardDark,
  },
  tabActive: { backgroundColor: c.accentYellow + '18', borderColor: c.accentYellow },
  tabText: { fontSize: 13, fontWeight: '600', color: c.textMuted },
  tabTextActive: { color: c.accentYellow },
  tabBadge: {
    backgroundColor: c.accentRed, borderRadius: 8, width: 16, height: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  tabBadgeText: { fontSize: 9, fontWeight: '800', color: '#fff' },

  empty: { alignItems: 'center', gap: 12, paddingTop: 40 },
  emptyText: { fontSize: 14, color: c.textDim },

  studentGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  studentCard: {
    backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor,
    borderRadius: 17, padding: 12, gap: 10, position: 'relative',
    shadowColor: '#302117', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  cardBody: { gap: 9, flexGrow: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  cardInfo: { flex: 1, minWidth: 0 },
  identity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  studentName: { fontSize: 16, fontWeight: '800', color: c.textHeading, flexShrink: 1 },
  studentMeta: { fontSize: 13, color: c.textMuted, flexShrink: 1 },
  progressRing: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  progressText: { fontSize: 13, fontWeight: '800', color: c.textHeading, textAlign: 'center' },

  cardStats: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  metrics: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  metric: { flexGrow: 1, flexBasis: 57, gap: 3 },
  metricValueRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  cardStatVal: { fontSize: 13, color: c.textMain, fontWeight: '800' },
  metricLabel: { fontSize: 12, color: c.textMuted },
  lastSeen: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  cardAction: {
    flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    minHeight: 42, paddingHorizontal: 7, paddingVertical: 6, borderWidth: 1, borderRadius: 12, borderColor: c.borderColor,
    backgroundColor: c.cardDark,
  },
  cardActionText: { fontSize: 12, color: c.textMain, fontWeight: '700' },
  progressAction: { backgroundColor: c.tintPeach },
  progressActionText: { color: c.primary },
  removeAction: { minWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  pagination: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' },
  pageControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pageButton: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: c.borderColor, alignItems: 'center', justifyContent: 'center' },
  pageDisabled: { opacity: 0.4 },
  pickerModal: { width: '100%', maxWidth: 420, maxHeight: '80%', borderRadius: 16, padding: 16, backgroundColor: c.cardDark },
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, paddingHorizontal: 10, borderRadius: 8 },

  // Add student button (below header)
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44,
    paddingHorizontal: spacing.md, paddingVertical: 8,
    borderRadius: 12, backgroundColor: '#B84312',
  },
  addBtnText: { fontSize: 14, fontWeight: '700', color: '#fff' },

  // Empty state add button
  emptyAddBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12,
    paddingHorizontal: spacing.xl, paddingVertical: 12,
    borderRadius: radius.md, backgroundColor: c.accentYellow,
  },
  emptyAddBtnText: { fontSize: 14, fontWeight: '700', color: c.onPrimary },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  modalBox: { backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor, borderRadius: radius.xl, padding: spacing.xl, width: '100%', maxWidth: 480 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 17, fontWeight: '700', color: c.textMain },
  modalNote: { fontSize: 13, color: c.textMuted, lineHeight: 20, marginBottom: spacing.md },
  modalTabs: { flexDirection: 'row', gap: 6, marginBottom: 20 },
  modalTab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap',
    gap: 4, minHeight: 44, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1,
  },
  modalTabText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  modalFieldLabel: { fontSize: 12, fontWeight: '600', color: c.textMuted, marginBottom: 4 },
  modalInput: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: c.bgDark, borderWidth: 1, borderColor: c.borderColor,
    borderRadius: radius.md, height: 46, paddingHorizontal: spacing.md,
  },
  modalTextInput: { flex: 1, minWidth: 0, fontSize: 16, color: c.textMain, ...(Platform.OS === 'web' ? { outlineStyle: 'none' as const, fontFamily: fonts.sans } : {}) },
  modalOption: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 10, minHeight: 40, gap: 4, paddingVertical: 8, borderRadius: 10, borderWidth: 1, marginTop: 4,
  },
  modalBtns: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  modalCancelBtn: { flex: 1, height: 46, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderColor, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { fontSize: 14, fontWeight: '600', color: c.textMuted },
  modalSaveBtn: { flex: 1, height: 46, borderRadius: radius.md, backgroundColor: c.accentYellow, alignItems: 'center', justifyContent: 'center' },
  modalSaveText: { fontSize: 14, fontWeight: '700', color: c.onPrimary },
});
