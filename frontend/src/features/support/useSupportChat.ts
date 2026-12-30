import { useEffect, useRef, useState } from 'react';
import type { ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sendChatMessage } from './supportApi';

export interface SupportChatMsg { id: number; role: 'ai' | 'user'; text: string; time?: string; failed?: boolean }

interface Options {
  firstName: string;
  greeting: string;
  /** Keeps the conversation on this device for this account. */
  email?: string;
  role?: string;
  /** The answers shown on this user's help page. */
  facts?: { q: string; a: string }[];
}

const KEEP = 50;
const nowTime = () => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/** The Aivorah 24/7 support chat used by every role's Help Center. */
export function useSupportChat({ firstName, greeting, email, role, facts }: Options) {
  const [chatVisible, setChatVisible] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatStatus, setChatStatus] = useState<'unchecked' | 'connected' | 'unavailable'>('unchecked');
  const [chatMsgs, setChatMsgs] = useState<SupportChatMsg[]>([{ id: 0, role: 'ai', text: greeting, time: nowTime() }]);
  const sending = useRef(false);
  const touched = useRef(false);
  const chatScrollRef = useRef<ScrollView>(null);
  const key = email ? `supportChat_v1_${email.toLowerCase()}` : null;

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    AsyncStorage.getItem(key).then((raw) => {
      const saved = raw ? JSON.parse(raw) : null;
      if (!cancelled && !touched.current && Array.isArray(saved) && saved.length) {
        setChatMsgs((prev) => [prev[0], ...saved]);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [key]);

  function add(msg: Omit<SupportChatMsg, 'id' | 'time'>) {
    setChatMsgs((prev) => {
      const next = [...prev, { ...msg, id: Math.max(...prev.map((m) => m.id)) + 1, time: nowTime() }];
      if (key) AsyncStorage.setItem(key, JSON.stringify(next.slice(1).slice(-KEEP))).catch(() => {});
      return next;
    });
  }

  async function sendSupportMessage(text?: string) {
    const msg = (text ?? chatInput).trim();
    if (!msg || sending.current) return;
    sending.current = true;
    touched.current = true;
    const history = chatMsgs.slice(1).filter((m) => !m.failed).slice(-10).map((m) => ({ role: m.role, text: m.text }));
    setChatInput('');
    add({ role: 'user', text: msg });
    setChatLoading(true);
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 80);
    try {
      const reply = await sendChatMessage(msg, firstName, { role, history, facts: facts?.map(({ q, a }) => ({ q, a })) });
      setChatStatus('connected');
      add({ role: 'ai', text: reply });
    } catch {
      setChatStatus('unavailable');
      add({ role: 'ai', text: 'Could not reach support. Please try again.', failed: true });
    } finally {
      sending.current = false;
      setChatLoading(false);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }

  return { chatVisible, setChatVisible, chatInput, setChatInput, chatLoading, chatStatus, chatMsgs, chatScrollRef, sendSupportMessage };
}
