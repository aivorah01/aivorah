import { useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import type { ChatMsg } from '../types';
import { sendChatMessage } from '../services/helpSupportService';

export function useSupportChat(firstName: string, greeting: string) {
  const [chatVisible, setChatVisible] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatStatus, setChatStatus] = useState<'unchecked' | 'connected' | 'unavailable'>('unchecked');
  const sending = useRef(false);
  const nextMessageId = useRef(1);
  const [chatMsgs, setChatMsgs] = useState<ChatMsg[]>([
    { id: 0, role: 'ai', text: greeting },
  ]);
  const chatScrollRef = useRef<ScrollView>(null);

  async function sendSupportMessage(text?: string) {
    const msg = (text ?? chatInput).trim();
    if (!msg || sending.current) return;
    sending.current = true;
    const userId = nextMessageId.current++;
    const replyId = nextMessageId.current++;
    setChatInput('');
    setChatMsgs((prev) => [...prev, { id: userId, role: 'user', text: msg }]);
    setChatLoading(true);
    setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 80);
    try {
      const reply = await sendChatMessage(msg, firstName);
      setChatStatus('connected');
      setChatMsgs((prev) => [...prev, { id: replyId, role: 'ai', text: reply }]);
    } catch {
      setChatStatus('unavailable');
      setChatMsgs((prev) => [...prev, { id: replyId, role: 'ai', text: 'Could not reach support. Please try again.', failed: true }]);
    } finally {
      sending.current = false;
      setChatLoading(false);
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }

  return { chatVisible, setChatVisible, chatInput, setChatInput, chatLoading, chatStatus, chatMsgs, chatScrollRef, sendSupportMessage };
}
