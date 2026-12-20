// Верх вкладки «Прогрес»: одне число (індекс сили) з графіком і висновки «що робити далі»
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Icon, IconName } from './Icon';
import { Tap } from './ui';
import { Status, StrengthIndex, Verdict } from '../progressIndex';
import { alpha, colors, fonts } from '../theme';
import { tr } from '../i18n';

const W = 300;
const H = 84;

function Spark({ points }: { points: number[] }) {
  const pts = points.slice(-12);
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const x = (i: number) => (i / (pts.length - 1)) * (W - 8) + 4;
  const y = (v: number) => H - 8 - ((v - min) / span) * (H - 20);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="idxFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.accent} stopOpacity={0.28} />
          <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={`${line} L${x(pts.length - 1)} ${H} L${x(0)} ${H} Z`} fill="url(#idxFill)" />
      <Path d={line} stroke={colors.accent} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </Svg>
  );
}

export function IndexHero({ index, status, style, steps }: { index: StrengthIndex | null; status?: Status | null; style?: any; steps?: { text: string; done: boolean }[] }) {
  const [how, setHow] = useState(false);
  if (!index || index.points.length < 4) {
    return (
      <View style={[st.hero, style]}>
        <Text style={st.cap}>{tr("Індекс сили")}</Text>
        <Text style={st.wait}>{tr("З'явиться на четвертому тижні тренувань з вагою: тоді буде з чим порівнювати.")}</Text>
        {steps?.length ? (
          <View style={{ gap: 8, marginTop: 12 }}>
            {steps.map((s) => (
              <View key={s.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[st.step, s.done && { backgroundColor: colors.accent, borderColor: colors.accent }]}>{s.done ? <Icon name="check" size={12} color={colors.onAccent} stroke={3} /> : null}</View>
                <Text style={[st.stepText, s.done && { color: colors.ink }]}>{s.text}</Text>
              </View>
            ))}
          </View>
        ) : status ? (
          <View style={st.status}>
            <View style={[st.dot, { backgroundColor: TONE[status.tone] }]} />
            <Text style={st.statusText}><Text style={{ color: TONE[status.tone], fontWeight: '800' }}>{status.word}.</Text> {status.why}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  const d = index.d30;
  const sinceStart = index.now - 100;
  return (
    <View style={[st.hero, style]}>
      <View style={st.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.cap}>{tr("Сила від старту")}</Text>
          <Text style={[st.big, sinceStart < 0 && { color: colors.down }]}>{sinceStart >= 0 ? `+${sinceStart}` : `−${-sinceStart}`}<Text style={st.pct}> %</Text></Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          {d !== null ? (
            <View style={[st.delta, { backgroundColor: alpha(d < 0 ? colors.down : colors.accent, 0.14) }]}>
              <Text style={[st.deltaText, { color: d < 0 ? colors.down : colors.accent }]}>
                {d > 0 ? `▲ +${d}` : d < 0 ? `▼ ${d}` : '0'} {tr("за 4 тижні")}
              </Text>
            </View>
          ) : null}
          <Text style={st.since}>{tr("індекс {0} · 100 = старт", index.now)}</Text>
        </View>
      </View>
      {status ? (
        <View style={st.status}>
          <View style={[st.dot, { backgroundColor: TONE[status.tone] }]} />
          <Text style={st.statusText}><Text style={{ color: TONE[status.tone], fontWeight: '800' }}>{status.word}.</Text> {status.why}</Text>
        </View>
      ) : null}
      <Spark points={index.points} />
      <Tap onPress={() => setHow((v) => !v)} style={st.howBtn} accessibilityRole="button">
        <Text style={st.howText}>{tr("Як це рахується")}</Text>
        <Icon name={how ? 'down' : 'right'} size={14} color={colors.faint} />
      </Tap>
      {how ? (
        <Text style={st.howBody}>
          {tr("100 — це твій перший тиждень. Щотижня індекс змінюється на стільки відсотків, на скільки в середньому виріс або впав розрахунковий максимум у всіх твоїх вправах з вагою. Зараз у розрахунку вправ: {0}.", index.exercises)}
        </Text>
      ) : null}
    </View>
  );
}

const TONE = { good: colors.accent, calm: colors.ink, warn: '#FFB020' } as const;

const ICONS: Record<Verdict['kind'], IconName> = { stall: 'repeat', muscle: 'layers', regular: 'zap', drop: 'down', grow: 'star' };

export function Verdicts({ list, onOpenExercise, style }: { list: Verdict[]; onOpenExercise: (id: string) => void; style?: any }) {
  if (!list.length) return null;
  return (
    <View style={[st.list, style]}>
      {list.map((v, i) => {
        const good = v.kind === 'grow';
        const body = (
          <>
            <View style={[st.ico, { backgroundColor: alpha(good ? colors.accent : colors.ink, good ? 0.16 : 0.08) }]}>
              <Icon name={ICONS[v.kind]} size={18} color={good ? colors.accent : colors.ink} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.vTitle}>{v.title}</Text>
              <Text style={st.vText}>{v.text}</Text>
            </View>
            {v.exerciseId ? <Icon name="right" size={16} color={colors.faint} /> : null}
          </>
        );
        const rowStyle = [st.vRow, i < list.length - 1 && st.vDivider];
        return v.exerciseId ? (
          <Tap key={i} onPress={() => onOpenExercise(v.exerciseId!)} style={rowStyle} accessibilityRole="button">{body}</Tap>
        ) : (
          <View key={i} style={rowStyle}>{body}</View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  step: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.muted, fontSize: 14, flex: 1 },
  pct: { fontSize: 22, color: colors.muted, fontFamily: fonts.displayMedium },
  hero: { marginHorizontal: 16, padding: 18, paddingBottom: 12, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: alpha(colors.accent, 0.28), overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cap: { color: colors.accent, fontSize: 13, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  big: { color: colors.ink, fontFamily: fonts.display, fontSize: 76, lineHeight: 80, letterSpacing: -3, marginTop: 2 },
  delta: { height: 30, paddingHorizontal: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  deltaText: { fontSize: 13, fontWeight: '800' },
  since: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  status: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 6, marginBottom: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  statusText: { flex: 1, color: colors.muted, fontSize: 14, lineHeight: 20 },
  wait: { color: colors.muted, fontSize: 15, lineHeight: 21, marginTop: 8, marginBottom: 6 },
  howBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, alignSelf: 'flex-start' },
  howText: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  howBody: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 },
  list: { marginHorizontal: 16, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  vRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  vDivider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  ico: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  vTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', lineHeight: 20 },
  vText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
});
