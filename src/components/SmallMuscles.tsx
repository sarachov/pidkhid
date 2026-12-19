// «Відстає за тиждень» в кінці тренування.
// Перевіряємо всі частини м'язів (src/data/muscleRegions.ts) за останні 7 днів разом із тим, що заплановано сьогодні,
// і показуємо до 3, які мають менше половини орієнтира підходів. Кожна — з причиною в цифрах і однією вправою,
// яку «+» додає в тренування як звичайну. Замінило старі галочки «Додатково».
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Exercise } from '../data/exercises';
import { regionsOf, type Region } from '../data/muscleRegions';
import { templateById } from '../data/templates';
import { useStore } from '../store';
import { alpha, colors, radius } from '../theme';
import { tr } from '../i18n';
import { shiftDate, workSets } from '../utils';
import { ExerciseThumb } from './ExerciseArt';
import { Icon } from './Icon';
import { Tap } from './ui';

/** Орієнтир робочих підходів за 7 днів (нижня межа звичних діапазонів; основний м'яз = 1, допоміжний = 0,5) */
const TARGET: Record<Region, number> = {
  quads: 10, hamstrings: 8, glutes: 8, hips: 4, calves: 8,
  lats: 10, midBack: 8, traps: 6, lowerBack: 4,
  deltFront: 4, deltSide: 8, deltRear: 6,
  biceps: 8, triceps: 8, forearms: 4,
  chestUpper: 6, chestMid: 6, chestLower: 3,
  abs: 6, obliques: 3,
};

/** Що додати наприкінці: лише ізольовані вправи з Цезарем, без важких базових */
const PICKS: Partial<Record<Region, string[]>> = {
  deltSide: ['lateral', 'cable-lateral', 'machine-lateral'],
  deltRear: ['face-pull', 'rear-delt', 'reverse-pec', 'cable-rear'],
  deltFront: ['bb-front-raise', 'front-raise'],
  calves: ['calf-raise', 'calf-seated', 'db-calf-raise', 'bb-calf'],
  abs: ['crunch', 'hanging-raise', 'cable-crunch', 'ab-wheel', 'machine-crunch'],
  obliques: ['cable-side-bend', 'bicycle', 'bb-standing-twist'],
  traps: ['bb-shrug', 'db-shrug', 'cable-shrug'],
  forearms: ['cable-wrist-curl', 'behind-wrist-curl', 'cable-reverse-curl'],
  lowerBack: ['hyperext', 'back-ext-machine'],
  biceps: ['cable-curl', 'hammer', 'db-curl'],
  triceps: ['rope-pushdown', 'pushdown'],
  hips: ['adductor', 'abductor'],
  hamstrings: ['leg-curl'],
  quads: ['leg-ext'],
  glutes: ['hip-thrust'],
  chestMid: ['pec-deck'],
  chestLower: ['crossover'],
  lats: ['straight-pulldown', 'db-pullover'],
  midBack: ['chest-row', 'machine-row', 'cable-row'],
  chestUpper: ['crossover-low', 'incline-flyes'],
};

const NAME: Record<Region, string> = {
  quads: tr("Квадрицепс"), hamstrings: tr("Задня поверхня стегна"), glutes: tr("Сідниці"), hips: tr("Привідні й відвідні"), calves: tr("Литки"),
  lats: tr("Широчайші"), midBack: tr("Середина спини"), traps: tr("Трапеції"), lowerBack: tr("Поперек"),
  deltFront: tr("Передня дельта"), deltSide: tr("Середня дельта"), deltRear: tr("Задня дельта"),
  biceps: tr("Біцепс"), triceps: tr("Трицепс"), forearms: tr("Передпліччя"),
  chestUpper: tr("Верх грудей"), chestMid: tr("Середина грудей"), chestLower: tr("Низ грудей"),
  abs: tr("Прес"), obliques: tr("Косі м’язи"),
};

/** Порядок кнопок «вибери сам»: зверху вниз по тілу */
const ORDER: Region[] = ['chestUpper', 'chestMid', 'chestLower', 'deltFront', 'deltSide', 'deltRear', 'traps', 'lats', 'midBack', 'lowerBack',
  'biceps', 'triceps', 'forearms', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'hips', 'calves'];

const DAY = 86400000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

type Lag = { r: Region; done: number; ratio: number; lastMain?: string; picks: Exercise[] };

export function SmallMuscles({ date, onOpen }: { date: string; onOpen: (id: string) => void }) {
  const { sessions, workouts, exerciseById, planFor, addToPlan, historyOf, workoutOn } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  // що вже натиснув: лишається на місці з галочкою, хоч план тепер цей м'яз і покриває
  const [kept, setKept] = useState<Record<string, string>>({});
  // м'язи, які вибрав сам
  const [chosen, setChosen] = useState<Region[]>([]);
  const [picking, setPicking] = useState(false);
  const plan = planFor(date);
  const typeId = workoutOn(date)?.typeId ?? 'free';

  const result = useMemo(() => {
    const from = shiftDate(date, -6);
    const done: Partial<Record<Region, number>> = {};
    const byDay: Record<string, Partial<Record<Region, number>>> = {};
    const lastMain: Partial<Record<Region, string>> = {};
    const loggedToday = new Set<string>();
    let first = '9999';
    for (const s of sessions) {
      if (s.date > date) continue;
      if (s.date < first) first = s.date;
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      const n = workSets(s.sets).length;
      if (!n) continue;
      const rg = regionsOf(ex);
      for (const [r, w] of Object.entries(rg) as [Region, number][]) {
        if (w >= 1 && (!lastMain[r] || lastMain[r]! < s.date)) lastMain[r] = s.date;
        if (s.date >= from) done[r] = (done[r] ?? 0) + n * w;
        (byDay[s.date] ??= {})[r] = (byDay[s.date][r] ?? 0) + n * w;
      }
      if (s.date === date) loggedToday.add(s.exerciseId);
    }
    // сьогоднішній план, ще не записаний, рахуємо за ціллю програми
    const targets = templateById(typeId).targets ?? {};
    const mainToday = new Set<Region>();
    for (const id of plan) {
      const ex = exerciseById(id);
      if (!ex) continue;
      const rg = regionsOf(ex);
      for (const [r, w] of Object.entries(rg) as [Region, number][]) {
        if (w >= 1) mainToday.add(r);
        if (!loggedToday.has(id)) done[r] = (done[r] ?? 0) + (targets[id]?.sets ?? 3) * w;
      }
    }
    const workoutsSoFar = workouts.filter((w) => w.date <= date).length;
    const young = first === '9999' || daysBetween(first, date) < 7 || workoutsSoFar < 3;

    const y1 = byDay[shiftDate(date, -1)] ?? {};
    const y2 = byDay[shiftDate(date, -2)] ?? {};
    const lags: Lag[] = [];
    for (const r of Object.keys(TARGET) as Region[]) {
      const picks = (PICKS[r] ?? []).map((id) => exerciseById(id)).filter((e): e is Exercise => !!e);
      if (!picks.length) continue;
      const d = done[r] ?? 0;
      const ratio = d / TARGET[r];
      if (ratio >= 0.5) continue;
      if (mainToday.has(r)) continue;
      // ще не відновився
      if ((y1[r] ?? 0) >= 3 || (y2[r] ?? 0) >= 6) continue;
      lags.push({ r, done: d, ratio, lastMain: lastMain[r], picks });
    }
    lags.sort((a, b) => a.ratio - b.ratio || (a.lastMain ?? '0').localeCompare(b.lastMain ?? '0'));
    return { young, lags: lags.slice(0, 3), done, lastMain };
  }, [sessions, workouts, exerciseById, plan, typeId, date]);

  const lagOf = (r: Region): Lag => {
    const d = result.done[r] ?? 0;
    return { r, done: d, ratio: d / TARGET[r], lastMain: result.lastMain[r], picks: (PICKS[r] ?? []).map((id) => exerciseById(id)).filter((e): e is Exercise => !!e) };
  };
  // підказки (ті, що вже натиснув, лишаються, навіть коли перестали відставати), потім вибрані самим
  const tips = result.young ? [] : result.lags.map((l) => l.r);
  const auto = [...new Set([...(Object.keys(kept) as Region[]).filter((r) => !chosen.includes(r)), ...tips])].slice(0, Math.max(3, Object.keys(kept).length));
  const shown = [...auto, ...chosen.filter((r) => !auto.includes(r))].map(lagOf);
  const toggle = (r: Region) => setChosen((c) => (c.includes(r) ? c.filter((x) => x !== r) : [...c, r]));

  const reason = (l: Lag) => {
    const x = Math.floor(l.done);
    if (x > 0 || chosen.includes(l.r)) return tr("{0} з ~{1} підх. за 7 днів", x, TARGET[l.r]);
    if (l.lastMain) return tr("не було {0} дн.", daysBetween(l.lastMain, date));
    return tr("ще не робив");
  };

  return (
    <View style={st.card}>
      {!shown.length ? (
        <View style={st.note}>
          <Icon name="check" size={16} color={colors.accent} stroke={3} />
          <Text style={st.noteText}>{result.young ? tr("Підказки з’являться після тижня записів") : tr("За 7 днів жоден м’яз не відстає")}</Text>
        </View>
      ) : null}
      {shown.map((l, i) => {
        const keptId = kept[l.r];
        const added = !!keptId;
        // спершу те, що робив за останні 60 днів, далі за нашим порядком
        const recent = shiftDate(date, -60);
        const order = [...l.picks]
          .filter((e) => !plan.includes(e.id))
          .map((e, k) => ({ e, k, d: historyOf(e.id)[0]?.date ?? '' }))
          .sort((a, b) => ((b.d >= recent ? b.d : '') .localeCompare(a.d >= recent ? a.d : '')) || a.k - b.k)
          .map((x) => x.e);
        const ex = added ? exerciseById(keptId) : order[(turn[l.r] ?? 0) % Math.max(1, order.length)];
        if (!ex) return null;
        return (
          <View key={l.r} style={[st.row, (i > 0) && st.sep, added && st.rowAdded]}>
            <Tap onPress={() => onOpen(ex.id)} style={st.thumb} accessibilityRole="button" accessibilityLabel={ex.name}>
              <ExerciseThumb ex={ex} width={48} />
            </Tap>
            <Tap onPress={() => onOpen(ex.id)} style={{ flex: 1, minWidth: 0 }} accessibilityRole="button">
              <Text style={st.why} numberOfLines={1}>
                <Text style={st.region}>{NAME[l.r]}</Text>
                {'  ·  '}{added ? tr("додано в тренування") : reason(l)}
              </Text>
              <Text style={st.name} numberOfLines={1}>{ex.name}</Text>
            </Tap>
            {!added && order.length > 1 ? (
              <Tap onPress={() => setTurn((t) => ({ ...t, [l.r]: (t[l.r] ?? 0) + 1 }))} hitSlop={8} style={st.swap} accessibilityRole="button" accessibilityLabel={tr("Інша вправа на {0}", NAME[l.r].toLowerCase())}>
                <Icon name="repeat" size={15} color={colors.muted} />
              </Tap>
            ) : null}
            <Tap
              onPress={() => { if (added) return; addToPlan(date, ex.id); setKept((k) => ({ ...k, [l.r]: ex.id })); }}
              hitSlop={6}
              style={[st.plus, added && st.plusOn]}
              accessibilityRole="button"
              accessibilityLabel={added ? tr("{0}, уже в тренуванні", ex.name) : tr("Додати {0}", ex.name)}
            >
              <Icon name={added ? 'check' : 'plus'} size={18} color={added ? colors.accent : colors.onAccent} stroke={3} />
            </Tap>
          </View>
        );
      })}
      <View style={st.choose}>
        <Tap onPress={() => setPicking((x) => !x)} style={st.chooseHead} accessibilityRole="button" accessibilityState={{ expanded: picking }}>
          <Icon name="plus" size={15} color={colors.accent} stroke={2.6} />
          <Text style={st.chooseTitle}>{tr("Або вибери м’яз сам")}</Text>
          <Icon name={picking ? 'up' : 'down'} size={16} color={colors.muted} />
        </Tap>
        {picking ? <View style={st.chips}>
          {ORDER.filter((r) => PICKS[r]?.length).map((r) => {
            const on = shown.some((l) => l.r === r);
            const fixed = auto.includes(r);
            return (
              <Tap
                key={r}
                onPress={() => (fixed ? null : toggle(r))}
                style={[st.chip, on && st.chipOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[st.chipText, on && st.chipTextOn]}>{NAME[r]}</Text>
              </Tap>
            );
          })}
        </View> : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 16, borderRadius: radius.l, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, minHeight: 68 },
  sep: { borderTopWidth: 1, borderTopColor: colors.hair },
  rowAdded: { backgroundColor: alpha(colors.accent, 0.06) },
  thumb: { width: 48, height: 48, borderRadius: 10, overflow: 'hidden' },
  why: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  region: { color: colors.accent, fontWeight: '800' },
  name: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 2 },
  swap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha('#FFFFFF', 0.06) },
  plus: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  plusOn: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.accent },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52 },
  choose: { borderTopWidth: 1, borderTopColor: colors.hair, paddingHorizontal: 12, paddingBottom: 4, backgroundColor: alpha('#000000', 0.12) },
  chooseHead: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46 },
  chooseTitle: { flex: 1, color: colors.muted, fontSize: 14, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 10 },
  chip: { height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: 'center', backgroundColor: alpha('#FFFFFF', 0.05), borderWidth: 1, borderColor: 'transparent' },
  chipOn: { borderColor: alpha(colors.accent, 0.7), backgroundColor: alpha(colors.accent, 0.1) },
  chipText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: colors.accent },
  noteText: { color: colors.muted, fontSize: 13, flex: 1 },
});
