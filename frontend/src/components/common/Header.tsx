import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal, Image, Alert, Platform } from 'react-native';
import ActivityIndicator from './AivorahLoader';
import { BrandLockup, BrandWordmark } from './BrandLogo';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useNavigation } from '@react-navigation/native';
import { useResponsive } from '../../hooks/useResponsive';
import { spacing, radius, fonts } from '../../theme';
import type { AppColors } from '../../theme';
import { useTheme } from '../../context/ThemeContext';
import { useNotification } from '../../context/NotificationContext';
import type { NotifItem } from '../../context/notifItem';
import { openNotification } from '../../navigation/openNotification';
import { useAuth } from '../../context/AuthContext';
import SERVER_URL from '../../config/serverUrl';
import PROFILE_SERVER_URL from '../../config/profileServerUrl';
import { getAvatarGradient, getAvatarIcon } from '../../constants/avatarStyles';
import { isAdminEmail } from '../../constants/adminEmails';
import { roleLabel } from '../../constants/roleLabels';
import FontPresetMenu from './FontPresetMenu';
import Icon from './Icon';
import PortalThemeSwitch from './PortalThemeSwitch';

function formatNotifTime(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}h ago`;
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  } catch { return ''; }
}

interface HeaderProps {
  title: string;
  subtitle?: string;
  searchPlaceholder?: string;
  showSearch?: boolean;
  showBack?: boolean;
  onBack?: () => void;
  onMenuPress?: () => void;
  onSearchChange?: (text: string) => void;
  onNotificationPress?: () => void;
  notificationCount?: number;
  mobileNavigationOnly?: boolean;
  /** @deprecated Mobile page titles are compact by default. */
  compactMobileTitle?: boolean;
  /** Lets a screen place its mobile title in its scroll content. */
  renderContent?: (mobileTitle?: React.ReactNode) => React.ReactNode;
  /** Extra header actions, shown before the notification bell (Website Redesign, Phase 4). */
  actions?: React.ReactNode;
}

export default function Header({
  title,
  subtitle,
  searchPlaceholder = 'Search...',
  showSearch = false,
  showBack = false,
  onBack,
  onMenuPress,
  onSearchChange,
  onNotificationPress,
  notificationCount = 0,
  mobileNavigationOnly = false,
  renderContent,
  actions,
}: HeaderProps) {
  const { isMobile, width } = useResponsive();
  const { colors, portal } = useTheme();
  // Redesigned portals (student, teacher) share these nav/header styles.
  const isStudentPortal = !!portal; // student, teacher or parent
  // Website Redesign, Phase 3 (Student Portal only): sun/moon switch in the
  // header; on phones the top row reads Aivorah → actions → switch → menu and
  // the page title sits on its own row below.
  const isStudentRole = !!portal; // every signed-in portal is redesigned (Phases 3–7)
  const studentMobile = isStudentRole && isMobile;
  const narrowNav = studentMobile && width < 400;
  const { user, updateUser, logout } = useAuth();
  const navigation = useNavigation<any>();
  const styles = useMemo(() => makeStyles(colors, isStudentPortal, isStudentRole, studentMobile, narrowNav), [colors, isStudentPortal, isStudentRole, studentMobile, narrowNav]);
  const menuPress = showBack && onMenuPress ? onMenuPress : navigation.toggleDrawer ?? onMenuPress;

  function handleBack() {
    if (onBack) {
      onBack();
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      // Fallback: if no history, go to the default dashboard based on role
      const role = user?.role || 'student';
      const home = role === 'teacher' ? 'TeacherDashboard' : role === 'parent' ? 'ParentDashboard' : 'Dashboard';
      navigation.navigate(home);
    }
  }

  const {
    unreadCount,
    unreadAssignments,
    unreadChallenges,
    unreadEvents,
    unreadAccount = 0,
    latestNotif,
    notificationItems,
    clearUnread,
    clearUnreadAssignments,
    clearUnreadChallenges,
    clearUnreadEvents,
    unreadJoinRequests,
    notificationsV2Active,
    feedStatus,
    hasMore,
    loadingMore,
    loadMore,
    markNotificationRead,
    markAllRead,
  } = useNotification();

  // Resolve screen names based on user role
  const role = user?.role ?? 'student';
  const screenNames = useMemo(() => ({
    assignments: role === 'teacher' ? 'TeacherAssignments' : role === 'parent' ? 'ParentAssignments' : 'Assignments',
    messages:    role === 'teacher' ? 'TeacherMessages'    : role === 'parent' ? 'ParentMessages'    : 'Messages',
    challenges:  role === 'teacher' ? 'TeacherChallenges'  : role === 'parent' ? 'ParentChallenges'  : 'Challenges',
    schedule:    role === 'teacher' ? 'TeacherSchedule'    : role === 'parent' ? 'ParentSchedule'    : 'Schedule',
  }), [role]);

  const [bellVisible, setBellVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  // Informational items (admin account updates) open a full-text detail card instead of a screen.
  const [detailItem, setDetailItem] = useState<NotifItem | null>(null);

const [editingName, setEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Bell count: real-time messages + assignments + challenges (+ school join
  // requests for a school admin, whose bell is otherwise unused).
  const count = unreadCount + unreadAssignments + unreadChallenges + unreadEvents + unreadAccount + unreadJoinRequests;
  const avatarStyle = (user as any)?.avatarStyle;
  const photoUrl = (user as any)?.photoUrl;

  useEffect(() => {
    if (!user?.email || !title) return;
    fetch(`${SERVER_URL}/analytics/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'page_view',
        userEmail: user.email,
        role: user.role,
        source: 'header',
        page: title,
        meta: { subtitle: subtitle || '', platform: Platform.OS },
      }),
    }).catch(() => {});
  }, [title, subtitle, user?.email, user?.role]);

  async function handlePickPhoto() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photo library.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    if (result.canceled || !result.assets?.[0]?.base64) return;
    const asset = result.assets[0];
    setUploadingPhoto(true);
    try {
      const res = await fetch(`${SERVER_URL}/user/upload-photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userEmail: user?.email, base64: asset.base64, mimeType: asset.mimeType ?? 'image/jpeg' }),
      });
      const data = await res.json();
      if (res.ok && data.photoUrl) {
        updateUser({ photoUrl: data.photoUrl } as any);
      } else {
        Alert.alert('Upload failed', data.error ?? 'Try again.');
      }
    } catch {
      Alert.alert('Error', 'Could not upload photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveName() {
    const newName = nameInput.trim();
    if (!newName || !user?.email || savingName) return;
    // Persist to DB FIRST — only declare success (update local state, close
    // the edit UI) once the server has actually confirmed the write. Closing
    // immediately used to let a refresh shortly after saving race the
    // in-flight PATCH: the request would be cancelled by navigation before
    // the server ever received it, so the name silently reverted on the next
    // load with no error shown (see BUGS_AND_FIXES.md Bug #2).
    setSavingName(true);
    try {
      const res = await fetch(`${PROFILE_SERVER_URL}/user/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, name: newName }),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);
      updateUser({ name: newName });
      setEditingName(false);
    } catch {
      Alert.alert('Error', 'Could not save your name. Please try again.');
    } finally {
      setSavingName(false);
    }
  }

  function renderAvatarCircle(size: number) {
    const iconSize = Math.round(size * 0.42);
    const borderRadius = size / 2;
    if (photoUrl) {
      return <Image source={{ uri: photoUrl }} style={{ width: size, height: size, borderRadius }} />;
    }
    if (avatarStyle) {
      return (
        <LinearGradient
          colors={getAvatarGradient(avatarStyle)}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ width: size, height: size, borderRadius, alignItems: 'center', justifyContent: 'center' }}
        >
          <Feather name={getAvatarIcon(avatarStyle) as any} size={iconSize} color="white" />
        </LinearGradient>
      );
    }
    return <Feather name="user" size={iconSize} color={colors.textMuted} />;
  }

  const leftEl = (
        <View style={[styles.left, studentMobile && styles.mobileTitleLeft]}>
          {showBack ? (
            <TouchableOpacity style={styles.menuBtn} onPress={handleBack} accessibilityRole="button" accessibilityLabel="Go back">
              {isStudentRole
                ? <Icon name="arrow-left" size={20} color={colors.textHeading} />
                : <Feather name="arrow-left" size={20} color={colors.textMuted} />}
            </TouchableOpacity>
          ) : isMobile && !isStudentRole && (
            <TouchableOpacity style={styles.menuBtn} onPress={onMenuPress ?? navigation.toggleDrawer} testID="header-menu-button" accessibilityRole="button" accessibilityLabel="Open menu">
              <Feather name="menu" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          )}
          <View style={[{ flexDirection: 'column' }, isStudentRole && { flexShrink: 1, minWidth: 0 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={[styles.title, studentMobile && styles.mobilePageTitle]}>{title}</Text>
              {user?.role && (
                <View style={[
                  styles.roleBadge,
                  user.role === 'teacher' && styles.roleBadgeTeacher,
                  user.role === 'parent' && styles.roleBadgeParent,
                  user.role === 'student' && styles.roleBadgeStudent,
                  (user.role === 'school_admin' || user.role === 'super_admin') && styles.roleBadgeAdmin,
                ]}>
                  <Text style={[
                    styles.roleBadgeText,
                    user.role === 'teacher' && styles.roleBadgeTextTeacher,
                    user.role === 'parent' && styles.roleBadgeTextParent,
                    user.role === 'student' && styles.roleBadgeTextStudent,
                    (user.role === 'school_admin' || user.role === 'super_admin') && styles.roleBadgeTextAdmin,
                  ]}>
                    {isAdminEmail(user.email) ? 'Admin' : roleLabel(user.role)}
                  </Text>
                </View>
              )}
            </View>
            {subtitle ? <Text style={[styles.subtitle, studentMobile && styles.mobilePageSubtitle]}>{subtitle}</Text> : null}
          </View>
        </View>
  );
  const rightEl = (
        <View style={styles.right}>
          {!studentMobile && actions}
          {showSearch && (
            <View style={styles.searchWrapper}>
              <Feather name="search" size={14} color={colors.textMuted} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder={searchPlaceholder}
                placeholderTextColor={colors.textDim}
                onChangeText={onSearchChange}
                returnKeyType="search"
              />
            </View>
          )}

          {/* Font style (Aa) — immediately left of the bell, same button shape */}
          <FontPresetMenu
            colors={colors}
            account={(user as any)?.email || (user as any)?.id}
            buttonStyle={[styles.iconBtn, { borderColor: colors.accentYellow + '50', backgroundColor: colors.accentYellow + '12' }]}
          />

          {/* Bell */}
          <TouchableOpacity
            style={[styles.iconBtn, { borderColor: colors.accentYellow + '50', backgroundColor: colors.accentYellow + '12' }]}
            onPress={() => {
              setBellVisible(prev => !prev);
              onNotificationPress?.();
            }}
            activeOpacity={0.7}
            testID="header-bell-button"
          >
            {isStudentRole
              ? <Icon name="bell" size={19} color={count > 0 ? colors.accentYellow : colors.textHeading} />
              : <Feather name="bell" size={18} color={count > 0 ? colors.accentYellow : colors.accentYellow + 'AA'} />}
            {count > 0 && (
              <View style={styles.notifBadge} testID="header-bell-badge">
                <Text style={styles.notifCount}>{count > 9 ? '9+' : count}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Bell dropdown — Google Classroom style notification center */}
          <Modal visible={bellVisible} transparent animationType="none" onRequestClose={() => setBellVisible(false)}>
            <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setBellVisible(false)}>
              <TouchableOpacity activeOpacity={1} onPress={() => {}}>
                <View style={[styles.dropdown, styles.notifPanel]}>
                  {/* Header */}
                  <View style={[styles.dropdownHeader, { borderBottomColor: colors.accentYellow + '30' }]}>
                    <Text style={[styles.dropdownTitle, { color: colors.accentYellow }]}>Notifications</Text>
                    {count > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          setBellVisible(false);
                          void markAllRead();
                        }}
                        activeOpacity={0.7}
                        style={styles.markAllBtn}
                      >
                        <Text style={[styles.markAllText, { color: colors.accentYellow }]}>Mark all read</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity onPress={() => setBellVisible(false)} activeOpacity={0.7}>
                      <Feather name="x" size={14} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  {feedStatus === 'error' && (
                    <Text style={[styles.notifPreview, { paddingHorizontal: 16, paddingVertical: 6 }]} testID="notif-feed-error">
                      Couldn&apos;t refresh notifications. Showing the latest we have.
                    </Text>
                  )}
                  {feedStatus === 'loading' && count === 0 && notificationItems.length === 0 ? (
                    <View style={styles.noNotifState} testID="notif-loading">
                      <ActivityIndicator size="small" color={colors.accentYellow} />
                    </View>
                  ) : (count > 0 || notificationItems.length > 0) ? (
                    <View style={{ overflowY: 'auto', maxHeight: 400 } as any}>

                      {/* School join requests (school admin) — jump to the review panel */}
                      {unreadJoinRequests > 0 && (
                        <TouchableOpacity
                          style={styles.notifItem}
                          activeOpacity={0.75}
                          onPress={() => {
                            setBellVisible(false);
                            navigation.navigate('SchoolAdminDashboard');
                          }}
                        >
                          <View style={[styles.notifIconWrap, { backgroundColor: colors.accentYellow + '22' }]}>
                            <Feather name="user-plus" size={16} color={colors.accentYellow} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.notifItemTitle} numberOfLines={1}>
                              {unreadJoinRequests === 1 ? '1 school join request' : `${unreadJoinRequests} school join requests`}
                            </Text>
                            <Text style={styles.notifPreview} numberOfLines={1}>Tap to review and approve</Text>
                          </View>
                          <View style={styles.notifUnreadDot} />
                        </TouchableOpacity>
                      )}

                      {/* Single newest-first feed: assignments, challenges, events, messages… */}
                      {notificationItems.map(item => {
                        const isChallenge = item.type === 'challenge';
                        const isEvent = item.type === 'event';
                        const isPortfolio = item.type === 'portfolio';
                        const isTask = item.type === 'task';
                        const isMessage = item.type === 'message';
                        const accent = colors.accentYellow;
                        const iconName = item.type === 'account' ? 'user-check' : item.type === 'timetable' ? 'columns' : item.type === 'announcement' ? 'volume-2' : isMessage ? 'message-square' : isChallenge ? 'award' : isEvent ? 'calendar' : (isPortfolio ? 'image' : isTask ? 'check-circle' : (item.type === 'quiz' ? 'help-circle' : 'check-square'));
                        return (
                        <TouchableOpacity
                          key={item.id}
                          style={[styles.notifItem, item.readAt ? { opacity: 0.6 } : null]}
                          activeOpacity={0.75}
                          testID={`notif-item-${item.id}`}
                          onPress={() => {
                            setBellVisible(false);
                            openNotification(item, {
                              role,
                              navigate: (screen, params) => navigation.navigate(screen, params),
                              actions: { markNotificationRead, clearUnread, clearUnreadAssignments, clearUnreadChallenges, clearUnreadEvents },
                            });
                            if (item.type === 'account') setDetailItem(item);
                          }}
                        >
                          <View style={[styles.notifIconWrap, { backgroundColor: accent + '22' }]}>
                            <Feather
                              name={iconName as any}
                              size={16}
                              color={accent}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.notifItemTitle} numberOfLines={1}>{item.title}</Text>
                            <Text style={styles.notifPreview} numberOfLines={1}>{item.subtitle}</Text>
                            <Text style={styles.notifTime}>{formatNotifTime(item.createdAt)}</Text>
                          </View>
                          {!item.readAt && <View style={styles.notifUnreadDot} testID="notif-unread-dot" />}
                        </TouchableOpacity>
                        );
                      })}

                      {hasMore && (
                        <TouchableOpacity
                          style={[styles.notifItem, { justifyContent: 'center' }]}
                          activeOpacity={0.75}
                          onPress={() => { void loadMore(); }}
                          disabled={loadingMore}
                          testID="notif-load-more"
                        >
                          {loadingMore
                            ? <ActivityIndicator size="small" color={colors.accentYellow} />
                            : <Text style={[styles.notifPreview, { color: colors.accentYellow }]}>Load older notifications</Text>}
                        </TouchableOpacity>
                      )}

                      {/* Fallback when unread messages exist but no preview is available */}
                      {unreadCount > 0 && !notificationItems.some(i => i.type === 'message') && (
                        <TouchableOpacity
                          style={styles.notifItem}
                          activeOpacity={0.75}
                          onPress={() => {
                            setBellVisible(false);
                            void clearUnread();
                            // Deep-link straight into the sender's conversation —
                            // previously just opened the Messages screen's default
                            // (New/conversation-list) view, so tapping a "message
                            // from X" notification never actually landed on X's chat.
                            navigation.navigate(screenNames.messages, latestNotif?.senderEmail ? { openWith: latestNotif.senderEmail } : undefined);
                          }}
                        >
                          <View style={[styles.notifIconWrap, { backgroundColor: colors.accentYellow + '22' }]}>
                            <Feather name="message-square" size={16} color={colors.accentYellow} />
                          </View>
                          <View style={{ flex: 1 }}>
                            {latestNotif ? (
                              <>
                                <Text style={styles.notifItemTitle} numberOfLines={1}>
                                  Message from {latestNotif.senderName}
                                </Text>
                                <Text style={styles.notifPreview} numberOfLines={1}>{latestNotif.preview}</Text>
                                <Text style={styles.notifTime}>{formatNotifTime(latestNotif.createdAt)}</Text>
                              </>
                            ) : (
                              <>
                                <Text style={styles.notifItemTitle}>
                                  {unreadCount === 1 ? '1 unread message' : `${unreadCount} unread messages`}
                                </Text>
                                <Text style={styles.notifPreview}>Tap to open messages</Text>
                              </>
                            )}
                          </View>
                          <View style={styles.notifUnreadDot} />
                        </TouchableOpacity>
                      )}

                      {/* Challenges summary — legacy only, when no per-challenge items are shown above */}
                      {!notificationsV2Active && unreadChallenges > 0 && !notificationItems.some(i => i.type === 'challenge') && (
                        <TouchableOpacity
                          style={styles.notifItem}
                          activeOpacity={0.75}
                          onPress={() => {
                            setBellVisible(false);
                            void clearUnreadChallenges();
                            navigation.navigate(screenNames.challenges, { tab: 'assigned' });
                          }}
                        >
                          <View style={[styles.notifIconWrap, { backgroundColor: colors.accentYellow + '22' }]}>
                            <Feather name="award" size={16} color={colors.accentYellow} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.notifItemTitle}>
                              {unreadChallenges === 1 ? 'New challenge assigned' : `${unreadChallenges} new challenges`}
                            </Text>
                            <Text style={styles.notifPreview}>Tap to view your challenges</Text>
                          </View>
                          <View style={styles.notifUnreadDot} />
                        </TouchableOpacity>
                      )}

                      {/* Assignments count summary (if no individual items) */}
                      {!notificationsV2Active && unreadAssignments > 0 && !notificationItems.some(i => i.type === 'assignment' || i.type === 'quiz') && (
                        <TouchableOpacity
                          style={styles.notifItem}
                          activeOpacity={0.75}
                          onPress={() => {
                            setBellVisible(false);
                            void clearUnreadAssignments();
                            navigation.navigate(screenNames.assignments);
                          }}
                        >
                          <View style={[styles.notifIconWrap, { backgroundColor: colors.accentYellow + '22' }]}>
                            <Feather name="check-square" size={16} color={colors.accentYellow} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.notifItemTitle}>
                              {unreadAssignments === 1 ? 'New assignment' : `${unreadAssignments} new assignments`}
                            </Text>
                            <Text style={styles.notifPreview}>Tap to view your assignments</Text>
                          </View>
                          <View style={styles.notifUnreadDot} />
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    <View style={styles.noNotifState}>
                      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentYellow + '15', borderWidth: 1, borderColor: colors.accentYellow + '30', alignItems: 'center', justifyContent: 'center' }}>
                        <Feather name="bell-off" size={24} color={colors.accentYellow} />
                      </View>
                      <Text style={styles.noNotifText}>You&apos;re all caught up!</Text>
                      <Text style={[styles.notifPreview, { textAlign: 'center', paddingHorizontal: 16 }]}>
                        New assignments and messages will appear here
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>

          {/* Profile avatar button */}
          <TouchableOpacity
            style={[styles.avatar, (photoUrl || avatarStyle) && { backgroundColor: 'transparent', borderColor: 'transparent' }]}
            onPress={() => setProfileVisible(true)}
            activeOpacity={0.7}
            testID="header-profile-button"
          >
            {renderAvatarCircle(narrowNav ? 28 : studentMobile ? 32 : 36)}
          </TouchableOpacity>

          {isStudentRole && <PortalThemeSwitch size={narrowNav ? 'sm' : 'md'} />}
          {studentMobile && (
            <TouchableOpacity style={styles.menuBtn} onPress={menuPress} testID="header-menu-button" accessibilityRole="button" accessibilityLabel="Toggle menu">
              <Icon name="menu" size={24} color={colors.textHeading} />
            </TouchableOpacity>
          )}

          <Modal visible={!!detailItem} transparent animationType="fade" onRequestClose={() => setDetailItem(null)}>
            <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setDetailItem(null)} testID="notif-detail-backdrop">
              <TouchableOpacity activeOpacity={1} style={styles.notifDetailCard} testID="notif-detail">
                <View style={styles.notifDetailHead}>
                  <View style={[styles.notifIconWrap, { backgroundColor: colors.accentYellow + '22' }]}>
                    <Feather name="user-check" size={16} color={colors.accentYellow} />
                  </View>
                  <Text style={styles.notifDetailTitle}>{detailItem?.title}</Text>
                </View>
                <Text style={styles.notifDetailBody}>{detailItem?.subtitle}</Text>
                {!!detailItem && <Text style={styles.notifTime}>{formatNotifTime(detailItem.createdAt)}</Text>}
                <TouchableOpacity style={[styles.notifDetailClose, { backgroundColor: colors.accentYellow }]} onPress={() => setDetailItem(null)} testID="notif-detail-close">
                  <Text style={[styles.notifDetailCloseText, { color: colors.cardDark }]}>Close</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>

          {/* Profile modal — redesigned */}
          <Modal visible={profileVisible} transparent animationType="fade" onRequestClose={() => { setProfileVisible(false); setEditingName(false); }}>
            <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => { setProfileVisible(false); setEditingName(false); }}>
              <TouchableOpacity activeOpacity={1} onPress={() => {}}>
                <View style={styles.profileModal}>

                  {/* Title row */}
                  <View style={styles.profileModalHeader}>
                    <View>
                      <Text style={styles.profileModalTitle}>
                        <Text style={{ color: colors.textMain }}>My </Text>
                        <Text style={{ color: colors.accentYellow }}>Profile</Text>
                      </Text>
                      <Text style={styles.profileModalSub}>Manage your account and preferences</Text>
                    </View>
                    <TouchableOpacity style={styles.profileCloseBtn} onPress={() => { setProfileVisible(false); setEditingName(false); }} activeOpacity={0.7}>
                      <Feather name="x" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  {/* Avatar + name row */}
                  <View style={styles.profileAvatarRow}>
                    <TouchableOpacity style={styles.profileAvatarWrap} onPress={handlePickPhoto} activeOpacity={0.85} disabled={uploadingPhoto} testID="profile-avatar-upload">
                      <View style={styles.profileAvatarRing}>
                        {renderAvatarCircle(80)}
                      </View>
                      <View style={styles.profileCameraBtn}>
                        {uploadingPhoto
                          ? <ActivityIndicator size={12} color={colors.accentYellow} />
                          : <Feather name="camera" size={12} color={colors.accentYellow} />
                        }
                      </View>
                    </TouchableOpacity>
                    <View style={{ gap: 4, flex: 1 }}>
                      {editingName ? (
                        <View style={styles.nameEditRow}>
                          <TextInput
                            style={styles.nameInput}
                            value={nameInput}
                            onChangeText={setNameInput}
                            placeholder="Enter name..."
                            placeholderTextColor={colors.textDim}
                            autoFocus
                            autoCapitalize="words"
                          />
                          <TouchableOpacity onPress={handleSaveName} activeOpacity={0.8} style={styles.nameSaveBtn} testID="header-name-save-button" disabled={savingName}>
                            {savingName ? <ActivityIndicator size="small" color={isStudentRole ? colors.onPrimary : '#0B0B0B'} /> : <Feather name="check" size={14} color={isStudentRole ? colors.onPrimary : '#0B0B0B'} />}
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => setEditingName(false)} activeOpacity={0.8} disabled={savingName}>
                            <Feather name="x" size={14} color={colors.textMuted} />
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <View style={styles.profileNameRow}>
                          <Text style={styles.profileName} numberOfLines={1}>{user?.name}</Text>
                          <TouchableOpacity
                            onPress={() => { setNameInput(user?.name || ''); setEditingName(true); }}
                            activeOpacity={0.7}
                            style={styles.nameEditBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Edit display name"
                            testID="header-name-edit-button"
                          >
                            <Feather name="edit-2" size={13} color={colors.accentYellow} />
                          </TouchableOpacity>
                        </View>
                      )}
                      <Text style={styles.profileRole}>{user?.role}</Text>
                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                        {user?.role === 'student' && user?.grade && (
                          <View style={styles.premiumBadge}>
                            <Text style={styles.premiumBadgeText}>{user.grade}</Text>
                          </View>
                        )}
                        {user?.curriculum && (
                          <View style={styles.premiumBadge}>
                            <Text style={styles.premiumBadgeText}>{user.curriculum}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  {/* Info rows */}
                  <View style={styles.profileInfoCards}>
                    <View style={styles.profileInfoCard}>
                      <Feather name="mail" size={15} color={colors.accentYellow} />
                      <Text style={styles.profileInfoCardText} numberOfLines={1}>{user?.email}</Text>
                    </View>
                    {user?.location && (
                      <View style={styles.profileInfoCard}>
                        <Feather name="map-pin" size={15} color={colors.accentYellow} />
                        <Text style={styles.profileInfoCardText} numberOfLines={1}>{user.location}</Text>
                      </View>
                    )}
                    {user?.school && (
                      <View style={styles.profileInfoCard}>
                        <Feather name="home" size={15} color={colors.accentYellow} />
                        <Text style={styles.profileInfoCardText} numberOfLines={1}>{user.school}</Text>
                      </View>
                    )}
                  </View>

                  {/* Teaching assignments — grades + subjects (teacher only) */}
                  {user?.role === 'teacher' && Array.isArray(user?.teaches) && user.teaches.length > 0 && (
                    <View style={styles.profileTeachSection}>
                      <Text style={styles.profileTeachHeading}>Teaching</Text>
                      <View style={styles.profileTeachCards}>
                        {user.teaches.map((t: any, i: number) => (
                          <View key={i} style={styles.profileTeachCard}>
                            <Text style={styles.profileTeachGrade}>{t.grade}{t.curriculum ? ` · ${t.curriculum}` : ''}</Text>
                            {Array.isArray(t.subjects) && t.subjects.length > 0 ? (
                              <View style={styles.profileTeachChipRow}>
                                {t.subjects.map((sub: string, si: number) => (
                                  <View key={si} style={styles.profileTeachChip}>
                                    <Text style={styles.profileTeachChipText}>{sub}</Text>
                                  </View>
                                ))}
                              </View>
                            ) : (
                              <Text style={styles.profileTeachNoSubjects}>No subjects assigned yet</Text>
                            )}
                          </View>
                        ))}
                      </View>
                    </View>
                  )}


                  {/* Logout */}
                  <TouchableOpacity
                    style={styles.logoutBtn}
                    onPress={() => { setProfileVisible(false); logout(); }}
                    activeOpacity={0.85}
                  >
                    {isStudentRole
                      ? <Icon name="log-out" size={17} color={colors.onPrimary} />
                      : <Feather name="log-out" size={16} color="#0B0B0B" />}
                    <Text style={[styles.logoutBtnText, { color: isStudentRole ? colors.onPrimary : '#0B0B0B' }]}>Log Out</Text>
                  </TouchableOpacity>

                </View>
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>
        </View>
  );

  if (studentMobile) {
    const pageTitle = (
      <View style={[styles.mobilePageHeader, !renderContent && styles.mobilePageHeaderInset]}>
        {leftEl}
      </View>
    );
    return (
      <>
        <View style={styles.mobileWrap}>
          <View style={styles.mobileTop}>
            <BrandLockup height={narrowNav ? 24 : 28}>
              <BrandWordmark style={styles.wordmark} accessibilityRole="header">Aivorah</BrandWordmark>
            </BrandLockup>
            {rightEl}
          </View>
        </View>
        {!renderContent && !mobileNavigationOnly && pageTitle}
        {renderContent?.(mobileNavigationOnly ? undefined : pageTitle)}
      </>
    );
  }
  return (
    <>
      <View style={styles.container}>
        {leftEl}
        {rightEl}
      </View>
      {renderContent?.()}
    </>
  );
}

const makeStyles = (c: AppColors, s = false, st = false, sm = false, narrowNav = false) => StyleSheet.create({
  mobileWrap: { backgroundColor: c.bgDark, borderBottomWidth: 1, borderBottomColor: c.borderColor, paddingHorizontal: narrowNav ? 10 : 16, paddingTop: 10, paddingBottom: 12 },
  mobileTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: narrowNav ? 4 : 8, rowGap: 8 },
  wordmark: {
    fontSize: narrowNav ? 22 : 25, fontWeight: '600', color: c.textHeading, letterSpacing: -0.4,
    fontFamily: Platform.OS === 'web' ? '"Fraunces", Georgia, serif' : undefined,
  },
  container: {
    ...(s ? { minHeight: 76, paddingVertical: 12 } : { height: 64 }),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    backgroundColor: c.bgDark,
    borderBottomWidth: 1,
    borderBottomColor: c.borderColor,
    // Redesigned portals: controls wrap below the title instead of crushing it.
    ...(st ? { flexWrap: 'wrap', rowGap: 10, columnGap: 16 } : null),
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, ...(st ? { flexShrink: 1, flexGrow: 1, flexBasis: 360, minWidth: 0 } : null) },
  mobilePageHeader: { paddingVertical: 10 },
  mobilePageHeaderInset: { paddingHorizontal: 16 },
  mobileTitleLeft: { flexBasis: 'auto', flexGrow: 0 },
  mobilePageTitle: { fontSize: 20, lineHeight: 25, flexShrink: 1 },
  mobilePageSubtitle: { fontSize: 13, lineHeight: 17, marginTop: 2 },
  menuBtn: {
    width: s ? 44 : 36, height: s ? 44 : 36, borderRadius: s ? 12 : radius.sm,
    backgroundColor: sm ? 'transparent' : c.cardDark, alignItems: 'center', justifyContent: 'center',
    borderWidth: sm ? 0 : 1, borderColor: c.borderColor,
  },
  title: st
    ? { fontSize: sm ? 26 : 30, lineHeight: sm ? 31 : 36, fontWeight: '600', color: c.textHeading, letterSpacing: -0.4, fontFamily: fonts.title }
    : s
    ? { fontSize: 28, lineHeight: 34, fontWeight: '700', color: c.textHeading, letterSpacing: -0.2, fontFamily: fonts.title }
    : { fontSize: 18, fontWeight: '700', color: c.textMain, letterSpacing: -0.3 },
  subtitle: s
    ? { fontSize: 16, lineHeight: 24, color: c.textMuted, marginTop: 2, fontFamily: fonts.sub }
    : { fontSize: 12, color: c.textMuted, marginTop: 1 },
  roleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'center',
  },
  roleBadgeTeacher: {
    backgroundColor: c.accentYellow + '18',
    borderColor: c.accentYellow + '40',
  },
  roleBadgeParent: {
    backgroundColor: c.accentRed + '18',
    borderColor: c.accentRed + '40',
  },
  roleBadgeStudent: {
    backgroundColor: c.primary + '18',
    borderColor: c.primary + '40',
  },
  roleBadgeAdmin: {
    backgroundColor: c.accentYellow + '18',
    borderColor: c.accentYellow + '40',
  },
  roleBadgeText: {
    fontSize: s ? 11 : 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  roleBadgeTextTeacher: {
    color: c.accentYellow,
  },
  roleBadgeTextParent: {
    color: c.accentRed,
  },
  roleBadgeTextStudent: {
    color: c.primary,
  },
  roleBadgeTextAdmin: {
    color: c.accentYellow,
  },
  right: { flexDirection: 'row', alignItems: 'center', gap: st ? narrowNav ? 4 : sm ? 6 : 10 : spacing.md, ...(st ? { flexShrink: 0 } : null), ...(sm ? { marginLeft: 'auto' } : null) },
  searchWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor,
    borderRadius: 20, paddingHorizontal: spacing.md, height: 36, width: 180,
  },
  searchIcon: { marginRight: 6 },
  searchInput: { flex: 1, color: c.textMain, fontSize: 13 },
  iconBtn: {
    width: narrowNav ? 32 : st ? 40 : 36, height: narrowNav ? 32 : st ? 40 : 36, borderRadius: st ? 20 : 18,
    backgroundColor: c.cardDark, borderWidth: 1, borderColor: c.borderColor,
    alignItems: 'center', justifyContent: 'center',
  },
  notifBadge: {
    position: 'absolute', top: 4, right: 4,
    minWidth: 16, height: 16, borderRadius: 8,
    backgroundColor: c.accentRed, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 3, borderWidth: 1.5, borderColor: c.cardDark,
  },
  notifCount: { fontSize: 9, fontWeight: '800', color: '#fff' },
  avatar: {
    width: narrowNav ? 32 : 36, height: narrowNav ? 32 : 36, borderRadius: 18,
    backgroundColor: c.accentYellow + '12', borderWidth: 2, borderColor: c.accentYellow + '50',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },

  // Shared dropdown shell
  modalBackdrop: {
    flex: 1, alignItems: 'flex-end', justifyContent: 'flex-start',
    paddingTop: 68, paddingRight: 16,
  },
  dropdown: {
    width: 290, backgroundColor: c.cardDark,
    borderRadius: radius.md, borderWidth: 1, borderColor: s ? c.borderColor : c.accentYellow + '35',
    maxWidth: '92%' as any,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 20, overflow: 'hidden',
  },
  dropdownHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.md, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: c.borderColor,
  },
  dropdownTitle: {
    fontSize: 12, fontWeight: '700', color: c.textDim,
    textTransform: 'uppercase', letterSpacing: 0.5,
  },

  // Bell notif panel
  notifPanel: { width: 340 },
  markAllBtn: { flex: 1, marginLeft: 8 },
  markAllText: { fontSize: 11, fontWeight: '600' },

  // Notification items (Google Classroom style)
  notifItem: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
    paddingHorizontal: spacing.md, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: c.borderColor,
  },
  notifIconWrap: {
    width: 36, height: 36, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1,
  },
  notifItemTitle: { fontSize: 13, fontWeight: '600', color: c.textMain, lineHeight: 18 },
  notifSender: { fontSize: 12, fontWeight: '600', color: c.textMain },
  notifDetailCard: { alignSelf: 'center', marginTop: 120, width: '92%', maxWidth: 440, backgroundColor: c.cardDark, borderRadius: 20, borderWidth: 1, borderColor: c.borderColor, padding: 22, gap: 12 },
  notifDetailHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  notifDetailTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: c.textMain },
  notifDetailBody: { fontSize: 14, lineHeight: 21, color: c.textMuted },
  notifDetailClose: { marginTop: 6, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  notifDetailCloseText: { fontSize: 14, fontWeight: '700' },
  notifPreview: { fontSize: 12, color: c.textMuted, marginTop: 2, lineHeight: 17 },
  notifTime: { fontSize: 10, color: c.textDim, marginTop: 3 },
  notifUnreadDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: c.accentYellow, alignSelf: 'center', flexShrink: 0, marginLeft: 4,
  },
  noNotifState: { alignItems: 'center', padding: spacing.xl, gap: spacing.sm },
  noNotifText: { fontSize: 14, fontWeight: '600', color: c.textMain, marginTop: 4 },

  // Profile modal redesign
  profileModal: {
    width: 340, backgroundColor: c.cardDark,
    borderRadius: 18, borderWidth: 1, borderColor: c.borderColor,
    padding: spacing.lg, gap: spacing.md,
    shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 24, elevation: 20,
  },
  profileModalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
  },
  profileModalTitle: { fontSize: 18, fontWeight: '800' },
  profileModalSub: { fontSize: 11, color: c.textDim, marginTop: 2 },
  profileCloseBtn: {
    width: 28, height: 28, borderRadius: 14,
    borderWidth: 1, borderColor: c.borderColor,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.bgDark,
  },
  profileAvatarRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
  },
  profileAvatarWrap: { position: 'relative', width: 72, height: 72 },
  profileAvatarRing: {
    width: 68, height: 68, borderRadius: 34,
    borderWidth: 2, borderColor: c.accentYellow,
    overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
  },
  profileCameraBtn: {
    position: 'absolute', bottom: 0, right: 0,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: c.cardDark, borderWidth: 1.5, borderColor: c.accentYellow + '60',
    alignItems: 'center', justifyContent: 'center',
  },
  profileName: { fontSize: 16, fontWeight: '800', color: c.textMain, flexShrink: 1 },
  profileRole: { fontSize: 12, color: c.accentYellow, textTransform: 'capitalize' },
  premiumBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 20, backgroundColor: c.bgDark,
    borderWidth: 1, borderColor: c.accentYellow + '40',
  },
  premiumBadgeText: { fontSize: 10, fontWeight: '600', color: c.accentYellow },
  profileInfoCards: { gap: 6 },
  profileInfoCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: c.bgDark, borderRadius: 12,
    borderWidth: 1, borderColor: c.borderColor,
    paddingHorizontal: spacing.md, paddingVertical: 10,
  },
  profileInfoCardText: { fontSize: 12, color: c.textMain, flex: 1 },
  profileTeachSection: { gap: 6 },
  profileTeachHeading: { fontSize: 11, fontWeight: '700', color: c.textDim, textTransform: 'uppercase', letterSpacing: 0.5 },
  profileTeachCards: { gap: 6 },
  profileTeachCard: {
    backgroundColor: c.bgDark, borderRadius: 12,
    borderWidth: 1, borderColor: c.borderColor,
    paddingHorizontal: spacing.md, paddingVertical: 10, gap: 6,
  },
  profileTeachGrade: { fontSize: 12, fontWeight: '700', color: c.textMain },
  profileTeachChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  profileTeachChip: {
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20,
    backgroundColor: c.accentYellow + '18', borderWidth: 1, borderColor: c.accentYellow + '40',
  },
  profileTeachChipText: { fontSize: 10, fontWeight: '600', color: c.accentYellow },
  profileTeachNoSubjects: { fontSize: 11, color: c.textDim, fontStyle: 'italic' },
  profileNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameEditBtn: {
    width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.accentYellow + '18',
  },
  nameEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameInput: {
    flex: 1, height: 40, backgroundColor: c.bgDark,
    borderWidth: 1, borderColor: c.accentYellow + '50', borderRadius: 12,
    paddingHorizontal: spacing.md, fontSize: 13, color: c.textMain,
  },
  nameSaveBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: c.accentYellow, alignItems: 'center', justifyContent: 'center',
  },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 12, borderRadius: st ? 999 : 12, ...(st ? { minHeight: 46 } : null),
    backgroundColor: c.accentYellow,
  },
  logoutBtnText: { fontSize: st ? 15 : 13, fontWeight: '700' },
});
