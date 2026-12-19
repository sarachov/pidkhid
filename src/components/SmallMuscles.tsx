// «Дрібні м'язи» в кінці тренування: що давно не робив, і кілька вправ на кожен, які додаються одним дотиком.
// Замінило старі галочки «Додатково» (прес, шия, передпліччя, поперек): там нічого не записувалось, тут — справжні підходи.
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Exercise } from '../data/exercises';
import { regionsOf, type Region } from '../data/muscleRegions';
import { useStore } from '../store';
import { alpha, colors, radius } from '../theme';
import { tr } from '../i18n';
import { ExerciseThumb } from './ExerciseArt';
import { Icon } from './Icon';
import { MuscleMap, type Muscle } from './MuscleMap';
import { Tap } from './ui';

type Spot = { id: string; name: string; hit: (ex: Exercise) => boolean; map: Muscle[]; side: 'front' | 'back'; picks: string[] };

const by = (r: Region) => (ex: Exercise) => (regionsOf(ex)[r] ?? 0) >= 1;

const SPOTS: Spot[] = [
  { id: 'abs', name: tr("Прес"), hit: by('abs'), map: ['abs'], side: 'front', picks: ['crunch', 'hanging-raise', 'cable-crunch', 'ab-wheel', 'machine-crunch'] },
  { id: 'obliques', name: tr("Косі м’язи"), hit: by('obliques'), map: ['abs'], side: 'front', picks: ['russian-twist', 'woodchop', 'cable-side-bend', 'hanging-oblique', 'side-plank'] },
  { id: 'deltRear', name: tr("Задня дельта"), hit: by('deltRear'), map: ['delts'], side: 'back', picks: ['face-pull', 'rear-delt', 'reverse-pec', 'cable-rear'] },
  { id: 'traps', name: tr("Трапеції"), hit: by('traps'), map: ['traps'], side: 'back', picks: ['bb-shrug', 'db-shrug', 'machine-shrug', 'cable-shrug'] },
  { id: 'forearms', name: tr("Передпліччя"), hit: by('forearms'), map: ['forearms'], side: 'front', picks: ['wrist-curl', 'db-reverse-wrist', 'reverse-curl', 'farmer-hold', 'wrist-roller'] },
  { id: 'calves', name: tr("Литки"), hit: by('calves'), map: ['calves'], side: 'back', picks: ['calf-raise', 'calf-seated', 'smith-calf-raise', 'db-calf-raise', 'donkey-calf'] },
  { id: 'lowerBack', name: tr("Поперек"), hit: by('lowerBack'), map: ['lowerBack'], side: 'back', picks: ['hyperext', 'back-ext-machine', 'reverse-hyper'] },
  { id: 'hips', name: tr("Привідні й відвідні"), hit: by('hips'), map: ['adductors', 'abductors'], side: 'front', picks: ['adductor', 'abductor', 'cable-adduction', 'side-abduction'] },
  { id: 'neck', name: tr("Шия"), hit: (ex) => ex.group === 'neck', map: ['neck'], side: 'front', picks: ['neck-flex', 'neck-ext', 'neck-side', 'neck-machine'] },
];

const DAY = 86400000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

export function SmallMuscles({ date, onMore }: { date: string; onMore: () => void }) {
  const { sessions, exerciseById, planFor, addToPlan, historyOf } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  // на широкому екрані плитки рядами: стрічку мишкою гортати незручно
  const wide = useWindowDimensions().width >= 900;
  const plan = planFor(date);

  // коли кожен м'яз робився востаннє (до цього дня, щоб плитки не стрибали, поки додаєш)
  const last = useMemo(() => {
    const out: Record<string, string> = {};
    const memo = new Map<string, string[]>();
    for (const s of sessions) {
      if (s.date >= date) continue;
      let hit = memo.get(s.exerciseId);
      if (!hit) {
        const ex = exerciseById(s.exerciseId);
        hit = ex ? SPOTS.filter((p) => p.hit(ex)).map((p) => p.id) : [];
        memo.set(s.exerciseId, hit);
      }
      for (const id of hit) if (!out[id] || out[id] < s.date) out[id] = s.date;
    }
    return out;
  }, [sessions, exerciseById, date]);

  // спершу те, що найдовше не робив
  const spots = useMemo(
    () => [...SPOTS].sort((a, b) => (last[a.id] ?? '0000') .localeCompare(last[b.id] ?? '0000')),
    [last],
  );

  const inToday = (p: Spot) => plan.some((id) => { const ex = exerciseById(id); return !!ex && p.hit(ex); });
  const ago = (p: Spot) => {
    if (inToday(p)) return tr("уже сьогодні");
    const d = last[p.id];
    if (!d) return tr("ще не робив");
    const n = daysBetween(d, date);
    return n <= 1 ? tr("учора") : tr("{0} дн. тому", n);
  };
  const stale = (p: Spot) => !inToday(p) && (!last[p.id] || daysBetween(last[p.id], date) >= 10);

  const sel = spots.find((p) => p.id === open);
  // вправи: спершу ті, що вже робив, далі за нашим порядком
  const picks = sel
    ? sel.picks.map((id) => exerciseById(id)).filter((e): e is Exercise => !!e)
        .map((e, i) => ({ e, i, n: historyOf(e.id).length }))
        .sort((a, b) => (b.n > 0 ? 1 : 0) - (a.n > 0 ? 1 : 0) || a.i - b.i)
    : [];

  return (
    <View style={st.wrap}>
      <ScrollView horizontal={!wide} scrollEnabled={!wide} showsHorizontalScrollIndicator={false} contentContainerStyle={[st.strip, wide && st.rows]} style={st.stripBox}>
        {spots.map((p) => {
          const on = open === p.id;
          const done = inToday(p);
          return (
            <Tap
              key={p.id}
              onPress={() => setOpen(on ? null : p.id)}
              style={[st.tile, wide && st.tileWide, on && st.tileOn]}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={`${p.name}, ${ago(p)}`}
            >
              <View style={st.map}>
                <MuscleMap primary={p.map} color={done ? colors.up : colors.accent} height={76} side={p.side} legend={false} />
              </View>
              <Text style={st.name} numberOfLines={2}>{p.name}</Text>
              <Text style={[st.ago, stale(p) && { color: colors.accent }, done && { color: colors.up }]} numberOfLines={1}>{ago(p)}</Text>
              {done ? <View style={st.badge}><Icon name="check" size={11} color={colors.bg} stroke={3.4} /></View> : null}
            </Tap>
          );
        })}
      </ScrollView>

      {sel ? (
        <View style={st.panel}>
          {picks.map(({ e, n }) => {
            const added = plan.includes(e.id);
            return (
              <Tap
                key={e.id}
                onPress={() => (added ? null : addToPlan(date, e.id))}
                style={st.pick}
                accessibilityRole="button"
                accessibilityState={{ selected: added }}
                accessibilityLabel={added ? tr("{0}, уже в тренуванні", e.name) : tr("Додати {0}", e.name)}
              >
                <ExerciseThumb ex={e} width={52} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={st.pickName} numberOfLines={2}>{e.name}</Text>
                  <Text style={st.pickSub}>{added ? tr("у тренуванні") : n ? tr("робив {0} раз", n) : tr("ще не пробував")}</Text>
                </View>
                <View style={[st.plus, added && st.plusOn]}>
                  <Icon name={added ? 'check' : 'plus'} size={18} color={added ? colors.bg : colors.accent} stroke={2.8} />
                </View>
              </Tap>
            );
          })}
          <Tap onPress={onMore} style={st.more} accessibilityRole="button">
            <Text style={st.moreText}>{tr("Інша вправа з каталогу")}</Text>
            <Icon name="right" size={16} color={colors.muted} />
          </Tap>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 10 },
  stripBox: { flexGrow: 0 },
  strip: { gap: 8, paddingHorizontal: 16 },
  rows: { flexDirection: 'row', flexWrap: 'wrap', width: '100%' },
  tileWide: { width: '18.8%' },
  tile: {
    width: 112, minHeight: 150, alignItems: 'center', gap: 4,
    paddingTop: 10, paddingBottom: 10, paddingHorizontal: 6,
    borderRadius: radius.l, backgroundColor: colors.surface, borderWidth: 1, borderColor: 'transparent',
  },
  tileOn: { borderColor: alpha(colors.accent, 0.7), backgroundColor: alpha(colors.accent, 0.08) },
  map: { height: 80, justifyContent: 'center' },
  name: { color: colors.ink, fontSize: 13, fontWeight: '800', textAlign: 'center', lineHeight: 16 },
  ago: { color: colors.faint, fontSize: 12, fontWeight: '600' },
  badge: { position: 'absolute', top: 8, right: 8, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.up, alignItems: 'center', justifyContent: 'center' },
  panel: { marginHorizontal: 16, borderRadius: radius.l, backgroundColor: colors.surface, paddingVertical: 6, borderWidth: 1, borderColor: alpha(colors.accent, 0.25) },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  pickName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  pickSub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  plus: { width: 38, height: 38, borderRadius: 19, borderWidth: 1.5, borderColor: alpha(colors.accent, 0.6), alignItems: 'center', justifyContent: 'center' },
  plusOn: { backgroundColor: colors.up, borderColor: colors.up },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  moreText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
});
