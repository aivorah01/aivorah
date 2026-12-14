import React from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { Channel } from '../../../../features/channels/api/channelsApi';
import { fmtChannelTime } from '../../../../features/channels/api/channelsApi';
import { pastelBg, pastelText } from '../../../../features/channels/utils/avatar';
import { isGroupIcon } from '../../../../features/channels/utils/icons';
import type { Conversation, ConvoFilter } from '../types';
import { isAivorah } from '../utils/messageFormat';
import ConversationItem from './ConversationItem';

type InboxItem = { key: string; time: number } & ({ kind: 'channel'; data: Channel } | { kind: 'convo'; data: Conversation });

interface Props {
  colors: AppColors;
  styles: any;
  userRole: string;
  compact?: boolean;
  loadingConvos: boolean;
  unifiedInbox: InboxItem[];
  activeConvoEmail: string | null;
  convoFilter: ConvoFilter;
  setConvoFilter: (f: ConvoFilter) => void;
  convoSearch: string;
  setConvoSearch: (s: string) => void;
  showChannels: boolean;
  channels: Channel[];
  totalUnread: number;
  conversations: Conversation[];
  newBtnRef: React.RefObject<any>;
  onNewPress: () => void;
  onOpenChannel: (ch: Channel) => void;
  onOpenConversation: (c: Conversation) => void;
  onAivorahBannerPress: () => void;
  teacherTabs?: { value: 'convo' | 'channel'; onChange: (value: 'convo' | 'channel') => void };
  onNewChat?: () => void;
  onNewGroup?: () => void;
  activeChannelId?: string;
}

export default function ConversationList({
  colors, styles, userRole, compact, loadingConvos, unifiedInbox, activeConvoEmail,
  convoFilter, setConvoFilter, convoSearch, setConvoSearch, showChannels,
  channels, totalUnread, conversations, newBtnRef, onNewPress,
  onOpenChannel, onOpenConversation, onAivorahBannerPress, teacherTabs, onNewChat, onNewGroup, activeChannelId,
}: Props) {
  const newButton = !teacherTabs && userRole !== 'student' && (
    <TouchableOpacity testID="messages-new-button" ref={newBtnRef}
      style={[styles.newBtn, compact && styles.compactNewBtn]} onPress={onNewPress}
      activeOpacity={0.7} accessibilityRole="button">
      <Feather name={compact ? 'plus' : 'edit'} size={compact ? 17 : 13} color={compact ? colors.onPrimary : colors.accentYellow} />
      <Text style={[styles.newBtnText, compact && styles.compactNewBtnText]}>{compact ? 'New Message' : 'New'}</Text>
    </TouchableOpacity>
  );
  const Filters = compact ? View : ScrollView;
  return (
    <View style={[styles.sidebar, compact && styles.sidebarCompact]}>
      {/* Big header */}
      {!compact && !teacherTabs && <View style={styles.sidebarHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="star" size={20} color={colors.accentYellow} />
          <View>
            <Text style={styles.sidebarTitle}>Conversations</Text>
            <Text style={styles.sidebarSubtitle}>Stay connected with Aivorah</Text>
          </View>
        </View>
        {newButton}
      </View>}
      {teacherTabs && <>
        <View accessibilityRole="tablist" style={styles.teacherTabRow}>
          {([['convo', 'Individual Chats', 'user'], ['channel', 'Group Messages', 'users']] as const).map(([key, title, icon]) => {
            const active = teacherTabs.value === key;
            return <TouchableOpacity key={key} accessibilityRole="tab" accessibilityLabel={title}
              accessibilityState={{ selected: active }} onPress={() => teacherTabs.onChange(key)}
              style={[styles.teacherTab, active && styles.teacherPrimary]}>
              <Feather name={icon} size={15} color={active ? '#fff' : colors.textMain} />
              <Text style={[styles.teacherLabel, active && styles.teacherWhite]}>{title}</Text>
            </TouchableOpacity>;
          })}
        </View>
        <View style={styles.teacherTabRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="New Chat" style={[styles.teacherTab, styles.teacherPrimary]} onPress={onNewChat}>
            <Feather name="plus" size={15} color="#fff" /><Text style={[styles.teacherLabel, styles.teacherWhite]}>New Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="New Group" style={styles.teacherTab} onPress={onNewGroup}>
            <Feather name="users" size={15} color={colors.textMain} /><Text style={styles.teacherLabel}>New Group</Text>
          </TouchableOpacity>
        </View>
      </>}

      {/* Search — filters conversations & channels by name, WhatsApp-style. */}
      <View style={styles.convoSearchBar}>
        <Feather name="search" size={14} color={colors.textDim} />
        <TextInput
          testID="messages-search-input"
          style={[styles.convoSearchInput, compact && styles.compactSearchInput]}
          value={convoSearch}
          onChangeText={setConvoSearch}
          placeholder="Search chats and groups…"
          placeholderTextColor={colors.textDim}
        />
        {!!convoSearch && (
          <TouchableOpacity onPress={() => setConvoSearch('')}><Feather name="x" size={14} color={colors.textDim} /></TouchableOpacity>
        )}
      </View>

      {/* Filter tabs — students keep the lean DM tabs; everyone else gets the
          unified inbox tabs (channels merged in). Horizontally scrollable
          so labels never clip on narrower panels. */}
      <Filters
        style={compact ? [styles.filterRowContent, styles.compactFilters] : styles.filterRow}
        {...(!compact ? { horizontal: true, showsHorizontalScrollIndicator: false, contentContainerStyle: styles.filterRowContent, nestedScrollEnabled: true } : {})}
      >
        {(showChannels ? (['all', 'unread', 'staff'] as const) : (['all', 'unread', 'starred'] as const)).map(tab => {
          const chUnread = channels.reduce((n, c) => n + c.unread, 0);
          const count = teacherTabs ? null : tab === 'all' ? conversations.length + channels.length
            : tab === 'unread' ? totalUnread + chUnread
            : tab === 'staff' ? channels.filter(c => c.category === 'staff').length + conversations.filter(c => ['teacher', 'school_admin'].includes(c.otherRole)).length
            : conversations.filter(c => isAivorah(c)).length; // 'starred' tab (student-only path)
          const active = convoFilter === tab;
          const icon = tab === 'all' ? 'message-square' : tab === 'unread' ? 'mail' : tab === 'staff' ? 'users' : 'star';
          return (
            <TouchableOpacity key={tab} testID={`messages-filter-${tab}`} style={[styles.filterTab, active && styles.filterTabActive]} onPress={() => setConvoFilter(tab)} activeOpacity={0.7}>
              <Feather name={icon as any} size={11} color={active ? colors.accentYellow : colors.textDim} />
              <Text style={[styles.filterTabText, compact && styles.compactFilterText, active && styles.filterTabTextActive]}>{tab.charAt(0).toUpperCase() + tab.slice(1)}</Text>
              {!!count && <View style={[styles.filterBadge, active && styles.filterBadgeActive]}><Text style={[styles.filterBadgeText, active && { color: '#0B0B0B' }]}>{count}</Text></View>}
            </TouchableOpacity>
          );
        })}
      </Filters>

      {/* Unified inbox — channels and DMs share one scrollable, recency-
          sorted list (WhatsApp-style), instead of channels being pinned
          above the DM list regardless of which is more recent. */}
      {loadingConvos ? (
        <ActivityIndicator color={colors.accentYellow} style={{ marginTop: 24 }} />
      ) : unifiedInbox.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="message-square" size={32} color={colors.textDim} />
          <Text style={styles.emptyText}>{teacherTabs ? (convoSearch ? 'No conversations match your search' : teacherTabs.value === 'channel' ? 'No group conversations to show' : 'No individual chats to show') : 'No messages yet'}</Text>
          {!teacherTabs && userRole !== 'student' && (
            <Text style={styles.emptySubText}>Tap <Text style={{ color: colors.accentYellow }}>New</Text> to start a conversation</Text>
          )}
          {userRole === 'student' && (
            <Text style={styles.emptySubText}>Messages from your teacher or parent will appear here.</Text>
          )}
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1, minHeight: 0 }}>
          {unifiedInbox.map((item) => item.kind === 'channel' ? (
            <TouchableOpacity key={item.key} accessibilityRole="button" accessibilityState={{ selected: item.data.id === activeChannelId }} style={[styles.chRow, teacherTabs && item.data.id === activeChannelId && styles.teacherSelected]} onPress={() => onOpenChannel(item.data)} activeOpacity={0.75}>
              <View style={[styles.chBadge, { backgroundColor: pastelBg(item.data.name) }]}><Feather name={isGroupIcon(item.data.iconLabel) ? item.data.iconLabel : 'users'} size={18} color={pastelText(item.data.name)} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.chName} numberOfLines={1}>{item.data.name}</Text>
                  <Text style={styles.chTime}>{item.data.lastMessage ? fmtChannelTime(item.data.lastMessage.at) : ''}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                  <Text style={styles.chSub} numberOfLines={1}>{item.data.memberCount} members{item.data.posting === 'staff_only' ? ' · broadcast' : ''}{item.data.lastMessage ? ` · ${item.data.lastMessage.body}` : ''}</Text>
                  {item.data.unread > 0 && <View style={styles.chUnread}><Text style={styles.chUnreadText}>{item.data.unread}</Text></View>}
                </View>
              </View>
            </TouchableOpacity>
          ) : (
            <ConversationItem
              key={item.key}
              item={item.data}
              isActive={activeConvoEmail === item.data.otherEmail}
              colors={colors}
              styles={styles}
              onPress={() => onOpenConversation(item.data)}
            />
          ))}
        </ScrollView>
      )}

      {/* Aivorah bottom banner — opens the existing thread, or starts a
          fresh one if this user has never messaged Aivorah before (the
          banner previously did nothing in that case). */}
      <TouchableOpacity testID="messages-aivorah-banner" style={styles.aivBanner} activeOpacity={0.8} onPress={onAivorahBannerPress}>
        <View style={styles.aivBannerIcon}><Feather name="cpu" size={22} color={colors.accentYellow} /></View>
        <Text style={styles.aivBannerText}>Aivorah is here to <Text style={{ color: colors.accentYellow, fontWeight: '700' }}>support</Text>{'\n'}your child&apos;s learning journey.</Text>
        <Feather name="chevron-right" size={16} color={colors.accentYellow} />
      </TouchableOpacity>
      {compact && newButton}
    </View>
  );
}
