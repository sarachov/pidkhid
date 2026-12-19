// «Відстає за тиждень» в кінці тренування.
// Перевіряємо всі частини м'язів (src/data/muscleRegions.ts) за останні 7 днів разом із тим, що заплановано сьогодні,
// і показуємо до 3, які мають менше половини орієнтира підходів. Кожна — з причиною в цифрах і однією вправою,
// яку «+» додає в тренування як звичайну. Замінило старі галочки «Додатково».
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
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
  lats: 10, midBack: 8, traps: 6, lowerBack: 4, neck: 4,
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
  neck: ['neck-flex', 'neck-ext', 'neck-side', 'neck-harness', 'neck-machine'],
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
  lats: tr("Широчайші"), midBack: tr("Середина спини"), traps: tr("Трапеції"), neck: tr("Шия"), lowerBack: tr("Поперек"),
  deltFront: tr("Передня дельта"), deltSide: tr("Середня дельта"), deltRear: tr("Задня дельта"),
  biceps: tr("Біцепс"), triceps: tr("Трицепс"), forearms: tr("Передпліччя"),
  chestUpper: tr("Верх грудей"), chestMid: tr("Середина грудей"), chestLower: tr("Низ грудей"),
  abs: tr("Прес"), obliques: tr("Косі м’язи"),
};

/** Вкладки вибору: частини тіла та їхні м'язи */
const GROUPS: { id: string; name: string; regions: Region[] }[] = [
  { id: 'chest', name: tr("Груди"), regions: ['chestUpper', 'chestMid', 'chestLower'] },
  { id: 'shoulders', name: tr("Плечі"), regions: ['deltFront', 'deltSide', 'deltRear', 'traps'] },
  { id: 'neck', name: tr("Шия"), regions: ['neck'] },
  { id: 'back', name: tr("Спина"), regions: ['lats', 'midBack', 'lowerBack'] },
  { id: 'arms', name: tr("Руки"), regions: ['biceps', 'triceps', 'forearms'] },
  { id: 'core', name: tr("Прес"), regions: ['abs', 'obliques'] },
  { id: 'legs', name: tr("Ноги"), regions: ['quads', 'hamstrings', 'glutes', 'hips', 'calves'] },
];

const DAY = 86400000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

type Lag = { r: Region; done: number; ratio: number; lastMain?: string; picks: Exercise[] };

export function SmallMuscles({ date, onOpen }: { date: string; onOpen: (id: string) => void }) {
  const { sessions, workouts, exerciseById, planFor, addToPlan, removeExercise, historyOf, workoutOn } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  // що вже натиснув: лишається на місці з галочкою, хоч план тепер цей м'яз і покриває
  const [kept, setKept] = useState<Record<string, string>>({});
  // м'язи, які вибрав сам
  const [chosen, setChosen] = useState<Region[]>([]);
  // підказки, які прибрав хрестиком
  const [hidden, setHidden] = useState<Region[]>([]);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<string | null>(null);
  const wide = useWindowDimensions().width >= 900;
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
      // шию підказка не нав'язує, її беруть самі
      if (!picks.length || r === 'neck') continue;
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
  const tips = result.young ? [] : result.lags.map((l) => l.r).filter((r) => !hidden.includes(r));
  const auto = [...new Set([...(Object.keys(kept) as Region[]).filter((r) => !chosen.includes(r)), ...tips])].slice(0, Math.max(3, Object.keys(kept).length));
  const shown = [...auto, ...chosen.filter((r) => !auto.includes(r))].map(lagOf);
  const lagging = (r: Region) => (result.done[r] ?? 0) / TARGET[r] < 0.5;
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
              onPress={() => {
                if (!added) { addToPlan(date, ex.id); setKept((k) => ({ ...k, [l.r]: ex.id })); return; }
                // назад можна, поки в цій вправі нема жодного записаного підходу
                if (sessions.some((s) => s.date === date && s.exerciseId === ex.id)) return;
                removeExercise(date, ex.id);
                setKept((k) => { const n = { ...k }; delete n[l.r]; return n; });
              }}
              hitSlop={6}
              style={[st.plus, added && st.plusOn]}
              accessibilityRole="button"
              accessibilityLabel={added ? tr("Прибрати {0} з тренування", ex.name) : tr("Додати {0}", ex.name)}
            >
              <Icon name={added ? 'check' : 'plus'} size={18} color={added ? colors.accent : colors.onAccent} stroke={3} />
            </Tap>
            {!added ? (
              <Tap
                onPress={() => (chosen.includes(l.r) ? toggle(l.r) : setHidden((h) => [...h, l.r]))}
                hitSlop={8}
                style={st.drop}
                accessibilityRole="button"
                accessibilityLabel={tr("Прибрати {0} зі списку", NAME[l.r].toLowerCase())}
              >
                <Icon name="x" size={14} color={colors.muted} stroke={2.4} />
              </Tap>
            ) : null}
          </View>
        );
      })}
      <View style={st.choose}>
        <Tap onPress={() => setPicking((x) => !x)} style={st.chooseHead} accessibilityRole="button" accessibilityState={{ expanded: picking }}>
          <Icon name="plus" size={16} color={colors.accent} stroke={2.6} />
          <Text style={st.chooseTitle}>{tr("Вибрати м’яз самому")}</Text>
          <Icon name={picking ? 'up' : 'down'} size={16} color={colors.muted} />
        </Tap>
        {picking ? (() => {
          // спершу відкрита вкладка, де найбільше відстає
          const score = (g: typeof GROUPS[number]) => Math.min(...g.regions.map((x) => (result.done[x] ?? 0) / TARGET[x]));
          const cur = GROUPS.find((g) => g.id === tab) ?? [...GROUPS].filter((g) => g.id !== 'neck').sort((a, b) => score(a) - score(b))[0];
          return (
            <View style={st.pickBox}>
              <View style={st.tabs}>
                {GROUPS.map((g) => {
                  const on = g.id === cur.id;
                  return (
                    <Tap key={g.id} onPress={() => setTab(g.id)} style={[st.tab, on && st.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                      <Text style={[st.tabText, on && st.tabTextOn]} numberOfLines={1}>{g.name}</Text>
                    </Tap>
                  );
                })}
              </View>
              <View style={st.tiles}>
                {cur.regions.map((x) => {
                  const on = shown.some((l) => l.r === x);
                  const d = Math.floor(result.done[x] ?? 0);
                  const fill = Math.min(1, (result.done[x] ?? 0) / TARGET[x]);
                  const pic = (PICKS[x] ?? []).map((id) => exerciseById(id)).find((e): e is Exercise => !!e);
                  return (
                    <Tap
                      key={x}
                      onPress={() => (auto.includes(x) ? null : toggle(x))}
                      style={[st.tile, wide && st.tileWide, on && st.tileOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${NAME[x]}, ${d} / ${TARGET[x]}`}
                    >
                      {pic ? <View style={st.tileThumb}><ExerciseThumb ex={pic} width={40} />{on ? <View style={st.tick}><Icon name="check" size={11} color={colors.onAccent} stroke={3.4} /></View> : null}</View> : null}
                      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                        <Text style={[st.tileName, on && { color: colors.accent }]} numberOfLines={2}>{NAME[x]}</Text>
                        <View style={st.barRow}>
                          <View style={st.bar}><View style={[st.barFill, { width: `${Math.max(4, fill * 100)}%` }, fill < 0.5 && st.barLow]} /></View>
                          <Text style={st.tileNum}>{d}/{TARGET[x]}</Text>
                        </View>
                      </View>
                    </Tap>
                  );
                })}
              </View>
              <Text style={st.pickHint}>{tr("Смужка — підходи за 7 днів з орієнтира. Натисни, щоб додати м’яз у список.")}</Text>
            </View>
          );
        })() : null}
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
  drop: { width: 24, height: 32, marginLeft: -4, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 52 },
  choose: { borderTopWidth: 1, borderTopColor: colors.hair, paddingHorizontal: 12, paddingBottom: 4, backgroundColor: alpha('#000000', 0.12) },
  chooseHead: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46 },
  pickBox: { gap: 12, paddingBottom: 14 },
  tabs: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 14, backgroundColor: alpha('#000000', 0.25) },
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, paddingHorizontal: 3, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.accent },
  tabText: { color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  tabTextOn: { color: colors.onAccent },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48.6%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: alpha('#FFFFFF', 0.04), borderWidth: 1, borderColor: 'transparent' },
  tileWide: { width: '32.3%' },
  tileOn: { borderColor: alpha(colors.accent, 0.7), backgroundColor: alpha(colors.accent, 0.08) },
  tileThumb: { width: 40, height: 40, borderRadius: 9, overflow: 'hidden' },
  tileName: { color: colors.ink, fontSize: 13, fontWeight: '700', lineHeight: 16 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: alpha('#FFFFFF', 0.08), overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: colors.accent },
  barLow: { backgroundColor: alpha(colors.accent, 0.45) },
  tileNum: { color: colors.faint, fontSize: 11, fontWeight: '700' },
  tick: { position: 'absolute', top: 2, right: 2, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  pickHint: { color: colors.faint, fontSize: 12, lineHeight: 16 },
  chooseTitle: { flex: 1, color: colors.muted, fontSize: 14, fontWeight: '700' },
  noteText: { color: colors.muted, fontSize: 13, flex: 1 },
});
