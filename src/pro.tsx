// Virtus Pro: що безплатне, а що платне. Поки PRO_ENFORCED = false, усе відкрите всім, як і було.
// У день запуску оплати вмикаємо true: глибина «Прогресу» замикається для тих, хто без Pro.
// Подивитись, як виглядатиме замок: у вебверсії додати до адреси ?pro=lock (знімає ?pro=open).
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { Icon } from './components/Icon';
import { Tap } from './components/ui';
import { tr } from './i18n';
import { alpha, colors, fonts } from './theme';

export const PRO_ENFORCED = false;
/** Скільки днів історії у графіках вправ безплатно */
export const FREE_CHART_DAYS = 90;

const PREVIEW_KEY = 'virtus-pro-preview';
const ENT_KEY = 'virtus-pro';
let preview = false;
/** Pro оплачено до цієї миті (мс); 0 — нема */
let until = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

(async () => {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('pro');
      if (q === 'lock') await AsyncStorage.setItem(PREVIEW_KEY, '1');
      if (q === 'open') await AsyncStorage.removeItem(PREVIEW_KEY);
    }
    preview = (await AsyncStorage.getItem(PREVIEW_KEY)) === '1';
    until = Number(await AsyncStorage.getItem(ENT_KEY)) || 0;
    emit();
  } catch {}
})();

/** Сервер сказав, до коли діє Pro (або що його нема) */
export function setProUntil(ms: number) {
  if (ms === until) return;
  until = ms;
  AsyncStorage.setItem(ENT_KEY, String(ms)).catch(() => {});
  emit();
}

const lockedNow = () => (PRO_ENFORCED || preview) && until < Date.now();

/** true — платні речі зараз закриті для цієї людини */
export function useProLocked(): boolean {
  const [v, setV] = useState(lockedNow());
  useEffect(() => {
    const f = () => setV(lockedNow());
    subs.add(f);
    f();
    return () => { subs.delete(f); };
  }, []);
  return v;
}

let show: (() => void) | null = null;
/** Відкрити вікно «Virtus Pro» */
export const openPro = () => show?.();

/** Платний блок: без Pro видно розмитим, зверху замок */
export function ProLock({ children, label }: { children: React.ReactNode; label: string }) {
  const locked = useProLocked();
  if (!locked) return <>{children}</>;
  return (
    <View style={st.wrap}>
      <View style={st.dim} pointerEvents="none">{children}</View>
      <Tap onPress={openPro} style={st.cover} accessibilityRole="button" accessibilityLabel={tr("Virtus Pro: {0}", label)}>
        <View style={st.badge}>
          <Icon name="lock" size={15} color={colors.onAccent} />
          <Text style={st.badgeText}>Virtus Pro</Text>
        </View>
        <Text style={st.coverText}>{label}</Text>
      </Tap>
    </View>
  );
}

/** Вікно з переліком того, що дає Pro. Ставиться один раз у корені застосунку */
export function ProHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    show = () => setOpen(true);
    return () => { show = null; };
  }, []);
  const lines = [
    tr("Уся історія на графіках вправ, а не лише 3 місяці"),
    tr("Карта м’язів і звіт за 3 місяці та рік"),
    tr("Прогноз цілей: коли візьмеш вагу"),
    tr("Баланс м’язів і підказка, коли час на легкий тиждень"),
    tr("Картка року"),
  ];
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={st.back}>
        <View style={st.sheet}>
          <View style={[st.badge, { alignSelf: 'center' }]}>
            <Icon name="lock" size={15} color={colors.onAccent} />
            <Text style={st.badgeText}>Virtus Pro</Text>
          </View>
          <Text style={st.title}>{tr("Побач, що будують твої тренування")}</Text>
          {lines.map((l) => (
            <View key={l} style={st.line}>
              <Icon name="check" size={18} color={colors.accent} />
              <Text style={st.lineText}>{l}</Text>
            </View>
          ))}
          <Text style={st.free}>{tr("Запис тренувань, усі вправи, програми, нагороди й резервна копія безплатні назавжди.")}</Text>
          <View style={st.soon}><Text style={st.soonText}>{tr("Скоро")}</Text></View>
          <Tap onPress={() => setOpen(false)} style={st.close} accessibilityRole="button">
            <Text style={st.closeText}>{tr("Не зараз")}</Text>
          </Tap>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'relative', overflow: 'hidden' },
  dim: { opacity: 0.22, ...(Platform.OS === 'web' ? ({ filter: 'blur(5px)' } as object) : null) },
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  badgeText: { color: colors.onAccent, fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
  coverText: { color: colors.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: '#17130C', borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 22, gap: 12 },
  title: { color: colors.ink, fontSize: 24, lineHeight: 29, textAlign: 'center', fontFamily: fonts.display, marginBottom: 4 },
  line: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  lineText: { flex: 1, color: colors.ink, fontSize: 15, lineHeight: 21 },
  free: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 4 },
  soon: { backgroundColor: alpha(colors.accent, 0.16), borderRadius: 14, paddingVertical: 13, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  soonText: { color: colors.accent, fontSize: 16, fontWeight: '800' },
  close: { alignItems: 'center', paddingVertical: 8 },
  closeText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
});
