import { haptic, planRestEnd } from './native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Icon } from './components/Icon';
import { Tap } from './components/ui';
import { useStore } from './store';
import { colors, fonts } from './theme';
import { fmtClock } from './utils';
import { setStepKg, tr } from './i18n';

type Timer = { endsAt: number; total: number } | null;
type Rest = {
  timer: Timer;
  now: number;
  done: boolean;
  /** Запустити відпочинок (за замовчуванням з налаштувань) */
  start: (sec?: number) => void;
  add: (sec: number) => void;
  stop: () => void;
};

const Ctx = createContext<Rest>({ timer: null, now: 0, done: false, start: () => {}, add: () => {}, stop: () => {} });
export const useRest = () => useContext(Ctx);

/** Сигнал наприкінці відпочинку: звук у браузері, вібрація на телефоні */
function alertEnd() {
  try {
    if (Platform.OS === 'web') {
      const w = window as any;
      const AC = w.AudioContext || w.webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        [0, 0.24].forEach((t) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'sine';
          o.frequency.value = 880;
          o.connect(g);
          g.connect(ctx.destination);
          const at = ctx.currentTime + t;
          g.gain.setValueAtTime(0.0001, at);
          g.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
          o.start(at);
          o.stop(at + 0.22);
        });
      }
      w.navigator?.vibrate?.([200, 100, 200]);
    } else {
      haptic('done');
    }
  } catch {
    // звук необов'язковий
  }
}

export function RestProvider({ children }: { children: React.ReactNode }) {
  const { settings } = useStore();
  setStepKg(settings.stepKg ?? 2.5);
  const [timer, setTimer] = useState<Timer>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);

  const start = useCallback(
    (sec?: number) => {
      const s = sec ?? settings.restSec;
      const t = Date.now();
      setDone(false);
      setNow(t);
      setTimer({ endsAt: t + s * 1000, total: s });
    },
    [settings.restSec],
  );
  const add = useCallback((sec: number) => {
    setDone(false);
    setTimer((p) => (p ? { endsAt: Math.max(Date.now() + 1000, p.endsAt + sec * 1000), total: Math.max(5, p.total + sec) } : p));
  }, []);
  const stop = useCallback(() => {
    setTimer(null);
    setDone(false);
  }, []);

  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer]);

  useEffect(() => {
    if (timer && !done && now >= timer.endsAt) {
      setDone(true);
      if (settings.restSound !== false) alertEnd();
    }
  }, [now, timer, done]);

  // на телефоні кінець відпочинку ставимо в розклад системи: спрацює і з заблокованим екраном
  useEffect(() => {
    void planRestEnd(timer && !done && settings.restSound !== false ? timer.endsAt : null, tr("Відпочинок закінчився"), tr("Час на наступний підхід."));
  }, [timer?.endsAt, done, settings.restSound]);

  // після сигналу плашка сама зникає
  useEffect(() => {
    if (!done) return;
    const id = setTimeout(() => {
      setTimer(null);
      setDone(false);
    }, 9000);
    return () => clearTimeout(id);
  }, [done]);

  const value = useMemo(() => ({ timer, now, done, start, add, stop }), [timer, now, done, start, add, stop]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Плашка таймера знизу: видно на будь-якому екрані, поки триває відпочинок */
export function RestBar({ bottomInset = 0 }: { bottomInset?: number }) {
  const { timer, now, done, add, stop } = useRest();
  if (!timer) return null;
  const leftMs = Math.max(0, timer.endsAt - now);
  const left = Math.ceil(leftMs / 1000);
  const pct = Math.min(1, Math.max(0, 1 - leftMs / (timer.total * 1000)));
  const tone = done ? colors.up : colors.gold;
  return (
    <View style={[st.wrap, { paddingBottom: 10 + bottomInset }]} accessibilityLiveRegion="polite">
      <View style={st.bar}>
        <View style={[st.fill, { width: `${pct * 100}%`, backgroundColor: done ? colors.up : colors.surfaceHi }]} />
        <View style={st.inner}>
          <Icon name="timer" size={26} color={tone} />
          <Text style={[st.time, done && st.timeDone]}>{done ? tr("Час працювати") : fmtClock(left)}</Text>
          <View style={{ flex: 1 }} />
          {!done && (
            <>
              <Tap onPress={() => add(-15)} style={st.btn} accessibilityLabel={tr("Мінус 15 секунд")}><Text style={st.btnText}>−15</Text></Tap>
              <Tap onPress={() => add(15)} style={st.btn} accessibilityLabel={tr("Плюс 15 секунд")}><Text style={st.btnText}>+15</Text></Tap>
            </>
          )}
          <Tap onPress={stop} style={st.close} hitSlop={8} accessibilityLabel={tr("Закрити таймер")}>
            <Icon name={done ? 'check' : 'x'} size={18} color={done ? colors.bg : colors.muted} />
          </Tap>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 8, backgroundColor: colors.bg },
  bar: { height: 84, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, overflow: 'hidden', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  inner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 8 },
  time: { color: colors.ink, fontFamily: fonts.display, fontSize: 44, letterSpacing: 1, lineHeight: 50 },
  timeDone: { fontSize: 24, lineHeight: 30 },
  btn: { height: 50, minWidth: 58, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  btnText: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});

