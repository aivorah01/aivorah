import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { Faq, FaqCategory } from '../types';
import type { useFaqSearch } from '../hooks/useFaqSearch';
import type { useSupportChat } from '../../../../features/support/useSupportChat';
import type { useSupportTicket } from '../../../../features/support/useSupportTicket';
import MyTickets from '../../../../features/support/MyTickets';
import { HelpField, SupportChatDialog, SupportTicketDialog } from './TeacherHelpDialogs';
import { makeTeacherHelpStyles } from './teacherHelpStyles';

const categoryIcons: Record<FaqCategory, React.ComponentProps<typeof Feather>['name']> = {
  Assignments: 'clipboard',
  Students: 'users',
  'Grading & Progress': 'bar-chart-2',
  Messages: 'message-square',
  Challenges: 'target',
  Support: 'help-circle',
};

export function TeacherHelpCenter({ colors, email, faqs, faq, chat, ticket, suggestions, messageCard }: {
  colors: AppColors;
  email?: string;
  faqs: Faq[];
  faq: ReturnType<typeof useFaqSearch>;
  chat: ReturnType<typeof useSupportChat>;
  ticket: ReturnType<typeof useSupportTicket>;
  suggestions: string[];
  messageCard: React.ReactNode;
}) {
  const { width } = useWindowDimensions();
  const compact = width < 720;
  const styles = useMemo(() => makeTeacherHelpStyles(colors), [colors]);
  const [category, setCategory] = useState<FaqCategory | null>(null);
  const categories = [...new Set(faqs.flatMap((item) => item.category ? [item.category] : []))];
  const matching = faq.filteredFaqs.filter((item) => !category || item.category === category);

  return (
    <>
      <ScrollView style={styles.pageScroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.page, compact && styles.compactPage]}>
          <View style={[styles.hero, compact && styles.compactHero]}>
            <View style={styles.heroCopy}>
              <Text accessibilityRole="header" style={styles.heroTitle}>How can we help you today?</Text>
              <Text style={styles.body}>Find answers instantly, get AI support, or reach our support team.</Text>
              <HelpField styles={styles} colors={colors} search value={faq.search} onChangeText={faq.setSearch}
                accessibilityLabel="Search help topics" placeholder="Search questions..." />
            </View>
            {width >= 1024 && (
              <View aria-hidden pointerEvents="none" style={styles.heroArtwork}>
                <View style={styles.artDisc} />
                <View style={styles.artMonitor}>
                  <Feather name="help-circle" size={46} color={styles.accent.color} />
                </View>
                <View style={styles.artBase} />
                <Feather name="book-open" size={34} color={styles.accent.color} style={styles.artBooks} />
              </View>
            )}
          </View>

          <View testID="teacher-support-options" style={[styles.supportRow, compact && styles.supportStack]}>
            <SupportCard styles={styles} icon="zap" title="Aivorah 24/7"
              description="Get instant answers about assignments, classes, grading, and more."
              action="Chat with AI" onPress={() => chat.setChatVisible(true)} primary />
            <SupportCard styles={styles} icon="send" title="Submit a Support Ticket"
              description="Tell our support team what happened so they can help."
              action="Submit Ticket" onPress={ticket.openTicket} />
          </View>
          {messageCard}
          <MyTickets colors={colors} version={ticket.ticketsVersion} titleStyle={styles.sectionTitle} />

          <View style={styles.faqSection}>
            <View style={styles.titleRow}>
              <Feather name="list" size={22} color={styles.accent.color} />
              <Text accessibilityRole="header" style={styles.sectionTitle}>Frequently Asked Questions</Text>
            </View>
            <View style={styles.chips} accessibilityLabel="FAQ categories">
              {[null, ...categories].map((item) => (
                <Pressable key={item ?? 'all'} accessibilityRole="button" accessibilityLabel={item ?? 'All'}
                  accessibilityState={{ selected: category === item }}
                  onPress={() => setCategory(item)} style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                    styles.chip, category === item ? styles.chipSelected : (hovered || pressed) && styles.hover,
                  ]}>
                  <Feather name={item ? categoryIcons[item] : 'grid'} size={15}
                    color={category === item ? styles.primaryLabel.color : styles.accent.color} />
                  <Text style={[styles.chipLabel, category === item && styles.primaryLabel]}>{item ?? 'All'}</Text>
                </Pressable>
              ))}
            </View>
            {!!faq.search.trim() && <Text accessibilityLiveRegion="polite" style={styles.meta}>{matching.length} {matching.length === 1 ? 'result' : 'results'}</Text>}
            {!matching.length && (
              <View style={styles.empty}>
                <Text style={styles.cardTitle}>No matching questions</Text>
                <Text style={styles.body}>Try a different search or category.</Text>
                <Pressable accessibilityRole="button" style={styles.reset} onPress={() => { faq.setSearch(''); setCategory(null); }}>
                  <Text style={styles.accentLabel}>Clear filters</Text>
                </Pressable>
              </View>
            )}
            <View style={styles.questions}>
              {matching.map((item) => {
                const index = faqs.indexOf(item);
                const expanded = faq.openFaq === index;
                return (
                  <View key={item.q} style={[styles.question, expanded && styles.questionOpen]}>
                    <Pressable accessibilityRole="button" accessibilityLabel={item.q}
                      accessibilityState={{ expanded }} onPress={() => faq.toggleFaq(index)}
                      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.questionHeading, (hovered || pressed) && styles.hover]}>
                      <View style={styles.questionIcon}>
                        <Feather name={item.category ? categoryIcons[item.category] : 'help-circle'} size={17} color={styles.accent.color} />
                      </View>
                      <Text style={styles.questionTitle}>{item.q}</Text>
                      <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={colors.textMuted} />
                    </Pressable>
                    {expanded && <Text style={styles.answer}>{item.a}</Text>}
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
      {chat.chatVisible && <SupportChatDialog colors={colors} styles={styles} chat={chat} suggestions={suggestions} compact={compact} />}
      {ticket.ticketVisible && <SupportTicketDialog colors={colors} styles={styles} ticket={ticket} email={email} compact={compact} />}
    </>
  );
}

function SupportCard({ styles, icon, title, description, action, onPress, primary }: {
  styles: ReturnType<typeof makeTeacherHelpStyles>;
  icon: React.ComponentProps<typeof Feather>['name'];
  title: string;
  description: string;
  action: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onPress}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [styles.supportCard, primary && styles.supportPrimary, (hovered || pressed) && styles.supportHover]}>
      <View style={styles.supportIcon}><Feather name={icon} size={26} color={styles.accent.color} /></View>
      <View style={styles.supportCopy}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.body}>{description}</Text>
        <View style={styles.cardAction}>
          <Text style={styles.accentLabel}>{action}</Text>
          <Feather name="arrow-right" size={16} color={styles.accent.color} />
        </View>
      </View>
    </Pressable>
  );
}
