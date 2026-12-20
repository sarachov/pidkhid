// «Що відстає» в тренуванні.
// Підказки (до 3): м'яз за 7 днів набрав менше половини норми (своєї звичної, якщо вона є) або відстає від пари
// (задня дельта проти жимів, біцепс стегна проти квадрицепса). Один м'яз на частину тіла, не більше одного
// «будь-коли» м'яза, без великих м'язів, які закриває інший день програми. Додане згортається в тонкий рядок.
// Під ними — «Обрати м'яз самому»: вкладки, плитки з тижневими підходами, під плиткою вправи з «+».
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  quads: tr("Квадрицепс"), hamstrings: tr("Біцепс стегна"), glutes: tr("Сідниці"), hips: tr("Привідні й відвідні"), calves: tr("Литки"),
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

/** Великі м'язи: якщо їх закриває інший день програми, наприкінці чужого тренування не пропонуємо */
const BIG = new Set<Region>(['quads', 'hamstrings', 'glutes', 'lats', 'midBack', 'chestUpper', 'chestMid']);
const GROUP_OF = (r: Region) => GROUPS.find((g) => g.regions.includes(r))?.id ?? r;
/** Чи є на цей м'яз фільтр у каталозі */
const IN_CATALOGUE = new Set<Region>(['chestUpper', 'chestMid', 'chestLower', 'lats', 'midBack', 'traps', 'lowerBack', 'deltFront', 'deltSide', 'deltRear', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'hips', 'calves', 'abs', 'obliques']);

const DAY_KEY = 'virtus-sm-day';
type DayState = { hidden: Region[]; added: Record<string, Region> };
const readDay = (date: string): DayState => {
  try { const v = JSON.parse(kv.get(DAY_KEY) ?? 'null'); if (v && v.date === date) return { hidden: v.hidden ?? [], added: v.added ?? {} }; } catch { /* порожньо */ }
  return { hidden: [], added: {} };
};

const MUTE_KEY = 'virtus-muted-muscles';
const readMuted = (): Region[] => { try { const v = JSON.parse(kv.get(MUTE_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

type Lag = { r: Region; why: string; score: number };

export function SmallMuscles({ date, onOpen, onMore }: { date: string; onOpen: (id: string) => void; onMore?: (r: Region) => void }) {
  const { sessions, workouts, exerciseById, planFor, addToPlan, removeExercise, historyOf, workoutOn, setDraft, draftOf } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  // що прибрав хрестиком і що додав звідси: тримаємо до кінця дня, щоб не губилось, коли відкриваєш вправу
  const [day, setDay] = useState<DayState>(() => readDay(date));
  useEffect(() => { kv.set(DAY_KEY, JSON.stringify({ date, ...day })); }, [date, day]);
  const { hidden, added: addedRaw } = day;
  // м'язи, які просив не пропонувати ніколи
  const [muted, setMuted] = useState<Region[]>(readMuted);
  const mute = (rs: Region[], on: boolean) => setMuted((m) => { const n = on ? [...new Set([...m, ...rs])] : m.filter((x) => !rs.includes(x)); kv.set(MUTE_KEY, JSON.stringify(n)); return n; });
  // перший показаний набір підказок тримаємо, щоб список не стрибав
  const frozen = useRef<Region[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<string | null>(null);
  const [open, setOpen] = useState<Region | null>(null);
  const wide = useWindowDimensions().width >= 900;
  const plan = planFor(date);
  const typeId = workoutOn(date)?.typeId ?? 'free';
  const past = date < toDateKey();
  // додане звідси, яке досі в тренуванні
  const added: Record<string, Region> = {};
  for (const [id, r] of Object.entries(addedRaw)) if (plan.includes(id)) added[id] = r;
  const addedRegions = [...new Set(Object.values(added))];

  const data = useMemo(() => {
    const from = shiftDate(date, -6);
    const baseFrom = shiftDate(date, -34);
    const week: Partial<Record<Region, number>> = {};
    const logged: Partial<Record<Region, number>> = {};
    const base: Partial<Record<Region, number>> = {};
    const byDay: Record<string, Partial<Record<Region, number>>> = {};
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
        if (w >= 1 && s.date >= d60) trained60.add(r);
        if (s.date >= from) { week[r] = (week[r] ?? 0) + n * w; logged[r] = (logged[r] ?? 0) + n * w; }
        else if (s.date >= baseFrom) base[r] = (base[r] ?? 0) + (n * w) / 4;
        (byDay[s.date] ??= {})[r] = (byDay[s.date][r] ?? 0) + n * w;
      }
    }
    // сьогоднішній план: рахуємо й те, що задумано, але ще не зроблено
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
    // повернення після перерви: усе «відстає», підказки тут лише заважають
    const comeback = hasBase && sum(base) >= 20 && sum(logged) < 0.3 * sum(base) && !!lastBefore && daysBetween(lastBefore, date) >= 10;

    // одна норма на м'яз і в підказці, і на плитці: своя звична, якщо вона є, інакше загальний орієнтир
    const norm = {} as Record<Region, number>;
    const own = new Set<Region>();
    for (const r of Object.keys(TARGET) as Region[]) {
      const b = hasBase ? Math.round(base[r] ?? 0) : 0;
      if (b >= 4) { norm[r] = b; own.add(r); } else norm[r] = TARGET[r];
    }

    const y1 = byDay[shiftDate(date, -1)] ?? {};
    const y2 = byDay[shiftDate(date, -2)] ?? {};
    const W = (r: Region) => week[r] ?? 0;
    const done = (r: Region) => Math.floor(logged[r] ?? 0);
    const pressing = W('chestUpper') + W('chestMid') + W('chestLower') + W('deltFront');
    const lags: Lag[] = [];
    for (const r of Object.keys(TARGET) as Region[]) {
      if (NO_AUTO.has(r) || !PICKS[r]?.length) continue;
      if (OPT_IN.has(r) && !trained60.has(r)) continue;
      if (mainToday.has(r)) continue;
      if (BIG.has(r) && otherDays.has(r)) continue;
      if ((y1[r] ?? 0) >= 3 || (y2[r] ?? 0) >= 6) continue;
      const wk = W(r);
      let why = '';
      let sev = 0;
      // перекоси: задня дельта проти жимів, біцепс стегна проти квадрицепса
      if (r === 'deltRear' && pressing >= 9 && wk < pressing / 3) { why = tr("{0} проти {1} на жимах", done(r), Math.round(pressing)); sev = 1 - wk / (pressing / 3); }
      else if (r === 'hamstrings' && W('quads') >= 6 && wk < W('quads') / 2) { why = tr("{0} проти {1} на квадрицепс", done(r), Math.round(W('quads'))); sev = 1 - wk / (W('quads') / 2); }
      if (!why && wk < (own.has(r) ? 0.6 : 0.5) * norm[r]) { why = tr("{0} з {1}", done(r), norm[r]); sev = 1 - wk / norm[r]; }
      if (!why) continue;
      // що пасує сьогоднішньому дню; за рівних умов першими йдуть дрібні м'язи, їх і добивають наприкінці
      const fit = warm.has(r) ? 1.5 : otherDays.has(r) ? 0.5 : 1;
      lags.push({ r, why, score: sev * fit + (ANYTIME.has(r) ? 0.05 : 0) });
    }
    lags.sort((a, b) => b.score - a.score);
    return { young, comeback, lags, logged, norm, kits, recentSessions, mainToday };
  }, [sessions, workouts, exerciseById, plan, typeId, date, past]);

  // підказки: разом із уже доданим не більше 3, один м'яз на частину тіла, не більше одного «будь-коли» м'яза
  const tips: Lag[] = [];
  if (!data.young && !data.comeback && !past) {
    const lagBy = new Map(data.lags.map((l) => [l.r, l]));
    const room = Math.max(0, 3 - addedRegions.length);
    const groups = new Set(addedRegions.map(GROUP_OF));
    let anytime = addedRegions.some((r) => ANYTIME.has(r)) ? 1 : 0;
    const take = (l: Lag) => {
      if (tips.length >= room || hidden.includes(l.r) || muted.includes(l.r) || addedRegions.includes(l.r) || tips.some((x) => x.r === l.r)) return;
      if (groups.has(GROUP_OF(l.r))) return;
      if (ANYTIME.has(l.r)) { if (anytime) return; anytime++; }
      groups.add(GROUP_OF(l.r));
      tips.push(l);
    };
    for (const r of frozen.current ?? []) { const l = lagBy.get(r); if (l) take(l); }
    // після першого показу нових підказок не підсовуємо: список не росте під пальцем
    if (!frozen.current) { for (const l of data.lags) take(l); if (tips.length) frozen.current = tips.map((l) => l.r); }
    else if (!frozen.current.length || hidden.length) for (const l of data.lags) take(l);
  }

  const lastOf = (id: string) => {
    const h = historyOf(id).find((s) => s.date < date && workSets(s.sets).length);
    return h ? workSets(h.sets).reduce((m, s) => (s.weight > m.weight || (s.weight === m.weight && s.reps > m.reps) ? s : m)) : null;
  };
  /** Вправи на м'яз, найкраща перша: знайомі, з обладнанням, яким користуєшся */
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
        for (const [x, w] of Object.entries(regionsOf(e)) as [Region, number][]) if (w < 1 && data.mainToday.has(x) && !addedRegions.includes(x)) sc -= 25;
        if (h[0] && h[0].date >= d7 && h[0].date < date) sc -= 10;
        return { e, sc };
      })
      .filter((x): x is { e: Exercise; sc: number } => !!x)
      .sort((a, b) => b.sc - a.sc)
      .map((x) => x.e);
  };
  /** Добивання — це 2–3 підходи; нову вправу починаємо з двох */
  const setsFor = (r: Region, e: Exercise) => (lastOf(e.id) ? Math.min(3, Math.max(2, Math.round(data.norm[r] - (data.logged[r] ?? 0)))) : 2);
  const dose = (r: Region, e: Exercise) => {
    const top = lastOf(e.id);
    const reps = e.timed ? tr("30–45 с") : HIGH_REPS.has(r) ? '15–20' : '10–15';
    return top ? tr("{0} × {1} · було {2}", setsFor(r, e), reps, top.weight > 0 && !e.timed ? `${fmtW(top.weight)} ${wUnit()} × ${top.reps}` : e.timed ? fmtSet(top, true) : tr("{0} повт.", top.reps)) : tr("{0} × {1} · ще не робив", setsFor(r, e), reps);
  };
  /** Додати з готовими рядками: скільки підходів радимо, з минулою вагою й повторами */
  const add = (r: Region, e: Exercise) => {
    const top = lastOf(e.id);
    const sets = setsFor(r, e);
    addToPlan(date, e.id);
    setDay((d) => ({ ...d, added: { ...d.added, [e.id]: r } }));
    if (draftOf(date, e.id)?.length) return;
    setDraft(date, e.id, Array.from({ length: sets }, () => ({ weight: top?.weight ?? 0, reps: top?.reps ?? (e.timed ? 30 : HIGH_REPS.has(r) ? 15 : 12), done: false })));
  };
  const inPlan = (id: string) => plan.includes(id);
  // назад можна, поки в цій вправі нема жодного записаного підходу
  const canUndo = (id: string) => !sessions.some((s) => s.date === date && s.exerciseId === id);
  const undo = (id: string) => {
    if (!added[id] || !canUndo(id)) return;
    removeExercise(date, id);
    setDay((d) => { const n = { ...d.added }; delete n[id]; return { ...d, added: n }; });
  };
  const ratio = (r: Region) => (data.logged[r] ?? 0) / data.norm[r];

  const empty = past ? '' : data.young
    ? tr("Ще мало записів. Підказки з’являться після 3 тренувань і тижня історії")
    : data.comeback
      ? tr("Схоже на повернення після перерви. Спершу основні вправи, добивати будемо пізніше")
      : hidden.length ? '' : tr("За 7 днів жоден м’яз не відстає");
  const allGood = !past && !data.young && !data.comeback && !hidden.length;

  // порядок: спершу те, що показали першим (додане стоїть на місці своєї підказки), далі додане з плиток
  const slots: ({ kind: 'tip'; l: Lag } | { kind: 'added'; id: string; r: Region })[] = [];
  const addedIds = Object.keys(added);
  const usedIds = new Set<string>();
  for (const r of frozen.current ?? []) {
    const ids = addedIds.filter((id) => added[id] === r);
    if (ids.length) for (const id of ids) { slots.push({ kind: 'added', id, r }); usedIds.add(id); }
    else { const l = tips.find((x) => x.r === r); if (l) slots.push({ kind: 'tip', l }); }
  }
  for (const l of tips) if (!slots.some((s) => s.kind === 'tip' && s.l.r === l.r)) slots.push({ kind: 'tip', l });
  for (const id of addedIds) if (!usedIds.has(id)) slots.push({ kind: 'added', id, r: added[id] });

  return (
    <View style={st.card}>
      {!slots.length && empty ? (
        <View style={st.note}>
          {allGood ? <Icon name="check" size={16} color={colors.accent} stroke={3} /> : null}
          <Text style={st.noteText}>{empty}</Text>
        </View>
      ) : null}
      {slots.map((s, i) => {
        if (s.kind === 'added') {
          const ex = exerciseById(s.id);
          if (!ex) return null;
          const can = canUndo(s.id);
          return (
            <View key={'a' + s.id} style={[st.done, i > 0 && st.sep]}>
              <Icon name="check" size={15} color={colors.accent} stroke={3} />
              <Tap onPress={() => onOpen(ex.id)} style={{ flex: 1, minWidth: 0 }} accessibilityRole="button">
                <Text style={st.doneText} numberOfLines={1}><Text style={st.doneRegion}>{NAME[s.r]}</Text>{'  '}{ex.name}</Text>
              </Tap>
              {can ? (
                <Tap onPress={() => undo(s.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr("Прибрати {0} з тренування", ex.name)}>
                  <Text style={st.link}>{tr("Скасувати")}</Text>
                </Tap>
              ) : <Text style={st.doneNote}>{tr("у тренуванні")}</Text>}
            </View>
          );
        }
        const l = s.l;
        const order = ranked(l.r).filter((e) => !inPlan(e.id));
        const ex = order[(turn[l.r] ?? 0) % Math.max(1, order.length)];
        if (!ex) return null;
        return (
          <View key={l.r} style={[st.row, i > 0 && st.sep]}>
            <View style={st.thumbBox}>
              <Tap onPress={() => onOpen(ex.id)} style={st.thumb} accessibilityRole="button" accessibilityLabel={ex.name}>
                <ExerciseThumb ex={ex} width={52} />
              </Tap>
              {order.length > 1 ? (
                <Tap onPress={() => setTurn((t) => ({ ...t, [l.r]: (t[l.r] ?? 0) + 1 }))} hitSlop={8} style={st.swap} accessibilityRole="button" accessibilityLabel={tr("Інша вправа на {0}", NAME[l.r].toLowerCase())}>
                  <Icon name="repeat" size={12} color={colors.muted} />
                </Tap>
              ) : null}
            </View>
            <Tap onPress={() => onOpen(ex.id)} style={{ flex: 1, minWidth: 0 }} accessibilityRole="button">
              <Text style={st.region} numberOfLines={1}>{NAME[l.r].toUpperCase()}<Text style={st.why}>{'  ·  '}{l.why}</Text></Text>
              <Text style={st.name} numberOfLines={2}>{ex.name}</Text>
              <Text style={st.dose} numberOfLines={1}>{dose(l.r, ex)}</Text>
            </Tap>
            <Tap onPress={() => add(l.r, ex)} hitSlop={6} style={st.plus} accessibilityRole="button" accessibilityLabel={tr("Додати {0}", ex.name)}>
              <Icon name="plus" size={18} color={colors.onAccent} stroke={3} />
            </Tap>
            <Tap onPress={() => setDay((d) => ({ ...d, hidden: [...d.hidden, l.r] }))} hitSlop={6} style={st.mini} accessibilityRole="button" accessibilityLabel={tr("Прибрати {0} зі списку", NAME[l.r].toLowerCase())}>
              <Icon name="x" size={13} color={colors.faint} stroke={2.4} />
            </Tap>
          </View>
        );
      })}
      {hidden.length && !past ? (
        <View style={[st.hiddenRow, slots.length > 0 && st.sep]}>
          <Text style={st.hiddenText} numberOfLines={1}>{tr("Сховано: {0}", hidden.map((r) => NAME[r].toLowerCase()).join(', '))}</Text>
          <Tap onPress={() => setDay((d) => ({ ...d, hidden: [] }))} hitSlop={8} accessibilityRole="button"><Text style={st.link}>{tr("Повернути")}</Text></Tap>
          <Tap onPress={() => { mute(hidden, true); setDay((d) => ({ ...d, hidden: [] })); }} hitSlop={8} accessibilityRole="button"><Text style={st.linkDim}>{tr("Не пропонувати")}</Text></Tap>
        </View>
      ) : null}
      <View style={[st.choose, !slots.length && !empty && !hidden.length && { borderTopWidth: 0 }]}>
        <Tap onPress={() => setPicking((x) => !x)} style={st.chooseHead} accessibilityRole="button" accessibilityState={{ expanded: picking }}>
          <Text style={st.chooseTitle}>{tr("Обрати м’яз самому")}</Text>
          <Icon name={picking ? 'up' : 'down'} size={16} color={colors.muted} />
        </Tap>
        {picking ? (() => {
          const score = (g: typeof GROUPS[number]) => Math.min(...g.regions.map(ratio));
          const cur = GROUPS.find((g) => g.id === tab) ?? [...GROUPS].filter((g) => g.id !== 'neck').sort((a, b) => score(a) - score(b))[0];
          const tiles = cur.regions;
          const per = wide && tiles.length !== 4 ? 3 : 2;
          const out: React.ReactNode[] = [];
          for (let k = 0; k < tiles.length; k += per) {
            const line = tiles.slice(k, k + per);
            out.push(
              <View key={'l' + k} style={st.tiles}>
                {line.map((x) => {
                  const on = open === x;
                  const wk = Math.floor(data.logged[x] ?? 0);
                  const low = ratio(x) < 0.5;
                  return (
                    <Tap
                      key={x}
                      onPress={() => setOpen(on ? null : x)}
                      style={[st.tile, on && st.tileOn]}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: on }}
                      accessibilityLabel={tr("{0}: {1} підходів за тиждень, орієнтир {2}", NAME[x], wk, data.norm[x])}
                    >
                      <Text style={[st.tileName, on && { color: colors.accent }]} numberOfLines={1}>{NAME[x]}</Text>
                      <View style={st.barRow}>
                        <View style={st.bar}><View style={[st.barFill, { width: `${Math.max(4, Math.min(1, ratio(x)) * 100)}%` }, !low && st.barOk]} /></View>
                        <Text style={[st.tileNum, low && { color: colors.accent }]}>{wk >= data.norm[x] ? `✓ ${wk}` : tr("{0} з {1}", wk, data.norm[x])}</Text>
                      </View>
                    </Tap>
                  );
                })}
                {Array.from({ length: per - line.length }, (_, q) => <View key={q} style={[st.tile, { backgroundColor: 'transparent' }]} />)}
              </View>,
            );
            const o = line.find((x) => x === open);
            if (o) {
              const list = ranked(o).slice(0, 4);
              out.push(
                <View key={'t' + k} style={st.tray}>
                  {list.map((e, j) => {
                    const mine = !!added[e.id];
                    const inp = inPlan(e.id);
                    return (
                      <View key={e.id} style={[st.trayRow, j > 0 && st.sep]}>
                        <Tap onPress={() => onOpen(e.id)} style={st.trayThumb} accessibilityRole="button" accessibilityLabel={e.name}>
                          <ExerciseThumb ex={e} width={38} />
                        </Tap>
                        <Text style={st.trayName} numberOfLines={2}>{e.name}</Text>
                        {inp && !mine ? (
                          <Text style={st.doneNote}>{tr("уже є")}</Text>
                        ) : (
                          <Tap onPress={() => (inp ? undo(e.id) : add(o, e))} hitSlop={6} style={[st.trayPlus, inp && st.plusOn]} accessibilityRole="button" accessibilityLabel={inp ? tr("Прибрати {0} з тренування", e.name) : tr("Додати {0}", e.name)}>
                            <Icon name={inp ? 'check' : 'plus'} size={15} color={colors.accent} stroke={3} />
                          </Tap>
                        )}
                      </View>
                    );
                  })}
                  {onMore && IN_CATALOGUE.has(o) ? (
                    <Tap onPress={() => onMore(o)} style={[st.more, st.sep]} accessibilityRole="button">
                      <Text style={st.link}>{tr("Усі вправи: {0}", NAME[o].toLowerCase())}</Text>
                      <Icon name="right" size={14} color={colors.accent} />
                    </Tap>
                  ) : null}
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
              {muted.length ? (
                <View style={st.mutedRow}>
                  <Text style={st.mutedLabel}>{tr("Не пропоную:")}</Text>
                  {muted.map((x) => (
                    <Tap key={x} onPress={() => mute([x], false)} style={st.mutedChip} accessibilityRole="button" accessibilityLabel={tr("Знову пропонувати {0}", NAME[x].toLowerCase())}>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 12, paddingRight: 6, minHeight: 76 },
  sep: { borderTopWidth: 1, borderTopColor: colors.hair },
  thumbBox: { width: 52, height: 52 },
  thumb: { width: 52, height: 52, borderRadius: 11, overflow: 'hidden' },
  swap: { position: 'absolute', right: -6, bottom: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  region: { color: colors.accent, fontWeight: '800', fontSize: 11, letterSpacing: 0.6 },
  why: { color: colors.muted, fontWeight: '600', letterSpacing: 0 },
  name: { color: colors.ink, fontSize: 15, fontWeight: '700', lineHeight: 19, marginTop: 3 },
  dose: { color: colors.muted, fontSize: 12.5, marginTop: 3 },
  plus: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  plusOn: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.accent },
  mini: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 14 },
  doneText: { color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  doneRegion: { color: colors.accent, fontWeight: '700' },
  doneNote: { color: colors.faint, fontSize: 12, flexShrink: 0 },
  link: { color: colors.accent, fontSize: 12.5, fontWeight: '700' },
  linkDim: { color: colors.muted, fontSize: 12.5, fontWeight: '600' },
  hiddenRow: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 42, paddingHorizontal: 14 },
  hiddenText: { flex: 1, color: colors.faint, fontSize: 12.5 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 14, minHeight: 52 },
  noteText: { color: colors.muted, fontSize: 13, flex: 1, lineHeight: 18 },
  choose: { borderTopWidth: 1, borderTopColor: colors.hair, paddingHorizontal: 12, paddingBottom: 2 },
  chooseHead: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48 },
  chooseTitle: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '700' },
  pickBox: { gap: 8, paddingBottom: 12 },
  tabs: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 14, backgroundColor: alpha('#000000', 0.25), marginBottom: 2 },
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, paddingHorizontal: 3, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.surfaceHi },
  tabText: { color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  tabTextOn: { color: colors.ink },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: alpha('#FFFFFF', 0.04), borderWidth: 1, borderColor: 'transparent' },
  tileOn: { borderColor: alpha(colors.accent, 0.45), backgroundColor: alpha(colors.accent, 0.07) },
  tileName: { color: colors.ink, fontSize: 13.5, fontWeight: '700' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: alpha('#FFFFFF', 0.08), overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 2, backgroundColor: colors.accent },
  barOk: { backgroundColor: alpha('#FFFFFF', 0.35) },
  tileNum: { color: colors.muted, fontSize: 11.5, fontWeight: '700' },
  tray: { borderRadius: 14, backgroundColor: alpha(colors.accent, 0.06), paddingHorizontal: 10 },
  trayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingVertical: 8 },
  trayThumb: { width: 38, height: 38, borderRadius: 9, overflow: 'hidden' },
  trayName: { flex: 1, color: colors.ink, fontSize: 13.5, fontWeight: '600', lineHeight: 17 },
  trayPlus: { width: 32, height: 32, borderRadius: 16, backgroundColor: alpha(colors.accent, 0.16), alignItems: 'center', justifyContent: 'center' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 42 },
  mutedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 4 },
  mutedLabel: { color: colors.faint, fontSize: 12 },
  mutedChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: alpha('#FFFFFF', 0.06) },
  mutedText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
});
