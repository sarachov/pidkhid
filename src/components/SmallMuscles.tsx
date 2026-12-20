// «Радимо додати» в тренуванні.
// Підказки (до 3): м'яз за 7 днів набрав менше половини норми (своєї звичної, якщо вона є) або відстає від пари
// (задня дельта проти жимів, біцепс стегна проти квадрицепса). Один м'яз на частину тіла, не більше одного
// «будь-коли» м'яза, без великих м'язів, які закриває інший день програми. Додане згортається в тонкий рядок.
// Стоїть одразу під вправами дня, над кнопкою «Додати вправу»; коли радити нічого, блоку нема зовсім.
// Самому м'яз вибирають у каталозі («Додати вправу»), там є фільтри за м'язами.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { kv } from '../kv';
import { StyleSheet, Text, View } from 'react-native';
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

export function SmallMuscles({ date, onOpen }: { date: string; onOpen: (id: string) => void }) {
  const { sessions, workouts, exerciseById, planFor, addToPlan, removeExercise, historyOf, workoutOn, setDraft, draftOf } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  // що прибрав хрестиком і що додав звідси: тримаємо до кінця дня, щоб не губилось, коли відкриваєш вправу
  const [day, setDay] = useState<DayState>(() => readDay(date));
  useEffect(() => { kv.set(DAY_KEY, JSON.stringify({ date, ...day })); }, [date, day]);
  const { hidden, added: addedRaw } = day;
  // м'язи, які просив не пропонувати ніколи
  const [muted] = useState<Region[]>(readMuted);
  // перший показаний набір підказок тримаємо, щоб список не стрибав
  const frozen = useRef<Region[] | null>(null);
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

  if (!tips.length) return null;
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={st.headTitle}>{tr("Радимо додати")}</Text>
        <Text style={st.headHint}>{tr("мало підходів за 7 днів")}</Text>
      </View>
      {tips.map((l) => {
        const order = ranked(l.r).filter((e) => !inPlan(e.id));
        const ex = order[(turn[l.r] ?? 0) % Math.max(1, order.length)];
        if (!ex) return null;
        return (
          <View key={l.r} style={[st.row, st.sep]}>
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
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10 },
  headTitle: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '800' },
  headHint: { color: colors.faint, fontSize: 12 },
  card: { marginHorizontal: 16, marginTop: 12, borderRadius: radius.l, backgroundColor: colors.surface, borderWidth: 1, borderColor: alpha(colors.line, 0.6), overflow: 'hidden' },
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
  mini: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
