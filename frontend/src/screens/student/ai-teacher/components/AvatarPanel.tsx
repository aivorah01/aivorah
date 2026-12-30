/**
 * AI Teacher avatar: the student's Learning Buddy on a mint panel, the live
 * status (Listening / Thinking / Speaking), the caption of what is being said,
 * and the ONE voice button (Start / Stop).
 *
 * Motion: the buddy talks (lips and jaw move with the speech, eyes blink;
 * see avatar/TalkingFace.tsx), breathes gently, and tilts a little while
 * thinking.
 */
import { CSS_LOOPS, cssLoop } from '../../../../utils/cssLoop';
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Animated, Easing, StyleSheet, Platform, AccessibilityInfo } from 'react-native';
import Icon from '../../../../components/common/Icon';
import type { AppColors } from '../../../../theme';
import type { VoiceStatus } from '../voice/VoiceSession';
import TalkingFace from '../avatar/TalkingFace';
import type { LipSync } from '../avatar/lipSync';

const STATUS_LABEL: Record<VoiceStatus, string> = { idle: '', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking…' };

export default function AvatarPanel({ source, name, status, caption, active, micOn = active, onToggle, colors, compact = false, lips }: {
  source: any;
  name: string;
  status: VoiceStatus;
  caption: string;
  /** Something is happening (listening, thinking or speaking): the button reads Stop. */
  active: boolean;
  /** The microphone is on (voice was started); defaults to `active`. */
  micOn?: boolean;
  onToggle: () => void;
  colors: AppColors;
  compact?: boolean;
  lips: LipSync;
}) {
  const [breathe] = useState(() => new Animated.Value(0));
  const [tilt] = useState(() => new Animated.Value(0));
  const [bars] = useState(() => new Animated.Value(0));

  // Idle breathing (always on, subtle).
  useEffect(() => {
    if (CSS_LOOPS) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [breathe]);

  // Thinking tilt / listening bars.
  useEffect(() => {
    const anim = status === 'thinking' ? tilt : status === 'listening' ? bars : null;
    if (CSS_LOOPS) return undefined;
    if (!anim) { tilt.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: status === 'thinking' ? 700 : 420, useNativeDriver: true }),
      Animated.timing(anim, { toValue: 0, duration: status === 'thinking' ? 700 : 420, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [status, tilt, bars]);

  // Website Redesign, Phase 3: a restrained pulse around the mic only while
  // listening; it stops as soon as listening ends (and never runs with reduced motion).
  const [pulse] = useState(() => new Animated.Value(0));
  const webMotionQuery = Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia;
  const [reduceMotion, setReduceMotion] = useState(() =>
    webMotionQuery ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false);
  useEffect(() => {
    if (webMotionQuery) return;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => setReduceMotion(!!v)).catch(() => {});
  }, [webMotionQuery]);
  const listening = status === 'listening';
  useEffect(() => {
    if (CSS_LOOPS) return undefined;
    if (!listening || reduceMotion) { pulse.stopAnimation(); pulse.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => { loop.stop(); pulse.setValue(0); };
  }, [listening, reduceMotion, pulse]);

  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.012] });
  const rotate = tilt.interpolate({ inputRange: [0, 1], outputRange: ['-1.5deg', '1.5deg'] });
  const stageBg = colors.surfaceSubtle;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]} testID="ai-teacher-avatar">
      <View style={[styles.stage, { backgroundColor: stageBg, height: compact ? 260 : 400 }]}>
        {!!STATUS_LABEL[status] && (
          <View style={[styles.chip, { backgroundColor: colors.cardDark, borderColor: colors.borderColor }]} testID="ai-teacher-status" accessibilityLiveRegion="polite">
            <Icon name={status === 'listening' ? 'mic' : status === 'speaking' ? 'megaphone' : 'sparkles'} size={15} color={colors.accentGreen} />
            <Text style={[styles.chipText, { color: colors.textMain }]}>{STATUS_LABEL[status]}</Text>
            {status === 'listening' && [0.5, 1, 0.7, 1, 0.6].map((h, i) => (
              <Animated.View key={i} style={[styles.bar, CSS.bar, { backgroundColor: colors.accentGreen }, !CSS_LOOPS && { transform: [{ scaleY: bars.interpolate({ inputRange: [0, 1], outputRange: [h * 0.5, i % 2 ? h : h * 0.8] }) }] }]} />
            ))}
          </View>
        )}
        <Animated.View style={[styles.avatar, CSS_LOOPS ? !reduceMotion && (status === 'thinking' ? CSS.tilt : CSS.breathe) : { transform: [{ scale }, { rotate }] }]}>
          <TalkingFace source={source} name={name} lips={lips} />
        </Animated.View>
        {!!caption && (
          <View style={styles.caption} testID="ai-teacher-caption" accessibilityLiveRegion="polite">
            <Text style={styles.captionText}>{caption}</Text>
          </View>
        )}
      </View>
      <View style={styles.controls}>
        <View style={styles.buttonWrap}>
          {listening && !reduceMotion && (
            <Animated.View pointerEvents="none" testID="ai-teacher-mic-pulse" style={[styles.pulse, CSS.pulse, { borderColor: colors.primary }, !CSS_LOOPS && {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
              transform: [{ scaleX: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }, { scaleY: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
            }]} />
          )}
          <TouchableOpacity onPress={onToggle} style={[styles.button, { backgroundColor: colors.primary }]} accessibilityRole="button"
            accessibilityLabel={active ? 'Stop voice' : 'Start voice'} testID="ai-teacher-voice">
            <Icon name={micOn ? 'mic' : 'mic-off'} size={20} color={colors.onPrimary} />
            <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{active ? 'Stop' : 'Start'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.micState, { color: colors.textMuted }]} testID="ai-teacher-mic-state">{micOn ? 'Microphone on' : 'Microphone off'}</Text>
      </View>
    </View>
  );
}

const CSS = {
  breathe: cssLoop({ '0%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.012)' }, '100%': { transform: 'scale(1)' } }, 3600),
  tilt: cssLoop({ '0%': { transform: 'rotate(-1.5deg)' }, '50%': { transform: 'rotate(1.5deg)' }, '100%': { transform: 'rotate(-1.5deg)' } }, 1400),
  bar: cssLoop({ '0%': { transform: 'scaleY(0.4)' }, '50%': { transform: 'scaleY(1)' }, '100%': { transform: 'scaleY(0.4)' } }, 840),
  pulse: cssLoop({ '0%': { opacity: 0.55, transform: 'scale(1, 1)' }, '100%': { opacity: 0, transform: 'scale(1.12, 1.35)' } }, 1400, 'ease-out'),
};

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, borderRadius: 20, padding: 10, gap: 12 },
  stage: { borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  avatar: { width: '88%', height: '92%' },
  chip: { position: 'absolute', top: 12, left: 12, zIndex: 2, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 14, fontWeight: '700' },
  bar: { width: 3, height: 14, borderRadius: 2 },
  caption: { position: 'absolute', left: 10, right: 10, bottom: 10, backgroundColor: '#1F1F1FE6', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  captionText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', textAlign: 'center', lineHeight: 24 },
  controls: { alignItems: 'center', gap: 6, paddingBottom: 6 },
  buttonWrap: { alignItems: 'center', justifyContent: 'center' },
  pulse: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 999, borderWidth: 3 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 44, minHeight: 54 },
  buttonText: { fontSize: 19, fontWeight: '700' },
  micState: { fontSize: 13, fontStyle: 'italic' },
});

