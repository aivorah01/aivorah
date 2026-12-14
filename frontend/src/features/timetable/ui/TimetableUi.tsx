/**
 * Building blocks for the timetable screens (School Admin + portals): buttons,
 * cards, badges, banners, tabs, a searchable select, modal / bottom sheet,
 * stepper, stat cards and the loading / empty / error states. All colours come
 * from the portal theme tokens (light + dark), so no new palettes are needed.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, Pressable, TextInput, Modal, ScrollView, StyleSheet, Platform, useWindowDimensions,
  type ViewStyle, type StyleProp, type TextInputProps,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import ActivityIndicator from '../../../components/common/AivorahLoader';
import { useTheme } from '../../../context/ThemeContext';
import { radius, fonts } from '../../../theme';
import type { AppColors } from '../../../theme';

type IconName = keyof typeof Feather.glyphMap;

// ── layout ──────────────────────────────────────────────────────────────
export function useTTLayout() {
  const { width } = useWindowDimensions();
  return {
    width,
    isMobile: width < 768,
    isTablet: width >= 768 && width < 1100,
    isDesktop: width >= 1100,
    isTV: width >= 1800,
  };
}

// ── semantic tones ──────────────────────────────────────────────────────
export type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral';
export function toneColors(colors: AppColors, isDark: boolean): Record<Tone, { fg: string; bg: string; border: string }> {
  return isDark
    ? {
        success: { fg: '#7BD389', bg: '#1E3A30', border: '#2F5A45' },
        warning: { fg: '#FFD08A', bg: '#3A2C1A', border: '#6B4E22' },
        error: { fg: '#FF9C8A', bg: '#3A2222', border: '#6B3A33' },
        info: { fg: '#8DD1FF', bg: '#1E3550', border: '#2E4E70' },
        neutral: { fg: colors.textMuted, bg: colors.cardHover, border: colors.borderColor },
      }
    : {
        success: { fg: '#1E6B31', bg: '#E5F1DA', border: '#BFDDB0' },
        warning: { fg: '#8A4B00', bg: '#FDF0D5', border: '#F0D49A' },
        error: { fg: '#A32119', bg: '#FBE3E0', border: '#F1BDB6' },
        info: { fg: '#1D5DB5', bg: '#E1EDF7', border: '#BCD4EC' },
        neutral: { fg: colors.textMuted, bg: colors.surfaceSubtle, border: colors.borderColor },
      };
}
export function useTones() {
  const { colors, isDark } = useTheme();
  return useMemo(() => toneColors(colors, isDark), [colors, isDark]);
}

// ── web focus ring in the brand colour ─────────────────────────────────
export const TT_SCOPE = { dataSet: { ttScope: 'true' } } as any;
let focusCss = false;
export function useTTFocusStyles() {
  useEffect(() => {
    if (Platform.OS !== 'web' || focusCss || typeof document === 'undefined') return;
    focusCss = true;
    const el = document.createElement('style');
    el.setAttribute('data-tt-focus', '');
    el.textContent = [
      'body [data-tt-scope]{--av-focus:#B84312}',
      'body[data-av-theme="dark"] [data-tt-scope]{--av-focus:#A9D5FF}',
      '[data-tt-scope] [role="button"]:focus-visible,[data-tt-scope] [role="tab"]:focus-visible,[data-tt-scope] a:focus-visible{outline:3px solid var(--av-focus)!important;outline-offset:2px!important}',
      '[data-tt-scope] input:focus-visible,[data-tt-scope] textarea:focus-visible{outline:none!important}',
    ].join('\n');
    document.head.appendChild(el);
  }, []);
}

// ── text ────────────────────────────────────────────────────────────────
export function TTText({ children, variant = 'body', color, style, numberOfLines }: {
  children: React.ReactNode; variant?: 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'label'; color?: string; style?: any; numberOfLines?: number;
}) {
  const { colors } = useTheme();
  const { isTV } = useTTLayout();
  const k = isTV ? 1.2 : 1;
  const v = {
    h1: { fontFamily: fonts.serif, fontSize: 26 * k, fontWeight: '800' as const, color: colors.textHeading },
    h2: { fontFamily: fonts.serif, fontSize: 20 * k, fontWeight: '800' as const, color: colors.textHeading },
    h3: { fontFamily: fonts.card, fontSize: 16 * k, fontWeight: '700' as const, color: colors.textHeading },
    body: { fontFamily: fonts.sans, fontSize: 15 * k, color: colors.textMain, lineHeight: 21 * k },
    small: { fontFamily: fonts.sans, fontSize: 13.5 * k, color: colors.textMuted, lineHeight: 19 * k },
    label: { fontFamily: fonts.sans, fontSize: 12.5 * k, fontWeight: '800' as const, color: colors.textDim, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  }[variant];
  return <Text style={[v, color ? { color } : null, style]} numberOfLines={numberOfLines}>{children}</Text>;
}

// ── button ──────────────────────────────────────────────────────────────
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerOutline';
export function TTButton({ label, onPress, variant = 'primary', icon, iconRight, loading, disabled, size = 'md', style, testID, accessibilityLabel, compact }: {
  label: string; onPress?: () => void; variant?: ButtonVariant; icon?: IconName; iconRight?: IconName; loading?: boolean; disabled?: boolean;
  size?: 'sm' | 'md' | 'lg'; style?: StyleProp<ViewStyle>; testID?: string; accessibilityLabel?: string; compact?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const t = toneColors(colors, isDark);
  const { isTV } = useTTLayout();
  const inactive = !!disabled || !!loading;
  const p = {
    primary: { bg: colors.primary, hover: colors.primaryHover, fg: colors.onPrimary, border: colors.primary },
    secondary: { bg: colors.cardDark, hover: colors.cardHover, fg: colors.textHeading, border: colors.borderColor },
    ghost: { bg: 'transparent', hover: colors.cardHover, fg: colors.textMuted, border: 'transparent' },
    danger: { bg: t.error.fg, hover: isDark ? '#FFB4A6' : '#8C1C15', fg: isDark ? '#1A1010' : '#FFFFFF', border: t.error.fg },
    dangerOutline: { bg: colors.cardDark, hover: t.error.bg, fg: t.error.fg, border: t.error.border },
  }[variant];
  const h = isTV ? 56 : size === 'lg' ? 48 : size === 'sm' ? 36 : 44;
  return (
    <Pressable
      testID={testID}
      onPress={inactive ? undefined : onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      style={(s: any) => [
        { minHeight: h, paddingHorizontal: compact ? 10 : isTV ? 22 : 16, borderRadius: radius.sm, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: p.bg, borderColor: p.border },
        !inactive && s.hovered && { backgroundColor: p.hover },
        !inactive && s.pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        disabled && !loading && { backgroundColor: colors.surfaceSubtle, borderColor: colors.borderColor },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={p.fg} /> : icon ? <Feather name={icon} size={isTV ? 20 : 16} color={disabled ? colors.textDim : p.fg} /> : null}
      {!!label && (
        <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: isTV ? 18 : size === 'sm' ? 14 : 15, fontWeight: '700', color: disabled && !loading ? colors.textDim : p.fg, flexShrink: 1 }}>
          {label}
        </Text>
      )}
      {iconRight && !loading ? <Feather name={iconRight} size={isTV ? 20 : 16} color={disabled ? colors.textDim : p.fg} /> : null}
    </Pressable>
  );
}

export function TTIconButton({ icon, label, onPress, tone, disabled, testID }: { icon: IconName; label: string; onPress?: () => void; tone?: Tone; disabled?: boolean; testID?: string }) {
  const { colors } = useTheme();
  const tones = useTones();
  const fg = tone ? tones[tone].fg : colors.textHeading;
  return (
    <Pressable
      testID={testID}
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={(s: any) => [{ width: 40, height: 40, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.cardDark, alignItems: 'center', justifyContent: 'center' },
        s.hovered && { backgroundColor: colors.cardHover }, disabled && { opacity: 0.45 }]}
    >
      <Feather name={icon} size={17} color={fg} />
    </Pressable>
  );
}

// ── card ────────────────────────────────────────────────────────────────
export function TTCard({ children, style, padded = true, testID, highlight }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean; testID?: string; highlight?: boolean }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  return (
    <View testID={testID} style={[{
      backgroundColor: highlight ? colors.navActiveBg : colors.cardDark, borderRadius: radius.md, borderWidth: 1,
      borderColor: highlight ? colors.primary + '66' : colors.borderColor, padding: padded ? (isMobile ? 14 : 20) : 0,
    }, style]}
    >
      {children}
    </View>
  );
}

export function TTSectionTitle({ icon, title, subtitle, right }: { icon?: IconName; title: string; subtitle?: string; right?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
      {icon && (
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name={icon} size={18} color={colors.primary} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 180 }}>
        <TTText variant="h2">{title}</TTText>
        {!!subtitle && <TTText variant="small">{subtitle}</TTText>}
      </View>
      {right}
    </View>
  );
}

// ── badge ───────────────────────────────────────────────────────────────
export function TTBadge({ tone, label, icon, testID }: { tone: Tone; label: string; icon?: IconName; testID?: string }) {
  const t = useTones()[tone];
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: t.bg, borderWidth: 1, borderColor: t.border }}>
      {icon && <Feather name={icon} size={13} color={t.fg} />}
      <Text style={{ fontFamily: fonts.sans, fontSize: 13, fontWeight: '700', color: t.fg }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function TTChip({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.borderColor, backgroundColor: colors.cardDark }}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted }} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// ── banner ──────────────────────────────────────────────────────────────
export function TTBanner({ tone, title, children, action, onDismiss, style, testID }: {
  tone: Tone; title: string; children?: React.ReactNode; action?: React.ReactNode; onDismiss?: () => void; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  const t = useTones()[tone];
  const { colors } = useTheme();
  const icon = ({ success: 'check-circle', warning: 'alert-triangle', error: 'alert-octagon', info: 'info', neutral: 'info' } as const)[tone];
  return (
    <View testID={testID} accessibilityRole={tone === 'error' || tone === 'warning' ? 'alert' : undefined}
      style={[{ flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.sm, borderWidth: 1, borderColor: t.border, backgroundColor: t.bg, alignItems: 'flex-start' }, style]}>
      <Feather name={icon} size={20} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: '700', color: t.fg }}>{title}</Text>
        {typeof children === 'string' ? <Text style={{ fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: colors.textMuted }}>{children}</Text> : children}
        {action ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>{action}</View> : null}
      </View>
      {onDismiss && (
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10}>
          <Feather name="x" size={18} color={colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

// ── tabs ────────────────────────────────────────────────────────────────
export function TTTabs<K extends string>({ tabs, value, onChange, testIDPrefix = 'tt-tab' }: {
  tabs: { key: K; label: string; icon?: IconName; count?: number }[]; value: K; onChange: (k: K) => void; testIDPrefix?: string;
}) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: isMobile ? 4 : 8, borderBottomWidth: 1, borderColor: colors.borderColor, minWidth: '100%' as any }}>
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <Pressable key={t.key} testID={`${testIDPrefix}-${t.key}`} onPress={() => onChange(t.key)} accessibilityRole="tab" accessibilityState={{ selected: active }}
            style={(s: any) => [{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: isMobile ? 10 : 16, minHeight: 48, borderBottomWidth: 3, borderColor: active ? colors.primary : 'transparent' },
              s.hovered && !active && { backgroundColor: colors.cardHover }]}>
            {t.icon && <Feather name={t.icon} size={17} color={active ? colors.primary : colors.textMuted} />}
            <Text style={{ fontFamily: fonts.sans, fontSize: isMobile ? 14.5 : 16, fontWeight: active ? '800' : '600', color: active ? colors.primary : colors.textMuted }}>{t.label}</Text>
            {t.count != null && t.count > 0 && (
              <View style={{ minWidth: 22, paddingHorizontal: 6, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: colors.onPrimary, fontSize: 12, fontWeight: '800' }}>{t.count}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ── segmented (small toggles: Week / Day) ──────────────────────────────
export function TTSegmented<K extends string>({ options, value, onChange, label }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void; label: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', borderWidth: 1, borderColor: colors.borderColor, borderRadius: radius.sm, overflow: 'hidden', alignSelf: 'flex-start' }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={{ paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', backgroundColor: on ? colors.primary : colors.cardDark }}>
            <Text style={{ fontFamily: fonts.sans, fontWeight: '700', fontSize: 14, color: on ? colors.onPrimary : colors.textMuted }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── modal / bottom sheet ───────────────────────────────────────────────
export function TTModal({ visible, onClose, title, subtitle, children, footer, width = 560, testID }: {
  visible: boolean; onClose: () => void; title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode; width?: number; testID?: string;
}) {
  const { colors } = useTheme();
  const { isMobile, width: w } = useTTLayout();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: isMobile ? 'flex-end' : 'center', alignItems: 'center', padding: isMobile ? 0 : 20 }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View testID={testID} {...TT_SCOPE} accessibilityViewIsModal
          style={{ width: isMobile ? w : Math.min(width, w - 40), maxHeight: isMobile ? '92%' : '90%', backgroundColor: colors.cardDark, borderRadius: isMobile ? 0 : radius.md, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md, borderWidth: 1, borderColor: colors.borderColor, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 18, borderBottomWidth: 1, borderColor: colors.borderColor }}>
            <View style={{ flex: 1 }}>
              <TTText variant="h2">{title}</TTText>
              {!!subtitle && <TTText variant="small" style={{ marginTop: 2 }}>{subtitle}</TTText>}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={{ padding: 4 }}>
              <Feather name="x" size={22} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10, padding: 14, borderTopWidth: 1, borderColor: colors.borderColor }}>{footer}</View>}
        </View>
      </View>
    </Modal>
  );
}

// ── text field ─────────────────────────────────────────────────────────
export function TTField({ label, error, hint, style, ...input }: TextInputProps & { label: string; error?: string | null; hint?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const tones = useTones();
  const [focus, setFocus] = useState(false);
  return (
    <View style={style}>
      <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '700', color: colors.textHeading, marginBottom: 6 }}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textDim}
        accessibilityLabel={label}
        {...input}
        onFocus={(e) => { setFocus(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); input.onBlur?.(e); }}
        style={[{ minHeight: 46, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: focus || error ? 2 : 1, borderColor: error ? tones.error.fg : focus ? colors.primary : colors.borderColor, backgroundColor: colors.cardDark, color: colors.textMain, fontFamily: fonts.sans, fontSize: 15 },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]}
      />
      {error ? <Text style={{ color: tones.error.fg, fontSize: 13.5, marginTop: 4, fontFamily: fonts.sans }}>{error}</Text>
        : hint ? <Text style={{ color: colors.textDim, fontSize: 13.5, marginTop: 4, fontFamily: fonts.sans }}>{hint}</Text> : null}
    </View>
  );
}

// ── select (searchable list in a modal) ─────────────────────────────────
export interface SelectOption { value: string; label: string; sub?: string }
export function TTSelect({ label, value, options, onChange, placeholder = 'Choose…', searchable, allowCustom, testID, disabled, compact, error }: {
  label: string; value: string; options: SelectOption[]; onChange: (v: string) => void; placeholder?: string; searchable?: boolean; allowCustom?: boolean;
  testID?: string; disabled?: boolean; compact?: boolean; error?: string | null;
}) {
  const { colors } = useTheme();
  const tones = useTones();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const current = options.find((o) => o.value === value);
  const shown = q ? options.filter((o) => `${o.label} ${o.sub || ''}`.toLowerCase().includes(q.toLowerCase())) : options;
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(''); };
  return (
    <View>
      {!compact && <Text style={{ fontFamily: fonts.sans, fontSize: 14, fontWeight: '700', color: colors.textHeading, marginBottom: 6 }}>{label}</Text>}
      <Pressable testID={testID} disabled={disabled} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label || value || placeholder}`}
        style={(s: any) => [{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: error ? tones.error.fg : colors.borderColor, backgroundColor: disabled ? colors.surfaceSubtle : colors.cardDark },
          s.hovered && !disabled && { borderColor: colors.primary }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 15, color: current || value ? colors.textMain : colors.textDim }}>{current?.label || value || placeholder}</Text>
          {current?.sub ? <Text numberOfLines={1} style={{ fontFamily: fonts.sans, fontSize: 12.5, color: colors.textDim }}>{current.sub}</Text> : null}
        </View>
        <Feather name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {error ? <Text style={{ color: tones.error.fg, fontSize: 13.5, marginTop: 4, fontFamily: fonts.sans }}>{error}</Text> : null}
      <TTModal visible={open} onClose={() => { setOpen(false); setQ(''); }} title={label} width={460}>
        {(searchable || allowCustom || options.length > 8) && (
          <TTField label="Search" value={q} onChangeText={setQ} placeholder={allowCustom ? 'Search or type a new value' : 'Search'} autoFocus />
        )}
        {allowCustom && q.trim() && !options.some((o) => o.label.toLowerCase() === q.trim().toLowerCase()) && (
          <TTButton variant="secondary" icon="plus" label={`Use "${q.trim()}"`} onPress={() => pick(q.trim())} />
        )}
        <View style={{ gap: 4 }}>
          {shown.map((o) => {
            const on = o.value === value;
            return (
              <Pressable key={o.value || '__none'} onPress={() => pick(o.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={(s: any) => [{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.sm, backgroundColor: on ? colors.navActiveBg : 'transparent' }, s.hovered && !on && { backgroundColor: colors.cardHover }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.sans, fontSize: 15, fontWeight: on ? '800' : '500', color: on ? colors.navActiveText : colors.textMain }}>{o.label}</Text>
                  {o.sub ? <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textDim }}>{o.sub}</Text> : null}
                </View>
                {on && <Feather name="check" size={18} color={colors.primary} />}
              </Pressable>
            );
          })}
          {!shown.length && <TTText variant="small">Nothing matches “{q}”.</TTText>}
        </View>
      </TTModal>
    </View>
  );
}

// ── stat card ───────────────────────────────────────────────────────────
export function TTStat({ icon, value, label, sub, tone = 'neutral', testID, onPress }: {
  icon: IconName; value: string | number; label: string; sub?: string; tone?: Tone; testID?: string; onPress?: () => void;
}) {
  const { colors } = useTheme();
  const t = useTones()[tone];
  const { isTV } = useTTLayout();
  const Body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: isTV ? 56 : 46, height: isTV ? 56 : 46, borderRadius: 12, backgroundColor: tone === 'neutral' ? colors.navActiveBg : t.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={isTV ? 24 : 21} color={tone === 'neutral' ? colors.primary : t.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.card, fontSize: isTV ? 30 : 24, fontWeight: '800', color: colors.textHeading }}>{value}</Text>
        <Text style={{ fontFamily: fonts.sans, fontSize: isTV ? 17 : 14.5, color: colors.textMuted }} numberOfLines={1}>{label}</Text>
        {!!sub && <Text style={{ fontFamily: fonts.sans, fontSize: 13, color: colors.textDim }} numberOfLines={1}>{sub}</Text>}
      </View>
    </View>
  );
  const box = { flexGrow: 1, flexBasis: 200, minWidth: 160, backgroundColor: colors.cardDark, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderColor, padding: 16 } as const;
  if (!onPress) return <View testID={testID} style={box}>{Body}</View>;
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${value} ${label}`} style={(s: any) => [box, s.hovered && { borderColor: colors.primary }]}>
      {Body}
    </Pressable>
  );
}

// ── stepper ─────────────────────────────────────────────────────────────
export function TTStepper({ steps, current }: { steps: string[]; current: number }) {
  const { colors } = useTheme();
  const { isMobile } = useTTLayout();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Step ${current + 1} of ${steps.length}: ${steps[current]}`}
      style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {steps.map((s, i) => {
        const done = i < current;
        const on = i === current;
        return (
          <View key={s} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : done || on ? colors.primary : colors.borderColor }} />
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on || done ? colors.primary : colors.cardDark, borderWidth: 1, borderColor: on || done ? colors.primary : colors.borderColor }}>
                {done ? <Feather name="check" size={15} color={colors.onPrimary} /> : <Text style={{ fontWeight: '800', color: on ? colors.onPrimary : colors.textMuted }}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, height: 2, backgroundColor: i === steps.length - 1 ? 'transparent' : done ? colors.primary : colors.borderColor }} />
            </View>
            {(!isMobile || on) && (
              <Text numberOfLines={2} style={{ fontFamily: fonts.sans, fontSize: 13.5, textAlign: 'center', fontWeight: on ? '800' : '500', color: on ? colors.primary : colors.textMuted }}>{s}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

// ── states ─────────────────────────────────────────────────────────────
export function TTLoading({ label = 'Loading…' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ padding: 40, alignItems: 'center', gap: 12 }} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.primary} />
      <TTText variant="small">{label}</TTText>
    </View>
  );
}

export function TTEmpty({ icon = 'calendar', title, children, action, testID }: { icon?: IconName; title: string; children?: React.ReactNode; action?: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 16, gap: 10, maxWidth: 520, alignSelf: 'center' }}>
      <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.navActiveBg, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={26} color={colors.primary} />
      </View>
      <TTText variant="h3" style={{ textAlign: 'center' }}>{title}</TTText>
      {typeof children === 'string' ? <TTText variant="small" style={{ textAlign: 'center' }}>{children}</TTText> : children}
      {action ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center', marginTop: 6 }}>{action}</View> : null}
    </View>
  );
}

export function TTError({ message, onRetry, testID }: { message: string; onRetry?: () => void; testID?: string }) {
  return (
    <TTBanner tone="error" title="Something didn't load" testID={testID || 'tt-error'}
      action={onRetry ? <TTButton size="sm" variant="secondary" icon="refresh-cw" label="Try again" onPress={onRetry} /> : undefined}>
      {message}
    </TTBanner>
  );
}
