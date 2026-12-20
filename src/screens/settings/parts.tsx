// Цеглинки налаштувань: група, рядок, перемикач, вибір з кількох, лічильник, аркуш
import React from 'react';
import { Modal, ScrollView, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { Icon, IconName } from '../../components/Icon';
import { BRAND, Grad } from '../../components/Glow';
import { Tap } from '../../components/ui';
import { alpha, colors } from '../../theme';
import { tr } from '../../i18n';

export const SURFACE = '#14130F';
export const SURFACE_HI = '#24211B';
const WELL = '#0E0D0A';

/** Широкий екран: дві колонки */
export const useWide = () => useWindowDimensions().width >= 900;

/** Група рядків із заголовком */
export function Group({ title, hint, danger, children, onLayout }: {
  title?: string; hint?: string; danger?: boolean; children: React.ReactNode; onLayout?: (y: number) => void;
}) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.y) : undefined} style={p.group}>
      {title ? (
        <View style={p.groupHead}>
          <Text style={[p.groupTitle, danger && { color: colors.down }]} accessibilityRole="header">{title}</Text>
          {hint ? <Text style={p.groupHint} numberOfLines={2}>{hint}</Text> : null}
        </View>
      ) : null}
      <View style={[p.card, danger && { borderColor: alpha(colors.down, 0.55) }]}>
        {rows.map((r, i) => (
          <View key={i} style={i ? [p.line, danger && { borderTopColor: alpha(colors.down, 0.3) }] : null}>{r}</View>
        ))}
      </View>
    </View>
  );
}

/**
 * Рядок налаштування. Керування стоїть праворуч; з `wrap` на телефоні воно
 * переходить на другий рядок на всю ширину. Стрілка (`go`) лише там, де рядок кудись веде.
 */
export function Row({ icon, label, hint, value, control, wrap, go, onPress, danger, role, checked, below }: {
  icon: IconName; label: string; hint?: string | null; value?: string; control?: React.ReactNode; wrap?: boolean; go?: boolean;
  onPress?: () => void; danger?: boolean; role?: 'switch' | 'link'; checked?: boolean; below?: React.ReactNode;
}) {
  const wide = useWide();
  const drop = !!wrap && !wide;
  const head = (
    <>
      <View style={[p.icon, danger && { backgroundColor: alpha(colors.down, 0.16) }]}>
        <Icon name={icon} size={17} color={danger ? colors.down : colors.muted} />
      </View>
      <View style={p.text}>
        <Text style={[p.label, danger && { color: colors.down }]}>{label}</Text>
        {hint ? <Text style={p.hint}>{hint}</Text> : null}
      </View>
      {value ? <Text style={p.value} numberOfLines={1}>{value}</Text> : null}
      {!drop ? control : null}
      {go ? <Icon name="right" size={16} color={colors.faint} /> : null}
    </>
  );
  const rest = (
    <>
      {drop ? <View style={p.drop}>{control}</View> : null}
      {below ? <View style={p.below}>{below}</View> : null}
    </>
  );
  if (!onPress) return <View><View style={p.row}>{head}</View>{rest}</View>;
  return (
    <View>
      <Tap
        onPress={onPress}
        style={p.row}
        accessibilityRole={role ?? 'button'}
        accessibilityState={role === 'switch' ? { checked: !!checked } : undefined}
        aria-checked={role === 'switch' ? !!checked : undefined}
        accessibilityLabel={value ? `${label}: ${value}` : label}
      >
        {head}
      </Tap>
      {rest}
    </View>
  );
}

/** Кружок перемикача без власного натискання: тисне весь рядок */
export function Switch({ on }: { on: boolean }) {
  return (
    <View style={[p.sw, on && p.swOn]}>
      <View style={[p.knob, on && p.knobOn]} />
    </View>
  );
}

/** Рядок з перемикачем увімкнено/вимкнено */
export function SwitchRow({ icon, label, hint, on, onChange }: { icon: IconName; label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return <Row icon={icon} label={label} hint={hint} control={<Switch on={on} />} onPress={() => onChange(!on)} role="switch" checked={on} />;
}

/** Вибір одного значення з кількох */
export function Seg<T extends string | number>({ items, value, onPick, label }: {
  items: { key: T; label: string }[]; value: T; onPick: (v: T) => void; label?: string;
}) {
  return (
    <View style={p.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {items.map((x) => {
        const on = x.key === value;
        return (
          <Tap key={String(x.key)} onPress={() => !on && onPick(x.key)} style={[p.segItem, on && p.segOn]} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} aria-checked={on}>
            <Text style={[p.segText, on && { color: colors.onAccent }]} numberOfLines={1}>{x.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** Лічильник: мінус, значення, плюс */
export function Stepper({ text, onDec, onInc, canDec = true, canInc = true, label }: {
  text: string; onDec: () => void; onInc: () => void; canDec?: boolean; canInc?: boolean; label: string;
}) {
  return (
    <View style={p.stepper} accessibilityLabel={`${label}: ${text}`}>
      <Tap onPress={onDec} disabled={!canDec} hitSlop={6} style={[p.stepBtn, !canDec && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={`${label}: ${tr("менше")}`}>
        <Icon name="minus" size={16} color={colors.ink} />
      </Tap>
      <Text style={p.stepText}>{text}</Text>
      <Tap onPress={onInc} disabled={!canInc} hitSlop={6} style={[p.stepBtn, !canInc && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel={`${label}: ${tr("більше")}`}>
        <Icon name="plus" size={16} color={colors.ink} />
      </Tap>
    </View>
  );
}

/** Невелика кнопка в рядку */
export function Pill({ label, icon, onPress, danger, gold }: { label: string; icon?: IconName; onPress: () => void; danger?: boolean; gold?: boolean }) {
  const fg = danger ? colors.down : gold ? colors.onAccent : colors.ink;
  return (
    <Tap onPress={onPress} style={[p.pill, danger && { backgroundColor: 'transparent', borderColor: alpha(colors.down, 0.7) }, gold && { backgroundColor: BRAND[0], borderColor: BRAND[0] }]} accessibilityRole="button">
      {icon ? <Icon name={icon} size={15} color={fg} /> : null}
      <Text style={[p.pillText, { color: fg }]}>{label}</Text>
    </Tap>
  );
}

/** Велика кнопка: золота головна, сіра другорядна, червона обведена */
export function Btn({ label, onPress, kind = 'gold', icon, disabled, style }: {
  label: string; onPress: () => void; kind?: 'gold' | 'ghost' | 'danger'; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const fg = kind === 'gold' ? colors.onAccent : kind === 'danger' ? colors.down : colors.ink;
  return (
    <Tap onPress={onPress} disabled={disabled} accessibilityRole="button" style={[p.btn, kind === 'ghost' && p.btnGhost, kind === 'danger' && p.btnDanger, disabled && { opacity: 0.4 }, style]}>
      {kind === 'gold' ? <Grad colors={BRAND} style={StyleSheet.absoluteFill} /> : null}
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={[p.btnText, { color: fg }]} numberOfLines={1}>{label}</Text>
    </Tap>
  );
}

/** Аркуш поверх екрана: знизу на телефоні, по центру на широкому */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const wide = useWide();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[p.veil, wide && { justifyContent: 'center' }]}>
        <Tap onPress={onClose} style={StyleSheet.absoluteFill} accessibilityLabel={tr("Закрити")} />
        <View style={[p.sheet, wide && p.sheetWide]}>
          <View style={p.sheetHead}>
            <Text style={p.sheetTitle} accessibilityRole="header">{title}</Text>
            <Tap onPress={onClose} hitSlop={10} style={p.close} accessibilityRole="button" accessibilityLabel={tr("Закрити")}>
              <Icon name="x" size={16} color={colors.ink} />
            </Tap>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 4 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export const p = StyleSheet.create({
  group: { marginTop: 28 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 10, paddingHorizontal: 4 },
  groupTitle: { color: colors.ink, fontSize: 19, lineHeight: 24, fontWeight: '800', letterSpacing: -0.3 },
  groupHint: { flex: 1, minWidth: 0, color: colors.faint, fontSize: 12.5 },
  card: { borderRadius: 22, backgroundColor: SURFACE, borderWidth: 1, borderColor: colors.hair, overflow: 'hidden' },
  line: { borderTopWidth: 1, borderTopColor: colors.hair },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 14, paddingVertical: 10 },
  icon: { width: 34, height: 34, borderRadius: 11, backgroundColor: SURFACE_HI, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  label: { color: colors.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  value: { color: colors.muted, fontSize: 14, fontWeight: '700', maxWidth: '45%', fontVariant: ['tabular-nums'] },
  drop: { paddingHorizontal: 14, paddingBottom: 14, marginTop: -2 },
  below: { paddingHorizontal: 14, paddingBottom: 14 },

  sw: { width: 50, height: 30, borderRadius: 15, backgroundColor: SURFACE_HI, padding: 3, justifyContent: 'center', borderWidth: 1, borderColor: colors.hair },
  swOn: { backgroundColor: BRAND[0], borderColor: BRAND[0] },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.muted },
  knobOn: { backgroundColor: '#FFF6DF', alignSelf: 'flex-end' },

  seg: { flexDirection: 'row', padding: 3, borderRadius: 13, backgroundColor: WELL, borderWidth: 1, borderColor: colors.hair },
  segItem: { flexGrow: 1, height: 36, paddingHorizontal: 13, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: BRAND[0] },
  segText: { color: colors.muted, fontSize: 13.5, fontWeight: '800' },

  stepper: { flexDirection: 'row', alignItems: 'center', padding: 3, borderRadius: 13, backgroundColor: WELL, borderWidth: 1, borderColor: colors.hair },
  stepBtn: { width: 40, height: 36, borderRadius: 10, backgroundColor: SURFACE_HI, alignItems: 'center', justifyContent: 'center' },
  stepText: { minWidth: 62, textAlign: 'center', color: colors.ink, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },

  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 15, borderRadius: 19, backgroundColor: SURFACE_HI, borderWidth: 1, borderColor: colors.hair },
  pillText: { fontSize: 13.5, fontWeight: '800' },

  btn: { height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20, overflow: 'hidden' },
  btnGhost: { backgroundColor: SURFACE_HI, borderWidth: 1, borderColor: colors.hair },
  btnDanger: { borderWidth: 1.5, borderColor: alpha(colors.down, 0.8) },
  btnText: { fontSize: 15, fontWeight: '800' },

  veil: { flex: 1, backgroundColor: 'rgba(0,0,0,0.66)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '88%', padding: 18, paddingBottom: 22, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#17150F', borderWidth: 1, borderColor: colors.line },
  sheetWide: { maxWidth: 480, borderRadius: 24 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  sheetTitle: { flex: 1, color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: SURFACE_HI, alignItems: 'center', justifyContent: 'center' },
  body: { color: colors.muted, fontSize: 14, lineHeight: 21 },
});
