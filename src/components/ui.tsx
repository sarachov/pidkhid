import React from 'react';
import { Platform, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, fonts, radius, textOn } from '../theme';
import { BRAND, Grad, gradOf } from './Glow';
import { Icon, IconName } from './Icon';
import { tr } from '../i18n';

export function Tap({ style, children, ...rest }: PressableProps & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      {...rest}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        Platform.OS === 'web' && { cursor: 'pointer' },
        style,
        hovered && { opacity: 0.88 },
        pressed && { opacity: 0.65, transform: [{ scale: 0.98 }] },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Header({ title, onBack, right }: { title?: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={s.header}>
      <View style={{ width: 104 }}>
        {onBack ? (
          <Tap onPress={onBack} style={s.back} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr("Назад")}>
            <Icon name="left" size={20} color={colors.ink} />
          </Tap>
        ) : null}
      </View>
      {title ? <Text style={s.headerTitle} numberOfLines={1}>{title}</Text> : <View style={{ flex: 1 }} />}
      <View style={{ width: 104, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function SectionTitle({ children, hint, style }: { children: React.ReactNode; hint?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.sectionTitleRow, style]}>
      <View style={s.sectionLeft}>
        <View style={s.sectionMark} />
        <Text style={s.sectionTitle}>{children}</Text>
      </View>
      {hint ? <Text style={s.sectionHint}>{hint}</Text> : null}
    </View>
  );
}

/** Картка з тонкою світлою обводкою */
export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  style,
  textStyle,
  disabled,
  color,
  icon,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  disabled?: boolean;
  /** Колір кнопки (наприклад, колір дня) замість фірмового */
  color?: string;
  icon?: IconName;
}) {
  const fg = kind === 'primary' ? textOn(color ?? BRAND[0]) : kind === 'danger' ? colors.down : colors.ink;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={[
        s.btn,
        kind === 'primary' ? [s.btnPrimary, color ? { shadowColor: color } : null] : kind === 'danger' ? s.btnDanger : s.btnGhost,
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {kind === 'primary' ? <Grad colors={color ? gradOf(color) : BRAND} style={StyleSheet.absoluteFill} /> : null}
      {icon ? <Icon name={icon} size={20} color={fg} /> : null}
      <Text style={[s.btnText, { color: fg }, textStyle]}>{label}</Text>
    </Tap>
  );
}

/** Невеликий перемикач-«пігулка» */
export function Chip({
  label,
  icon,
  on,
  onPress,
  color,
}: {
  label: string;
  icon?: IconName;
  on?: boolean;
  onPress: () => void;
  color?: string;
}) {
  const accent = color ?? colors.ink;
  const fg = textOn(accent);
  return (
    <Tap onPress={onPress} style={[s.chip, on && { backgroundColor: accent, borderColor: accent }]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      {icon ? <Icon name={icon} size={16} color={on ? fg : colors.muted} /> : null}
      <Text style={[s.chipText, on && { color: fg }]}>{label}</Text>
    </Tap>
  );
}

/** Сегментований перемикач: кілька варіантів, один вибраний */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <Tap key={o.id} onPress={() => onChange(o.id)} style={[s.segItem, value === o.id && s.segOn]} accessibilityRole="button" accessibilityState={{ selected: value === o.id }}>
          <Text style={[s.segText, value === o.id && { color: colors.bg }]}>{o.label}</Text>
        </Tap>
      ))}
    </View>
  );
}

export function Delta({ value, unit }: { value: number; unit: string }) {
  if (!value) return <Text style={[s.delta, { color: colors.muted }]}>=</Text>;
  const up = value > 0;
  const n = Math.abs(Math.round(value * 100) / 100).toString().replace('.', ',');
  return (
    <Text style={[s.delta, { color: up ? colors.up : colors.down }]}>
      {up ? '▲' : '▼'} {n}{unit ? ` ${unit}` : ''}
    </Text>
  );
}

export const s = StyleSheet.create({
  header: { height: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.hair },
  backText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  headerTitle: { color: colors.muted, fontSize: 14, fontWeight: '700', flex: 1, textAlign: 'center' },
  sectionTitleRow: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 40, marginBottom: 14,
  },
  sectionLeft: { flexDirection: 'row', alignItems: 'baseline', flexShrink: 0, maxWidth: '70%', marginRight: 10 },
  sectionMark: { display: 'none' },
  sectionTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, lineHeight: 26, letterSpacing: 0.2, textTransform: 'uppercase' },
  sectionHint: { flexShrink: 1, textAlign: 'right', color: colors.faint, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.l, borderWidth: 1, borderColor: colors.hair,
    // @ts-ignore: лише веб — розмиття під склом
    backdropFilter: 'blur(24px)',
  },
  btn: { height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26, flexDirection: 'row', gap: 8, overflow: 'hidden' },
  // легка тінь кольору самої кнопки, щоб не розлазилась на сусідні блоки
  btnPrimary: { shadowColor: colors.accent, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  btnGhost: { backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.hair },
  btnDanger: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.down },
  btnText: { fontFamily: fonts.display, fontSize: 15, letterSpacing: 0.6, textTransform: 'uppercase', textAlign: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  seg: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 22, padding: 4, borderWidth: 1, borderColor: colors.hair },
  segItem: { flex: 1, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  delta: { fontFamily: fonts.displaySemi, fontSize: 15 },
});
