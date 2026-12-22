import React, { useState } from 'react';
import { View, Text, Modal, FlatList, TextInput, TouchableOpacity } from 'react-native';
import ActivityIndicator from '../../../../components/common/AivorahLoader';
import { Feather } from '@expo/vector-icons';
import type { AppColors } from '../../../../theme';
import type { Contact } from '../types';
import { renderPersonAvatar } from './PersonAvatar';

interface Props {
  visible: boolean;
  onClose: () => void;
  colors: AppColors;
  styles: any;
  userRole: string;
  loadingContacts: boolean;
  contacts: Contact[];
  error?: string;
  onRetry?: () => void;
  onSelectContact: (c: Contact) => void;
}

export default function ContactsModal({ visible, onClose, colors, styles, userRole, loadingContacts, contacts, onSelectContact, error, onRetry }: Props) {
  const [query, setQuery] = useState('');
  const close = () => { setQuery(''); onClose(); };
  const matches = contacts.filter(contact => [contact.name, contact.role, userRole === 'student' ? '' : contact.email, contact.context]
    .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.modalOverlay}>
        <View testID="messages-contacts-modal" style={styles.modalBox}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              New Chat
            </Text>
            <TouchableOpacity onPress={close} accessibilityLabel="Close contacts" activeOpacity={0.7}>
              <Feather name="x" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
          <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Search eligible contacts" placeholder="Search eligible contacts"
            placeholderTextColor={colors.textMuted} style={[styles.convoSearchBar, { color: colors.textMain, marginBottom: 10 }]} />

          {loadingContacts ? (
            <ActivityIndicator color={colors.accentYellow} style={{ padding: 24 }} />
          ) : error ? (
            <View style={styles.emptyState}><Text accessibilityRole="alert" style={styles.emptyText}>{error}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={onRetry} style={{ padding: 10 }}><Text style={styles.contactName}>Retry</Text></TouchableOpacity>
            </View>
          ) : contacts.length === 0 ? (
            <View style={styles.emptyState}>
              <Feather name="users" size={28} color={colors.textDim} />
              <Text style={styles.emptyText}>No contacts found</Text>
              <Text style={styles.emptySubText}>
                {userRole === 'student' ? 'Classmates and teachers will appear here once you are added to a class.'
                  : userRole === 'parent' ? 'Teachers will appear here once your child is linked to a teacher.'
                  : 'People will appear here once they are added to your school or class.'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={matches}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={[styles.contactContext, { padding: 16 }]}>No contacts match your search.</Text>}
              keyExtractor={c => c.email}
              renderItem={({ item }) => (
                <TouchableOpacity
                  testID={`messages-contact-${item.email}`}
                  style={styles.contactItem}
                  onPress={() => { setQuery(''); onSelectContact(item); }}
                  activeOpacity={0.7}
                >
                  {renderPersonAvatar(item.name, item.role, (item as any).photoUrl, 38, false, colors)}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.contactName}>{item.name}</Text>
                    <Text style={[styles.contactContext, { textTransform: 'capitalize' }]}>{item.role.replace(/_/g, ' ')}</Text>
                    <Text style={styles.contactContext}>{item.context}</Text>
                    {/* Children are not shown anyone's email address. */}
                    {userRole !== 'student' && <Text style={styles.contactEmail}>{item.email}</Text>}
                  </View>
                  <Feather name="chevron-right" size={16} color={colors.textDim} />
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}
