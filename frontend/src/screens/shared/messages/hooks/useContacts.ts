import { useState } from 'react';
import type { Contact } from '../types';
import { fetchContacts } from '../services/messagesService';

export function useContacts(userEmail: string, userRole: string) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [contactError, setContactError] = useState('');

  async function loadContacts() {
    setLoadingContacts(true);
    setContactError('');
    try {
      const res = await fetchContacts(userEmail, userRole);
      const data = await res.json();
      if (res.ok === false || !Array.isArray(data)) throw new Error('Invalid contacts response');
      setContacts(data);
    } catch { setContactError('Could not load eligible contacts.'); }
    finally { setLoadingContacts(false); }
  }

  return { contacts, loadingContacts, loadContacts, contactError };
}
