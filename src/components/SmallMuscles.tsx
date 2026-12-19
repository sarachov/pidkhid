// «Дрібні м'язи» в кінці тренування: на кожен м'яз одна готова вправа з Цезарем у русі.
// Зверху те, що найдовше не робив. «+» додає вправу як звичайну (з підходами), «інша» гортає варіанти.
// Замінило старі галочки «Додатково»: там нічого не записувалось.
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Exercise } from '../data/exercises';
import { regionsOf, type Region } from '../data/muscleRegions';
import { useStore } from '../store';
import { alpha, colors, fonts, radius } from '../theme';
import { tr } from '../i18n';
import { ExercisePic } from './ExerciseArt';
import { Icon } from './Icon';
import { Tap } from './ui';

type Spot = { id: string; name: string; regions: Region[]; picks: string[] };

const SPOTS: Spot[] = [
  { id: 'abs', name: tr("Прес"), regions: ['abs', 'obliques'], picks: ['crunch', 'hanging-raise', 'cable-crunch', 'ab-wheel', 'bicycle', 'cable-side-bend', 'machine-crunch', 'bb-standing-twist'] },
  { id: 'calves', name: tr("Литки"), regions: ['calves'], picks: ['calf-raise', 'calf-seated', 'db-calf-raise', 'bb-calf'] },
  { id: 'deltRear', name: tr("Задня дельта"), regions: ['deltRear'], picks: ['face-pull', 'rear-delt', 'reverse-pec', 'cable-rear'] },
  { id: 'traps', name: tr("Трапеції"), regions: ['traps'], picks: ['bb-shrug', 'db-shrug', 'cable-shrug'] },
  { id: 'forearms', name: tr("Передпліччя"), regions: ['forearms'], picks: ['cable-wrist-curl', 'behind-wrist-curl', 'cable-reverse-curl', 'wrist-curl', 'farmer-hold'] },
  { id: 'lowerBack', name: tr("Поперек"), regions: ['lowerBack'], picks: ['hyperext', 'back-ext-machine', 'good-morning'] },
];

const hits = (p: Spot, ex: Exercise) => { const r = regionsOf(ex); return p.regions.some((x) => (r[x] ?? 0) >= 1); };
/** Плавне затемнення згори під підписом: смуги, кожна прозоріша */
const SHADE = [0.2, 0.17, 0.14, 0.11, 0.08, 0.05, 0.03];
const DAY = 86400000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export function SmallMuscles({ date }: { date: string }) {
  const { sessions, exerciseById, planFor, addToPlan, historyOf } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  const wide = useWindowDimensions().width >= 900;
  const plan = planFor(date);

  // коли кожен м'яз робився востаннє (до цього дня, щоб картки не стрибали, поки додаєш)
  const last = useMemo(() => {
    const out: Record<string, string> = {};
    const memo = new Map<string, string[]>();
    for (const s of sessions) {
      if (s.date >= date) continue;
      let hit = memo.get(s.exerciseId);
      if (!hit) {
        const ex = exerciseById(s.exerciseId);
        hit = ex ? SPOTS.filter((p) => hits(p, ex)).map((p) => p.id) : [];
        memo.set(s.exerciseId, hit);
      }
      for (const id of hit) if (!out[id] || out[id] < s.date) out[id] = s.date;
    }
    return out;
  }, [sessions, exerciseById, date]);

  const spots = useMemo(() => [...SPOTS].sort((a, b) => (last[a.id] ?? '0').localeCompare(last[b.id] ?? '0')), [last]);

  const cards = spots.map((p) => {
    const list = p.picks.map((id) => exerciseById(id)).filter((e): e is Exercise => !!e);
    // спершу те, що вже робив
    const sorted = [...list].sort((a, b) => (historyOf(b.id).length ? 1 : 0) - (historyOf(a.id).length ? 1 : 0));
    const inPlan = plan.map((id) => exerciseById(id)).find((e): e is Exercise => !!e && hits(p, e));
    const ex = inPlan ?? sorted[(turn[p.id] ?? 0) % sorted.length];
    const d = last[p.id];
    const n = d ? daysBetween(d, date) : null;
    const when = inPlan ? tr("сьогодні") : n == null ? tr("давно") : n <= 1 ? tr("учора") : tr("{0} дн.", n);
    return { p, ex, inPlan: !!inPlan, when, stale: !inPlan && (n == null || n >= 10), more: sorted.length > 1 };
  });

  const body = cards.map(({ p, ex, inPlan, when, stale, more }) => (
    <View key={p.id} style={[st.card, wide ? st.cardWide : st.cardStrip, inPlan && st.cardDone]}>
      <Tap
        onPress={() => (inPlan ? null : addToPlan(date, ex.id))}
        style={st.pic}
        accessibilityRole="button"
        accessibilityLabel={inPlan ? tr("{0}, уже в тренуванні", ex.name) : tr("Додати {0}", ex.name)}
      >
        <ExercisePic id={ex.id} />
        {SHADE.map((o, i) => <View key={i} pointerEvents="none" style={[st.band, { top: `${i * 6}%`, backgroundColor: `rgba(0,0,0,${o})` }]} />)}
        <Text style={st.muscle}>{p.name}</Text>
        <Text style={[st.when, (stale || inPlan) && st.whenHot]}>{when}</Text>
        <View style={st.plus}>
          <Icon name={inPlan ? 'check' : 'plus'} size={18} color={colors.onAccent} stroke={3} />
        </View>
      </Tap>
      <View style={st.foot}>
        <Text style={st.name} numberOfLines={2}>{ex.name}</Text>
        {more && !inPlan ? (
          <Tap onPress={() => setTurn((t) => ({ ...t, [p.id]: (t[p.id] ?? 0) + 1 }))} hitSlop={8} style={st.swap} accessibilityRole="button" accessibilityLabel={tr("Інша вправа на {0}", p.name.toLowerCase())}>
            <Icon name="repeat" size={15} color={colors.muted} />
          </Tap>
        ) : null}
      </View>
    </View>
  ));

  return wide
    ? <View style={[st.box, st.grid]}>{body}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.box} style={{ flexGrow: 0 }}>{body}</ScrollView>;
}

const st = StyleSheet.create({
  box: { gap: 10, paddingHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { borderRadius: radius.l, backgroundColor: colors.surface, overflow: 'hidden', borderWidth: 1, borderColor: alpha(colors.accent, 0.14) },
  cardStrip: { width: 164 },
  cardWide: { width: '31.9%' },
  cardDone: { borderColor: alpha(colors.accent, 0.6) },
  pic: { width: '100%', aspectRatio: 1 },
  band: { position: 'absolute', left: 0, right: 0, height: '6%' },
  muscle: { position: 'absolute', left: 12, top: 10, color: '#F4E7C8', fontFamily: fonts.display, fontSize: 17, letterSpacing: 0.3, textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  when: { position: 'absolute', left: 12, top: 33, color: 'rgba(244,231,200,0.75)', fontSize: 12, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 6 },
  whenHot: { color: colors.accent },
  plus: { position: 'absolute', right: 10, bottom: 10, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10, minHeight: 58 },
  name: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '700', lineHeight: 18 },
  swap: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha('#FFFFFF', 0.06) },
});
