import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { BrandLockup, BrandWordmark } from '../../../../components/common/BrandLogo';
import MicButton from '../../../../components/common/MicButton';
import type { AppColors } from '../../../../theme';
import type { useSupportChat } from '../../../../features/support/useSupportChat';
import type { useSupportTicket } from '../../../../features/support/useSupportTicket';
import type { makeTeacherHelpStyles } from './teacherHelpStyles';

type HelpStyles = ReturnType<typeof makeTeacherHelpStyles>;

export function HelpField({ styles, colors, search, fieldError, multiline, editable, ...input }: TextInputProps & {
  styles: HelpStyles;
  colors: AppColors;
  search?: boolean;
  fieldError?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  return (
    <View onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}
      style={[styles.field, search && styles.searchField, hovered && styles.fieldHover,
        editable === false && styles.disabled, focused && styles.fieldFocus, fieldError && styles.fieldError]}>
      {search && <Feather name="search" color={colors.textMuted} size={19} />}
      <TextInput {...input} multiline={multiline} editable={editable} placeholderTextColor={colors.textDim}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={[styles.fieldInput, multiline && styles.multiline, input.style]} />
    </View>
  );
}

function SupportDialog({ styles, compact, chat, onClose, children }: {
  styles: HelpStyles;
  compact: boolean;
  chat?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [viewport, setViewport] = useState<{ height: number; offsetTop: number }>();
  useEffect(() => {
    const visibleArea = typeof window !== 'undefined' ? window.visualViewport : undefined;
    if (!visibleArea) return;
    const syncViewport = () => setViewport({ height: visibleArea.height, offsetTop: visibleArea.offsetTop });
    syncViewport();
    visibleArea.addEventListener('resize', syncViewport);
    visibleArea.addEventListener('scroll', syncViewport);
    return () => {
      visibleArea.removeEventListener('resize', syncViewport);
      visibleArea.removeEventListener('scroll', syncViewport);
    };
  }, []);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, compact && styles.overlayCompact,
        viewport && { height: viewport.height, top: viewport.offsetTop }]}>
        <View testID={chat ? 'teacher-support-chat' : 'teacher-support-ticket'} style={[
          styles.dialog, chat ? styles.chatDialog : styles.ticketDialog, compact && styles.dialogCompact,
          compact && chat && styles.fullChat,
        ]}>
          {children}
        </View>
      </View>
    </Modal>
  );
}

function CloseDialog({ styles, label, onPress, disabled }: {
  styles: HelpStyles; label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.iconButton, (hovered || pressed) && styles.hover, disabled && styles.disabled]}>
      <Feather name="x" size={21} color={styles.body.color} />
    </Pressable>
  );
}

export function SupportChatDialog({ colors, styles, compact, chat, suggestions }: {
  colors: AppColors;
  styles: HelpStyles;
  compact: boolean;
  chat: ReturnType<typeof useSupportChat>;
  suggestions: string[];
}) {
  const statusText = chat.chatLoading ? 'Connecting…' : {
    unchecked: 'Connection not yet checked',
    connected: 'Connected on last reply',
    unavailable: 'Connection failed',
  }[chat.chatStatus];
  const disabled = chat.chatLoading || !chat.chatInput.trim();
  const close = () => chat.setChatVisible(false);
  return (
    <SupportDialog styles={styles} compact={compact} chat onClose={close}>
      <View style={styles.dialogHeader}>
        <View style={styles.dialogIcon}><Feather name="zap" size={22} color={styles.accent.color} /></View>
        <View style={styles.dialogCopy}>
          <BrandLockup height={22}><BrandWordmark style={styles.dialogTitle}>Aivorah 24/7</BrandWordmark></BrandLockup>
          <Text accessibilityLiveRegion="polite" style={[styles.meta, chat.chatStatus === 'unavailable' && !chat.chatLoading && styles.errorText]}>{statusText}</Text>
        </View>
        <CloseDialog styles={styles} label="Close chat" onPress={close} />
      </View>
      <ScrollView ref={chat.chatScrollRef} style={styles.history} contentContainerStyle={styles.historyContent}
        keyboardShouldPersistTaps="handled" onLayout={() => chat.chatScrollRef.current?.scrollToEnd({ animated: false })}
        onContentSizeChange={() => chat.chatScrollRef.current?.scrollToEnd({ animated: true })}>
        {chat.chatMsgs.map((msg) => (
          <View key={msg.id} style={[styles.bubble, msg.role === 'user' && styles.outgoing, msg.failed && styles.failedBubble]}>
            <Text style={styles.sender}>{msg.role === 'user' ? 'You' : msg.failed ? 'Message failed' : 'Support assistant'}</Text>
            <Text accessibilityRole={msg.failed ? 'alert' : undefined} style={styles.bubbleText}>{msg.text}</Text>
          </View>
        ))}
        {chat.chatLoading && (
          <View accessibilityLiveRegion="polite" style={styles.typing}>
            <ActivityIndicator color={styles.accent.color} size="small" />
            <Text style={styles.body}>Aivorah is replying…</Text>
          </View>
        )}
        {chat.chatMsgs.length === 1 && (
          <View style={styles.chips}>
            {suggestions.map((question) => (
              <Pressable key={question} accessibilityRole="button" onPress={() => chat.sendSupportMessage(question)}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.chip, (hovered || pressed) && styles.hover]}>
                <Text style={styles.accentLabel}>{question}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
      <View style={styles.composer}>
        <View style={styles.composerField}>
          <HelpField styles={styles} colors={colors} accessibilityLabel="Ask a question"
            placeholder="Ask about assignments, grading, students..." multiline numberOfLines={2} style={styles.chatInput}
            value={chat.chatInput} onChangeText={chat.setChatInput} />
        </View>
        <MicButton value={chat.chatInput} onChangeText={chat.setChatInput} colors={{ ...colors, accentYellow: styles.accent.color }}
          size={44} disabled={chat.chatLoading} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={disabled}
          onPress={() => chat.sendSupportMessage()}
          style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.send, (hovered || pressed) && styles.primaryHover, disabled && styles.disabled]}>
          <Feather name="send" size={19} color={styles.primaryLabel.color} />
        </Pressable>
      </View>
    </SupportDialog>
  );
}

export function SupportTicketDialog({ colors, styles, compact, ticket, email }: {
  colors: AppColors;
  styles: HelpStyles;
  compact: boolean;
  ticket: ReturnType<typeof useSupportTicket>;
  email?: string;
}) {
  const { ticketLoading, ticketSuccess, ticketError } = ticket;
  const close = () => { if (!ticketLoading) ticket.closeTicket(); };
  return (
    <SupportDialog styles={styles} compact={compact} onClose={close}>
      <View style={styles.dialogHeader}>
        <View style={styles.dialogIcon}><Feather name="file-text" size={22} color={styles.accent.color} /></View>
        <View style={styles.dialogCopy}>
          <Text accessibilityRole="header" style={styles.dialogTitle}>Submit Support Ticket</Text>
          <Text style={styles.meta}>Submitting as <Text style={styles.accentLabel}>{email || 'guest'}</Text></Text>
        </View>
        <CloseDialog styles={styles} label="Close support ticket" onPress={close} disabled={ticketLoading} />
      </View>
      <ScrollView style={styles.ticketScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        {ticketSuccess ? (
          <View accessibilityLiveRegion="polite" style={styles.success}>
            <Feather name="check-circle" color={colors.accentGreen} size={24} />
            <View style={styles.dialogCopy}>
              <Text style={styles.cardTitle}>Ticket Submitted!</Text>
              <Text style={styles.body}>{ticketSuccess}</Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Subject <Text style={styles.errorText}>*</Text></Text>
              <HelpField styles={styles} colors={colors} accessibilityLabel="Subject (required)"
                placeholder="Brief summary of your issue" value={ticket.ticketSubject} editable={!ticketLoading}
                onChangeText={ticket.setTicketSubject} fieldError={ticketError === 'Please enter a subject.' && !ticket.ticketSubject.trim()} />
            </View>
            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>Describe your issue <Text style={styles.errorText}>*</Text></Text>
              <HelpField styles={styles} colors={colors} accessibilityLabel="Describe your issue (required)"
                placeholder="Please provide as much detail as possible..." multiline style={styles.description} value={ticket.ticketMessage}
                editable={!ticketLoading} onChangeText={ticket.setTicketMessage}
                fieldError={ticketError === 'Please describe your issue.' && !ticket.ticketMessage.trim()} />
            </View>
            {!!ticketError && <Text accessibilityRole="alert" style={styles.errorText}>{ticketError}</Text>}
          </>
        )}
      </ScrollView>
      <View style={styles.dialogActions}>
        {!ticketSuccess && (
          <Pressable accessibilityRole="button" onPress={close} disabled={ticketLoading}
            style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.secondaryButton, (hovered || pressed) && styles.hover, ticketLoading && styles.disabled]}>
            <Text style={styles.fieldLabel}>Cancel</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" disabled={ticketLoading}
          accessibilityState={{ busy: ticketLoading, disabled: ticketLoading }}
          onPress={() => { if (ticketSuccess) close(); else void ticket.handleSubmitTicket(); }}
          style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.primaryButton, (hovered || pressed) && styles.primaryHover, ticketLoading && styles.disabled]}>
          <Text style={styles.primaryLabel}>{ticketSuccess ? 'Done' : ticketLoading ? 'Submitting…' : 'Submit Ticket'}</Text>
        </Pressable>
      </View>
    </SupportDialog>
  );
}
