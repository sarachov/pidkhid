// Спільні дрібниці кабінету тренера: кнопки, чип статусу, крапки тижня, копіювання.
import { copyText as copyNative, isNative } from '../../native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { BRAND, Grad } from '../../components/Glow';
import { Icon, IconName } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { tr } from '../../i18n';
import { alpha, colors } from '../../theme';
import { StatusId, statusLabel } from './digest';

export const SURFACE = '#14130F';
export const SURFACE_HI = '#24211B';
export const WARN = '#E0863A';

export const usePhone = () => useWindowDimensions().width < 1000;

/** Кладе текст у буфер; false, якщо не вийшло (тоді «Скопійовано» не показуємо) */
export async function copyText(text: string): Promise<boolean> {
  if (isNative) return copyNative(text);
  if (!text) return false;
  try {
    const nav: any = (globalThis as any).navigator;
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch { /* пробуємо старий спосіб */ }
  try {
    const doc: any = (globalThis as any).document;
    if (!doc?.createElement) return false;
    const ta = doc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    doc.body.appendChild(ta);
    ta.select();
    const ok = !!doc.execCommand?.('copy');
    doc.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Стан кнопки копіювання: null — спокій, true — скопійовано, false — не вдалося */
export function useCopy(): [boolean | null, (text: string) => void] {
  const [state, setState] = useState<boolean | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const copy = useCallback((text: string) => {
    void copyText(text).then((ok) => {
      setState(ok);
      if (t.current) clearTimeout(t.current);
      t.current = setTimeout(() => setState(null), 2200);
    });
  }, []);
  return [state, copy];
}

export function CopyButton({ text, label, style }: { text: string; label?: string; style?: StyleProp<ViewStyle> }) {
  const [state, copy] = useCopy();
  return (
    <Tap onPress={() => copy(text)} style={[p.ghost, p.ghostSmall, style]} accessibilityRole="button" accessibilityLabel={label ?? tr("Копіювати")}>
      <Icon name={state ? 'check' : 'copy'} size={15} color={state === false ? colors.down : state ? colors.accent : colors.ink} />
      <Text style={[p.ghostText, state === false && { color: colors.down }, state && { color: colors.accent }]} numberOfLines={1}>
        {state === null ? label ?? tr("Копіювати") : state ? tr("Скопійовано") : tr("Не вдалося. Скопіюй вручну")}
      </Text>
    </Tap>
  );
}

export function GoldButton({ label, icon, onPress, disabled, style, big }: { label: string; icon?: IconName; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; big?: boolean }) {
  return (
    <Tap onPress={onPress} disabled={disabled} style={[p.gold, big && p.goldBig, disabled && { opacity: 0.5 }, style]} accessibilityRole="button">
      <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
      {icon ? <Icon name={icon} size={17} color={colors.onAccent} stroke={2.4} /> : null}
      <Text style={p.goldText} numberOfLines={1}>{label}</Text>
    </Tap>
  );
}

export function GhostButton({ label, icon, onPress, disabled, style, danger, small }: { label: string; icon?: IconName; onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle>; danger?: boolean; small?: boolean }) {
  return (
    <Tap onPress={onPress} disabled={disabled} style={[p.ghost, small && p.ghostSmall, danger && { borderColor: alpha(colors.down, 0.6) }, disabled && { opacity: 0.5 }, style]} accessibilityRole="button">
      {icon ? <Icon name={icon} size={15} color={danger ? colors.down : colors.ink} /> : null}
      <Text style={[p.ghostText, danger && { color: colors.down }]} numberOfLines={1}>{label}</Text>
    </Tap>
  );
}

const TONE: Record<StatusId, string> = { ok: colors.accent, quiet: colors.down, skipping: WARN, new: colors.muted };
export const statusColor = (s: StatusId) => TONE[s];

export function StatusChip({ status, today }: { status: StatusId; today?: boolean }) {
  const c = TONE[status];
  return (
    <View style={[p.chip, { backgroundColor: alpha(c, 0.14), borderColor: alpha(c, 0.4) }]}>
      <View style={[p.chipDot, { backgroundColor: c }]} />
      <Text style={[p.chipText, { color: status === 'new' ? colors.ink : c }]} numberOfLines={1}>{today && status === 'ok' ? tr("Сьогодні в залі") : statusLabel(status)}</Text>
    </View>
  );
}

/** Крапки тижня: скільки зроблено з тижневої цілі */
export function WeekDots({ n, goal, size = 9 }: { n: number; goal: number; size?: number }) {
  const total = Math.min(7, Math.max(goal, n));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityLabel={tr("{0} з {1} цього тижня", n, goal)}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: i < n ? colors.accent : 'transparent', borderWidth: 1, borderColor: i < n ? colors.accent : alpha(colors.ink, 0.28) }} />
      ))}
    </View>
  );
}

export function Panel({ children, style, gold }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gold?: boolean }) {
  return <View style={[p.panel, gold && { borderColor: alpha(colors.accent, 0.4) }, style]}>{children}</View>;
}

export function Caps({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[p.caps, style]}>{children}</Text>;
}

export function Stat({ n, l, color, small }: { n: string; l: string; color?: string; small?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[p.statN, small && { fontSize: 20, lineHeight: 26 }, color ? { color } : null]} numberOfLines={1}>{n}</Text>
      <Text style={p.statL} numberOfLines={2}>{l}</Text>
    </View>
  );
}

export const p = StyleSheet.create({
  panel: { padding: 20, borderRadius: 22, backgroundColor: SURFACE, borderWidth: 1, borderColor: colors.hair, overflow: 'hidden' },
  caps: { color: colors.faint, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  h1: { color: colors.ink, fontSize: 38, lineHeight: 44, fontWeight: '800', letterSpacing: -1 },
  h1Phone: { fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  h2: { color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  small: { color: colors.faint, fontSize: 12.5, lineHeight: 18 },
  err: { color: colors.down, fontSize: 13.5, lineHeight: 19, fontWeight: '600' },
  gold: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, paddingHorizontal: 22, borderRadius: 23, overflow: 'hidden' },
  goldBig: { height: 54, paddingHorizontal: 30, borderRadius: 27 },
  goldText: { color: colors.onAccent, fontSize: 15, fontWeight: '800' },
  ghost: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: SURFACE_HI, borderWidth: 1, borderColor: colors.hair },
  ghostSmall: { height: 36, paddingHorizontal: 14, borderRadius: 18 },
  ghostText: { color: colors.ink, fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 24, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1, alignSelf: 'flex-start' },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipText: { fontSize: 11.5, fontWeight: '800' },
  statN: { color: colors.ink, fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  statL: { color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  input: { height: 46, borderRadius: 14, paddingHorizontal: 14, color: colors.ink, fontSize: 15, backgroundColor: SURFACE_HI, borderWidth: 1, borderColor: colors.hair },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', height: 36 },
  backText: { color: colors.ink, fontSize: 16, fontWeight: '800' },
});
