// «Що відстає» в тренуванні.
// Підказки (до 3): м'яз недобирає тижневої норми, просів проти свого звичного обсягу або відстає від пари
// (задня дельта проти жимів, задня поверхня стегна проти квадрицепса). Пасують сьогоднішньому дню, свіжі м'язи,
// не більше одного «будь-коли» м'яза. Під ними — «Інші м'язи»: вкладки, плитки з тижневими підходами, а натиск
// на плитку одразу показує вправи, які «+» додає в тренування.
import React, { useMemo, useRef, useState } from 'react';
import { kv } from '../kv';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Exercise } from '../data/exercises';
import { regionsOf, type Region } from '../data/muscleRegions';
import { templateById } from '../data/templates';
import { useStore } from '../store';
import { alpha, colors, radius } from '../theme';
import { fmtW, tr, wUnit } from '../i18n';
import { fmtSet, shiftDate, toDateKey, workSets } from '../utils';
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

/** Сама підказка їх не пропонує: їх закривають жими й загальні вправи, або це на вибір (шия) */
const NO_AUTO = new Set<Region>(['chestLower', 'deltFront', 'neck']);
/** «Будь-коли» м'язи: у підказках не більше одного */
const ANYTIME = new Set<Region>(['forearms', 'abs', 'obliques', 'calves', 'lowerBack', 'hips', 'traps']);
/** Пропонуємо, лише якщо людина сама їх тренувала за 60 днів */
const OPT_IN = new Set<Region>(['forearms', 'lowerBack', 'obliques', 'hips']);
/** Багатоповторні м'язи */
const HIGH_REPS = new Set<Region>(['forearms', 'calves', 'abs', 'obliques', 'neck', 'deltRear', 'deltSide']);

const kitOf = (id: string) => (/^cable-|-pushdown|pushdown$|face-pull|crossover|straight-pulldown|cable-row/.test(id) ? 'cable' : /machine|pec-deck|leg-ext|leg-curl|chest-row|ductor|calf-seated/.test(id) ? 'machine' : /^bb-|hip-thrust/.test(id) ? 'bb' : /^db-|lateral$|hammer|front-raise|rear-delt|incline-flyes/.test(id) ? 'db' : 'free');

const MUTE_KEY = 'virtus-muted-muscles';
const readMuted = (): Region[] => { try { const v = JSON.parse(kv.get(MUTE_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

type Lag = { r: Region; week: number; base: number; why: string; score: number };

export function SmallMuscles({ date, onOpen }: { date: string; onOpen: (id: string) => void }) {
  const { sessions, workouts, exerciseById, planFor, addToPlan, removeExercise, historyOf, workoutOn, setDraft, draftOf } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  // що вже натиснув: лишається на місці з галочкою
  const [kept, setKept] = useState<Record<string, string>>({});
  // підказки, які прибрав хрестиком
  const [hidden, setHidden] = useState<Region[]>([]);
  // м'язи, які просив не пропонувати ніколи (довгий натиск на хрестик)
  const [muted, setMuted] = useState<Region[]>(readMuted);
  const mute = (r: Region, on: boolean) => setMuted((m) => { const n = on ? [...new Set([...m, r])] : m.filter((x) => x !== r); kv.set(MUTE_KEY, JSON.stringify(n)); return n; });
  // перший показаний набір підказок тримаємо, щоб список не стрибав після кожного підходу
  const frozen = useRef<Region[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<string | null>(null);
  const [open, setOpen] = useState<Region | null>(null);
  const wide = useWindowDimensions().width >= 900;
  const plan = planFor(date);
  const typeId = workoutOn(date)?.typeId ?? 'free';
  const past = date < toDateKey();

  const data = useMemo(() => {
    const from = shiftDate(date, -6);
    const baseFrom = shiftDate(date, -34);
    const week: Partial<Record<Region, number>> = {};
    const logged: Partial<Record<Region, number>> = {};
    const base: Partial<Record<Region, number>> = {};
    const byDay: Record<string, Partial<Record<Region, number>>> = {};
    const lastMain: Partial<Record<Region, string>> = {};
    const trained60 = new Set<Region>();
    const today: Record<string, number> = {};
    const kits: Record<string, number> = {};
    let first = '9999';
    let lastBefore = '';
    let recentSessions = 0;
    const d60 = shiftDate(date, -60);
    const d30 = shiftDate(date, -30);
    for (const s of sessions) {
      if (s.date > date) continue;
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      const n = workSets(s.sets).length;
      if (!n) continue;
      if (s.date < first) first = s.date;
      if (s.date < date && s.date > lastBefore) lastBefore = s.date;
      if (s.date >= d30) { recentSessions++; kits[kitOf(ex.id)] = (kits[kitOf(ex.id)] ?? 0) + 1; }
      if (s.date === date) today[s.exerciseId] = (today[s.exerciseId] ?? 0) + n;
      for (const [r, w] of Object.entries(regionsOf(ex)) as [Region, number][]) {
        if (w >= 1 && (!lastMain[r] || lastMain[r]! < s.date)) lastMain[r] = s.date;
        if (w >= 1 && s.date >= d60) trained60.add(r);
        if (s.date >= from) { week[r] = (week[r] ?? 0) + n * w; logged[r] = (logged[r] ?? 0) + n * w; }
        else if (s.date >= baseFrom) base[r] = (base[r] ?? 0) + (n * w) / 4;
        (byDay[s.date] ??= {})[r] = (byDay[s.date][r] ?? 0) + n * w;
      }
    }
    // сьогоднішній план: скільки задумано, але не менше, ніж уже записано (щоб підказки не стрибали після першого підходу)
    const tpl = templateById(typeId);
    const targets = tpl.targets ?? {};
    const mainToday = new Set<Region>();
    const warm = new Set<Region>();
    for (const id of plan) {
      const ex = exerciseById(id);
      if (!ex) continue;
      const left = past ? 0 : Math.max(0, (targets[id]?.sets ?? 3) - (today[id] ?? 0));
      for (const [r, w] of Object.entries(regionsOf(ex)) as [Region, number][]) {
        if (w >= 1) mainToday.add(r); else warm.add(r);
        week[r] = (week[r] ?? 0) + left * w;
      }
    }
    // м'язи інших днів програми: їх закриє інший день
    const otherDays = new Set<Region>();
    if (typeId !== 'free') {
      for (const w of workouts) {
        if (w.typeId === typeId || w.typeId === 'free') continue;
        for (const b of templateById(w.typeId).blocks ?? []) for (const id of b.ids) {
          const ex = exerciseById(id);
          if (ex) for (const [r, k] of Object.entries(regionsOf(ex)) as [Region, number][]) if (k >= 1) otherDays.add(r);
        }
      }
    }
    const workoutsSoFar = workouts.filter((w) => w.date <= date).length;
    const young = first === '9999' || daysBetween(first, date) < 7 || workoutsSoFar < 3;
    const hasBase = first <= shiftDate(date, -27);
    const sum = (o: Partial<Record<Region, number>>) => Object.values(o).reduce((a, b) => a + (b ?? 0), 0);
    // повернення після перерви або легкий тиждень: усе «відстає», підказки тут лише заважають
    const comeback = hasBase && sum(base) >= 20 && sum(logged) < 0.3 * sum(base) && !!lastBefore && daysBetween(lastBefore, date) >= 10;

    const y1 = byDay[shiftDate(date, -1)] ?? {};
    const y2 = byDay[shiftDate(date, -2)] ?? {};
    const W = (r: Region) => week[r] ?? 0;
    const pressing = W('chestUpper') + W('chestMid') + W('chestLower') + W('deltFront');
    const lags: Lag[] = [];
    for (const r of Object.keys(TARGET) as Region[]) {
      if (NO_AUTO.has(r) || !PICKS[r]?.length) continue;
      if (OPT_IN.has(r) && !trained60.has(r)) continue;
      if (mainToday.has(r)) continue;
      if ((y1[r] ?? 0) >= 3 || (y2[r] ?? 0) >= 6) continue;
      const wk = W(r);
      const b = hasBase ? base[r] ?? 0 : 0;
      let why = '';
      let sev = 0;
      // перекоси: задня дельта проти жимів, задня поверхня стегна проти квадрицепса
      if (r === 'deltRear' && pressing >= 9 && wk < pressing / 3) { why = tr("{0} проти {1} на жимах", Math.floor(wk), Math.round(pressing)); sev = 1 - wk / (pressing / 3); }
      else if (r === 'hamstrings' && W('quads') >= 6 && wk < W('quads') / 2) { why = tr("{0} проти {1} на квадрицепс", Math.floor(wk), Math.round(W('quads'))); sev = 1 - wk / (W('quads') / 2); }
      if (!why && b >= 4 && wk < 0.6 * b) { why = tr("зазвичай {0}, цього тижня {1}", Math.round(b), Math.floor(wk)); sev = 1 - wk / b; }
      if (!why && wk < 0.5 * TARGET[r]) {
        const x = Math.floor(wk);
        why = x > 0 ? tr("{0} з {1} підходів за тиждень", x, TARGET[r]) : lastMain[r] ? tr("0 за тиждень · востаннє {0} дн. тому", daysBetween(lastMain[r]!, date)) : tr("0 підходів за тиждень");
        sev = 1 - wk / TARGET[r];
      }
      if (!why) continue;
      // що пасує сьогоднішньому дню
      let fit = 1;
      if (warm.has(r)) fit = 1.5;
      else if (otherDays.has(r)) fit = 0.5;
      lags.push({ r, week: wk, base: b, why, score: sev * fit });
    }
    lags.sort((a, b) => b.score - a.score);
    return { young, comeback, lags, week, base, lastMain, mainToday, kits, recentSessions };
  }, [sessions, workouts, exerciseById, plan, typeId, date, past]);

  // підказки без прибраних, максимум 3, з них не більше одного «будь-коли» м'яза
  const tips: Lag[] = [];
  if (!data.young && !data.comeback) {
    const ok = (r: Region) => !hidden.includes(r) && !muted.includes(r) && !kept[r];
    // спершу ті, що вже показували, поки вони ще відстають
    const lagBy = new Map(data.lags.map((l) => [l.r, l]));
    let anytime = 0;
    const take = (l: Lag) => {
      if (!ok(l.r) || tips.some((x) => x.r === l.r) || tips.length >= 3) return;
      if (ANYTIME.has(l.r)) { if (anytime) return; anytime++; }
      tips.push(l);
    };
    for (const r of frozen.current ?? []) { const l = lagBy.get(r); if (l) take(l); }
    for (const l of data.lags) take(l);
    if (tips.length && !frozen.current) frozen.current = tips.map((l) => l.r);
    else if (frozen.current) frozen.current = [...new Set([...frozen.current, ...tips.map((l) => l.r)])];
  }
  const keptRows = (Object.keys(kept) as Region[]).map((r) => data.lags.find((l) => l.r === r) ?? { r, week: data.week[r] ?? 0, base: 0, why: '', score: 0 });
  const rows = [...keptRows, ...tips];

  /** Вправи на м'яз, найкраща перша: знайомі, з обладнанням, яким користуєшся, без того, що вже сьогодні */
  const ranked = (r: Region): Exercise[] => {
    const d90 = shiftDate(date, -90);
    const d7 = shiftDate(date, -7);
    return (PICKS[r] ?? [])
      .map((id, k) => {
        const e = exerciseById(id);
        if (!e) return null;
        const h = historyOf(id).filter((s) => s.date <= date);
        let sc = -k;
        if (h.filter((s) => s.date >= d90).length >= 2) sc += 40;
        if (data.recentSessions >= 5 && !data.kits[kitOf(id)]) sc -= 20;
        for (const [x, w] of Object.entries(regionsOf(e)) as [Region, number][]) if (w < 1 && data.mainToday.has(x)) sc -= 25;
        if (h[0] && h[0].date >= d7 && h[0].date < date) sc -= 10;
        return { e, sc };
      })
      .filter((x): x is { e: Exercise; sc: number } => !!x)
      .sort((a, b) => b.sc - a.sc)
      .map((x) => x.e);
  };
  const dose = (r: Region, e: Exercise) => {
    const h = historyOf(e.id).find((s) => s.date < date && workSets(s.sets).length);
    const sets = Math.min(4, Math.max(2, Math.round(TARGET[r] - (data.week[r] ?? 0))));
    const reps = e.timed ? tr("30–45 с") : HIGH_REPS.has(r) ? '15–20' : '10–15';
    const top = h ? workSets(h.sets).reduce((m, s) => (s.weight > m.weight || (s.weight === m.weight && s.reps > m.reps) ? s : m)) : null;
    return top ? tr("{0} × {1} · минулого разу {2}", sets, reps, top.weight > 0 && !e.timed ? `${fmtW(top.weight)} ${wUnit()} × ${top.reps}` : fmtSet(top, e.timed)) : tr("{0} × {1} · нова, почни легко", sets, reps);
  };
  /** Додати з готовими рядками: скільки підходів радимо, з минулою вагою й повторами */
  const addWithDose = (r: Region, e: Exercise) => {
    addToPlan(date, e.id);
    if (draftOf(date, e.id)?.length) return;
    const h = historyOf(e.id).find((s) => s.date < date && workSets(s.sets).length);
    const top = h ? workSets(h.sets).reduce((m, s) => (s.weight > m.weight || (s.weight === m.weight && s.reps > m.reps) ? s : m)) : null;
    const sets = Math.min(4, Math.max(2, Math.round(TARGET[r] - (data.week[r] ?? 0))));
    const reps = top?.reps ?? (e.timed ? 30 : HIGH_REPS.has(r) ? 15 : 12);
    setDraft(date, e.id, Array.from({ length: sets }, () => ({ weight: top?.weight ?? 0, reps, done: false })));
  };
  const inPlan = (id: string) => plan.includes(id);
  const canUndo = (id: string) => !sessions.some((s) => s.date === date && s.exerciseId === id);
  const toggleEx = (r: Region, id: string) => {
    const e = exerciseById(id);
    if (!inPlan(id)) { if (e) addWithDose(r, e); return true; }
    if (canUndo(id)) removeExercise(date, id);
    return false;
  };
  const lagging = (r: Region) => !NO_AUTO.has(r) && (data.week[r] ?? 0) / TARGET[r] < 0.5;

  const empty = data.young
    ? tr("Ще мало записів. Підказки з’являться після 3 тренувань і тижня історії")
    : data.comeback
      ? tr("Схоже на повернення після перерви. Спершу основні вправи, добивати будемо пізніше")
      : hidden.length && data.lags.length
        ? tr("Підказки сховано до кінця дня")
        : tr("Усі м’язи мають хоча б половину тижневої норми");

  return (
    <View style={st.card}>
      {!rows.length ? (
        <View style={st.note}>
          <Icon name="check" size={16} color={colors.accent} stroke={3} />
          <Text style={st.noteText}>{empty}</Text>
        </View>
      ) : null}
      {rows.map((l, i) => {
        const keptId = kept[l.r];
        const added = !!keptId && inPlan(keptId);
        const order = ranked(l.r).filter((e) => !inPlan(e.id) || e.id === keptId);
        const ex = keptId ? exerciseById(keptId) : order[(turn[l.r] ?? 0) % Math.max(1, order.length)];
        if (!ex) return null;
        return (
          <View key={l.r} style={[st.row, i > 0 && st.sep, added && st.rowAdded]}>
            <Tap onPress={() => onOpen(ex.id)} style={st.thumb} accessibilityRole="button" accessibilityLabel={ex.name}>
              <ExerciseThumb ex={ex} width={52} />
            </Tap>
            <Tap onPress={() => onOpen(ex.id)} style={{ flex: 1, minWidth: 0 }} accessibilityRole="button">
              <Text style={st.region} numberOfLines={1}>{NAME[l.r].toUpperCase()}</Text>
              <Text style={st.name} numberOfLines={2}>{ex.name}</Text>
              <Text style={st.why} numberOfLines={2}>{added ? tr("додано в тренування") : l.why}</Text>
              <Text style={st.dose} numberOfLines={1}>{dose(l.r, ex)}</Text>
            </Tap>
            <Tap
              onPress={() => {
                if (!keptId) { addWithDose(l.r, ex); setKept((k) => ({ ...k, [l.r]: ex.id })); return; }
                // назад можна, поки в цій вправі нема жодного записаного підходу
                if (!canUndo(ex.id)) return;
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
            {!keptId ? (
              <View style={st.side}>
                {order.length > 1 ? (
                  <Tap onPress={() => setTurn((t) => ({ ...t, [l.r]: (t[l.r] ?? 0) + 1 }))} hitSlop={6} style={st.mini} accessibilityRole="button" accessibilityLabel={tr("Інша вправа на {0}", NAME[l.r].toLowerCase())}>
                    <Icon name="repeat" size={14} color={colors.muted} />
                  </Tap>
                ) : null}
                <Tap onPress={() => setHidden((h) => [...h, l.r])} onLongPress={() => mute(l.r, true)} delayLongPress={450} hitSlop={6} style={st.mini} accessibilityRole="button" accessibilityLabel={tr("Прибрати {0} зі списку", NAME[l.r].toLowerCase())} accessibilityHint={tr("Довгий натиск — не пропонувати цей м’яз ніколи")}>
                  <Icon name="x" size={13} color={colors.muted} stroke={2.4} />
                </Tap>
              </View>
            ) : null}
          </View>
        );
      })}
      <View style={st.choose}>
        <Tap onPress={() => setPicking((x) => !x)} style={st.chooseHead} accessibilityRole="button" accessibilityState={{ expanded: picking }}>
          <Text style={st.chooseTitle}>{tr("Інші м’язи")}</Text>
          <Icon name={picking ? 'up' : 'down'} size={16} color={colors.muted} />
        </Tap>
        {picking ? (() => {
          const score = (g: typeof GROUPS[number]) => Math.min(...g.regions.map((x) => (data.week[x] ?? 0) / TARGET[x]));
          const cur = GROUPS.find((g) => g.id === tab) ?? [...GROUPS].filter((g) => g.id !== 'neck').sort((a, b) => score(a) - score(b))[0];
          const tiles = cur.regions;
          const per = wide ? 3 : 2;
          const out: React.ReactNode[] = [];
          for (let k = 0; k < tiles.length; k += per) {
            const line = tiles.slice(k, k + per);
            out.push(
              <View key={'l' + k} style={st.tiles}>
                {line.map((x) => {
                  const on = open === x;
                  const wk = data.week[x] ?? 0;
                  const full = wk >= TARGET[x];
                  const low = lagging(x);
                  const pic = ranked(x)[0];
                  return (
                    <Tap
                      key={x}
                      onPress={() => setOpen(on ? null : x)}
                      style={[st.tile, { width: wide ? '32.3%' : '48.6%' }, on && st.tileOn]}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: on }}
                      accessibilityLabel={tr("{0}: {1} підходів за тиждень, орієнтир {2}", NAME[x], Math.floor(wk), TARGET[x])}
                    >
                      {pic ? <View style={st.tileThumb}><ExerciseThumb ex={pic} width={40} /></View> : null}
                      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
                        <Text style={[st.tileName, on && { color: colors.accent }]} numberOfLines={2}>{NAME[x]}</Text>
                        <View style={st.barRow}>
                          <View style={st.bar}><View style={[st.barFill, { width: `${Math.max(4, Math.min(1, wk / TARGET[x]) * 100)}%` }, !low && st.barOk]} /></View>
                          <Text style={[st.tileNum, low && { color: colors.accent }]}>{full ? `✓ ${Math.floor(wk)}` : tr("{0} з {1}", Math.floor(wk), TARGET[x])}</Text>
                        </View>
                      </View>
                    </Tap>
                  );
                })}
              </View>,
            );
            const o = line.find((x) => x === open);
            if (o) {
              out.push(
                <View key={'t' + k} style={st.tray}>
                  {ranked(o).slice(0, 4).map((e) => {
                    const inp = inPlan(e.id);
                    return (
                      <View key={e.id} style={[st.trayCard, { flexBasis: wide ? '31%' : '46%' }, inp && st.trayOn]}>
                        <Tap onPress={() => onOpen(e.id)} style={st.trayThumb} accessibilityRole="button" accessibilityLabel={e.name}>
                          <ExerciseThumb ex={e} width={44} />
                        </Tap>
                        <Text style={st.trayName} numberOfLines={3}>{e.name}</Text>
                        <Tap onPress={() => toggleEx(o, e.id)} hitSlop={6} style={[st.trayPlus, inp && st.plusOn]} accessibilityRole="button" accessibilityLabel={inp ? tr("Прибрати {0} з тренування", e.name) : tr("Додати {0}", e.name)}>
                          <Icon name={inp ? 'check' : 'plus'} size={15} color={inp ? colors.accent : colors.onAccent} stroke={3} />
                        </Tap>
                      </View>
                    );
                  })}
                </View>,
              );
            }
          }
          return (
            <View style={st.pickBox}>
              <View style={st.tabs}>
                {GROUPS.map((g) => {
                  const on = g.id === cur.id;
                  return (
                    <Tap key={g.id} onPress={() => { setTab(g.id); setOpen(null); }} style={[st.tab, on && st.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                      <Text style={[st.tabText, on && st.tabTextOn]} numberOfLines={1}>{g.name}</Text>
                    </Tap>
                  );
                })}
              </View>
              {out}
              <Text style={st.pickHint}>{tr("Натисни м’яз — побачиш вправи. Числа — підходи за 7 днів із сьогоднішнім планом і тижнева норма. Довгий натиск на хрестик у підказці — більше не пропонувати м’яз.")}</Text>
              {muted.length ? (
                <View style={st.mutedRow}>
                  <Text style={st.mutedLabel}>{tr("Не пропоную:")}</Text>
                  {muted.map((x) => (
                    <Tap key={x} onPress={() => mute(x, false)} style={st.mutedChip} accessibilityRole="button" accessibilityLabel={tr("Знову пропонувати {0}", NAME[x].toLowerCase())}>
                      <Text style={st.mutedText}>{NAME[x]}</Text>
                      <Icon name="x" size={11} color={colors.muted} stroke={2.4} />
                    </Tap>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })() : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 16, borderRadius: radius.l, backgroundColor: colors.surface, borderWidth: 1, borderColor: alpha(colors.line, 0.6), overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 12, paddingRight: 8, minHeight: 76 },
  sep: { borderTopWidth: 1, borderTopColor: colors.hair, marginLeft: 0 },
  rowAdded: { backgroundColor: alpha(colors.accent, 0.06) },
  thumb: { width: 52, height: 52, borderRadius: 11, overflow: 'hidden' },
  why: { color: colors.accent, opacity: 0.85, fontSize: 12.5, fontWeight: '600', marginTop: 3 },
  region: { color: colors.accent, fontWeight: '800', fontSize: 11, letterSpacing: 0.6 },
  name: { color: colors.ink, fontSize: 15, fontWeight: '700', lineHeight: 19, marginTop: 3 },
  dose: { color: colors.faint, fontSize: 12, marginTop: 2 },
  plus: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  plusOn: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.accent },
  side: { width: 26, alignItems: 'center', justifyContent: 'center', gap: 6 },
  mini: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 14, minHeight: 52 },
  noteText: { color: colors.muted, fontSize: 13, flex: 1, lineHeight: 18 },
  choose: { borderTopWidth: 1, borderTopColor: colors.hair, paddingHorizontal: 12, paddingBottom: 4 },
  chooseHead: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44 },
  chooseTitle: { flex: 1, color: colors.muted, fontSize: 13.5, fontWeight: '700' },
  pickBox: { gap: 8, paddingBottom: 14 },
  tabs: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 14, backgroundColor: alpha('#000000', 0.25), marginBottom: 4 },
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, paddingHorizontal: 3, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.accent },
  tabText: { color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  tabTextOn: { color: colors.onAccent },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: alpha('#FFFFFF', 0.04), borderWidth: 1, borderColor: 'transparent' },
  tileOn: { borderColor: alpha(colors.accent, 0.7), backgroundColor: alpha(colors.accent, 0.08) },
  tileThumb: { width: 40, height: 40, borderRadius: 9, overflow: 'hidden' },
  tileName: { color: colors.ink, fontSize: 13, fontWeight: '700', lineHeight: 16 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: alpha('#FFFFFF', 0.08), overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: colors.accent },
  barOk: { backgroundColor: alpha('#FFFFFF', 0.35) },
  tileNum: { color: colors.faint, fontSize: 11, fontWeight: '700' },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 8, borderRadius: 14, backgroundColor: alpha('#000000', 0.22) },
  trayCard: { flexGrow: 1, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, borderRadius: 12, backgroundColor: alpha('#FFFFFF', 0.04) },
  trayOn: { backgroundColor: alpha(colors.accent, 0.08) },
  trayThumb: { width: 44, height: 44, borderRadius: 9, overflow: 'hidden' },
  trayName: { flex: 1, color: colors.ink, fontSize: 12.5, fontWeight: '600', lineHeight: 15 },
  trayPlus: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  mutedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  mutedLabel: { color: colors.faint, fontSize: 12 },
  mutedChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: alpha('#FFFFFF', 0.06) },
  mutedText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  pickHint: { color: colors.faint, fontSize: 12, lineHeight: 16, marginTop: 4 },
});
