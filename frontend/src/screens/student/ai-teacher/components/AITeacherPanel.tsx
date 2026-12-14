/**
 * AI Teacher inside a Learning Paths topic page (Ask Aivorah tab).
 *
 * The student types a question (or presses Start and asks it out loud); the
 * Learning Buddy answers by voice while the teaching board reveals the
 * explanation, worked steps, equations and textbook pictures in step with
 * what is being said. Every question carries the page's subject, chapter and
 * topic, so a question like "I don't get it" is answered on this topic.
 *
 * Typing never needs the microphone. Start turns the microphone on and the
 * conversation continues by voice until Stop; a typed question always takes
 * over at once. Leaving the page or the tab ends everything (see
 * voice/VoiceSession.ts). Backend: aivorah-learning-paths-service
 * /ai-teacher (routes/aiTeacher.js).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform, type LayoutChangeEvent } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Icon from '../../../../components/common/Icon';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../../../context/AuthContext';
import type { AppColors } from '../../../../theme';
import AvatarPanel from './AvatarPanel';
import TeachingBoard, { type PracticeView } from './TeachingBoard';
import { aiTeacherApi, type BoardBlock, type TeacherTopic, type TopicContext, type TurnResponse } from '../services/aiTeacherApi';
import { teacherAvatar } from '../utils/buddyAvatar';
import { topicGreetingLine } from '../utils/greeting';
import { VoiceSession, type VoiceDrivers, type VoiceStatus } from '../voice/VoiceSession';
import { browserDrivers } from '../voice/browserDrivers';
import { LipSync } from '../avatar/lipSync';

const ANSWER_HINT = 'Type or say your answer when you’re ready.';
// Side by side (avatar | board) from this panel width; stacked below it.
const WIDE_AT = 720;

export const QUICK_ASKS = ['Explain this topic', 'Give me an example', 'Give me a question to practise'];

export default function AITeacherPanel({ context, colors, drivers = browserDrivers }: {
  context: TopicContext;
  colors: AppColors;
  drivers?: VoiceDrivers;
}) {
  const { user } = useAuth();
  const avatar = useMemo(() => teacherAvatar((user as any)?.learningBuddy), [user]);
  const [firstName, setFirstName] = useState(String((user as any)?.name || '').split(' ')[0] || '');
  const greeting = topicGreetingLine(firstName, avatar.name, context.topic);

  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [micOn, setMicOn] = useState(false);
  const [caption, setCaption] = useState(greeting);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [topic, setTopic] = useState<TeacherTopic | null>(null);
  const [blocks, setBlocks] = useState<BoardBlock[]>([]);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [practice, setPractice] = useState<PracticeView | null>(null);
  const [wide, setWide] = useState(false);
  const turnState = useRef<Record<string, any>>({});
  const languageRef = useRef<'en' | 'hi'>('en');
  const contextRef = useRef(context);
  useEffect(() => { contextRef.current = context; }, [context]);
  const greetingRef = useRef(greeting);
  useEffect(() => { greetingRef.current = greeting; }, [greeting]);
  // What the buddy is saying right now, for its lips (read by the avatar's animation loop).
  const [lips] = useState(() => new LipSync());
  const started = useRef(false);

  // The student's first name (the account's own name, from the server).
  useEffect(() => {
    let alive = true;
    aiTeacherApi.me().then((m) => { if (alive && m.firstName) setFirstName(m.firstName); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // Until the first question, the caption shows the greeting.
  useEffect(() => { if (!started.current) setCaption(greeting); }, [greeting]);

  // One session per visit to the tab, created on the first question or Start (an event, not render).
  const sessionRef = useRef<VoiceSession | null>(null);
  const getSession = useCallback(() => {
    if (sessionRef.current) return sessionRef.current;
    const session = new VoiceSession(drivers, {
      turn: (text, signal) => aiTeacherApi.turn(text, turnState.current, signal, contextRef.current),
      greeting: () => greetingRef.current,
      language: () => languageRef.current,
      onStatus: (s) => {
        if (s !== 'speaking') lips.end();
        setStatus(s);
        setMicOn(session.isVoiceOn);
      },
      onCaption: (c) => setCaption(c),
      onResponse: (r: TurnResponse) => {
        if (r.state) turnState.current = r.state;
        if (r.language) languageRef.current = r.language;
        if (r.topic) setTopic(r.topic);
        if (r.board === 'replace') {
          setBlocks(r.blocks);
          setRevealed(new Set());
          setPractice(null);
        }
        if (r.kind === 'practice' && r.practice) {
          setPractice({ practice: r.practice, timerEndsAt: null, feedback: null, feedbackBlocks: [] });
        }
        if ((r.kind === 'feedback' || r.kind === 'solution') && r.feedback) {
          setPractice((p) => (p ? { ...p, timerEndsAt: null, feedback: r.feedback, feedbackBlocks: r.blocks } : p));
        }
        return r.kind === 'practice' || (r.kind === 'unclear' && r.practice) ? ANSWER_HINT : '';
      },
      onSegmentStart: (seg, r) => {
        lips.begin(seg.speech, r?.language || languageRef.current, performance.now());
        if (seg.reveal.length) setRevealed((prev) => new Set([...prev, ...seg.reveal]));
      },
      onBoundary: (charIndex) => lips.boundary(charIndex, performance.now()),
      onSegmentEnd: () => lips.end(),
      onNarrationDone: (r) => {
        // The countdown starts once the question has been read out.
        if (r?.kind === 'practice' && r.practice?.durationSeconds) {
          const ms = r.practice.durationSeconds * 1000;
          setPractice((p) => (p && p.practice.id === r.practice!.id ? { ...p, timerEndsAt: Date.now() + ms } : p));
        }
      },
      onError: (m) => setError(m),
    });
    sessionRef.current = session;
    return session;
  }, [drivers, lips]);

  const toggle = useCallback(() => {
    setError('');
    const session = getSession();
    if (session.isActive || session.isVoiceOn) {
      session.stop();
      setPractice((p) => (p ? { ...p, timerEndsAt: null } : p));
      return;
    }
    started.current = true;
    session.start();
  }, [getSession]);

  const ask = useCallback((text?: string) => {
    const q = (typeof text === 'string' ? text : input).trim();
    if (!q) return;
    setError('');
    setInput('');
    started.current = true;
    // A new question stops the previous question's countdown.
    setPractice((p) => (p ? { ...p, timerEndsAt: null } : p));
    getSession().ask(q);
  }, [getSession, input]);

  // Leaving the page (or the tab, which unmounts this panel) ends the session: microphone off, silence.
  useFocusEffect(useCallback(() => () => sessionRef.current?.stop(), []));
  useEffect(() => () => sessionRef.current?.stop(), []);

  const busy = status !== 'idle';
  const onLayout = (e: LayoutChangeEvent) => setWide(e.nativeEvent.layout.width >= WIDE_AT);

  const avatarPanel = (
    <AvatarPanel source={avatar.source} name={avatar.name} status={status} caption={caption} active={busy} micOn={micOn}
      onToggle={toggle} colors={colors} compact={!wide} lips={lips} />
  );
  const board = <TeachingBoard topic={topic} blocks={blocks} revealed={revealed} practice={practice} colors={colors} />;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]} onLayout={onLayout} testID="ai-teacher-panel">
      <View style={styles.head}>
        <Icon name="sparkles" size={18} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textHeading || colors.textMain }]}>Ask Aivorah</Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            Type your question, or press Start to ask out loud. {avatar.name}, your AI Teacher, explains it.
          </Text>
        </View>
      </View>

      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, { backgroundColor: colors.bgDark, color: colors.textMain, borderColor: colors.borderColor }]}
          placeholder={`Ask about ${context.topic}…`}
          placeholderTextColor={colors.textDim || colors.textMuted}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => ask()}
          onKeyPress={(e: any) => {
            if (Platform.OS === 'web' && e?.nativeEvent?.key === 'Enter' && !e?.nativeEvent?.shiftKey) {
              e.preventDefault?.();
              ask();
            }
          }}
          returnKeyType="send"
          maxLength={300}
          accessibilityLabel="Your question for the AI Teacher"
          testID="ai-teacher-input"
        />
        <TouchableOpacity
          onPress={() => ask()}
          disabled={!input.trim()}
          style={[styles.send, { backgroundColor: colors.primary, opacity: input.trim() ? 1 : 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Ask"
          accessibilityState={{ disabled: !input.trim() }}
          testID="ai-teacher-ask"
        >
          <Feather name="send" size={18} color={colors.onPrimary} />
          <Text style={[styles.sendText, { color: colors.onPrimary }]}>Ask</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.chips}>
        {QUICK_ASKS.map((q) => (
          <TouchableOpacity key={q} onPress={() => ask(q)} style={[styles.chip, { borderColor: colors.borderColor, backgroundColor: colors.bgDark }]}
            accessibilityRole="button" testID="ai-teacher-quick-ask">
            <Text style={[styles.chipText, { color: colors.textMain }]}>{q}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {!!error && (
        <View style={[styles.error, { borderColor: '#C98A8A80', backgroundColor: '#C98A8A18' }]} testID="ai-teacher-error" accessibilityLiveRegion="polite">
          <Feather name="alert-circle" size={16} color={colors.textMain} />
          <Text style={[styles.errorText, { color: colors.textMain }]}>{error}</Text>
        </View>
      )}

      {wide ? (
        <View style={styles.row}>
          <View style={styles.left}>{avatarPanel}</View>
          <View style={styles.right}>{board}</View>
        </View>
      ) : (
        <View style={styles.column}>
          {avatarPanel}
          {board}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 19, fontWeight: '700' },
  sub: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  send: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, paddingHorizontal: 18, minHeight: 48 },
  sendText: { fontSize: 16, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { fontSize: 14, fontWeight: '600' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, padding: 12 },
  errorText: { flex: 1, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  left: { width: '42%' },
  right: { flex: 1 },
  column: { gap: 12 },
});
