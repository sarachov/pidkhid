// «Що відстає» в тренуванні.
// Підказки (до 3): м'яз недобирає тижневої норми, просів проти свого звичного обсягу або відстає від пари
// (задня дельта проти жимів, задня поверхня стегна проти квадрицепса). Пасують сьогоднішньому дню, свіжі м'язи,
// не більше одного «будь-коли» м'яза. Під ними — «Інші м'язи»: вкладки, плитки з тижневими підходами, а натиск
// на плитку одразу показує вправи, які «+» додає в тренування.
import React, { useMemo, useRef, useState } from 'react';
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

type Lag = { r: Region; week: number; base: number; why: string; score: number };

export function SmallMuscles({ date, onOpen, onMore }: { date: string; onOpen: (id: string) => void; onMore: () => void }) {
  const { sessions, workouts, exerciseById, planFor, addToPlan, removeExercise, historyOf, workoutOn, setDraft, draftOf } = useStore();
  const [turn, setTurn] = useState<Record<string, number>>({});
  // що вже натиснув: лишається на місці з галочкою
  const [kept, setKept] = useState<Record<string, string>>({});
  // підказки, які прибрав хрестиком
  const hidden: Region[] = [];
  // м'язи, які просив не пропонувати ніколи (довгий натиск на хрестик)
  const muted: Region[] = [];
  // перший показаний набір підказок тримаємо, щоб список не стрибав після кожного підходу
  const frozen = useRef<Region[] | null>(null);
  // остання додана кнопкою вправа: показуємо її рядком під кнопками
  const [last, setLast] = useState<Region | null>(null);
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

  // Один рядок кнопок: спершу те, що підказує тижнева статистика (із золотою рамкою), далі постійні «дрібні» м'язи.
  // Натиснув — найкраща вправа на цей м'яз уже в тренуванні, з підходами й минулою вагою.
  const EXTRAS: Region[] = ['abs', 'calves', 'forearms', 'neck', 'lowerBack', 'deltRear', 'traps', 'obliques', 'hips'];
  const hinted = tips.slice(0, 2).map((l) => l.r);
  const chips = [...new Set([...(Object.keys(kept) as Region[]), ...hinted, ...EXTRAS])].filter((r) => kept[r] || !data.mainToday.has(r)).slice(0, 9);
  const pickFor = (r: Region) => { const order = ranked(r).filter((x) => !inPlan(x.id)); return order[(turn[r] ?? 0) % Math.max(1, order.length)]; };
  const press = (r: Region) => {
    const id = kept[r];
    if (id) {
      // назад можна, поки в цій вправі нема жодного записаного підходу
      if (inPlan(id) && !canUndo(id)) return;
      if (inPlan(id)) removeExercise(date, id);
      setKept((k) => { const n = { ...k }; delete n[r]; return n; });
      setLast((x) => (x === r ? null : x));
      return;
    }
    const e = pickFor(r);
    if (!e) return;
    addWithDose(r, e);
    setKept((k) => ({ ...k, [r]: e.id }));
    setLast(r);
  };
  const lastEx = last && kept[last] ? exerciseById(kept[last]) : undefined;
  const swap = () => {
    if (!last || !lastEx || !canUndo(lastEx.id)) return;
    const order = ranked(last).filter((x) => !inPlan(x.id));
    const next = order[0];
    if (!next) return;
    removeExercise(date, lastEx.id);
    addWithDose(last, next);
    setKept((k) => ({ ...k, [last]: next.id }));
  };

  return (
    <View style={st.wrap}>
      <View style={st.chips}>
        {chips.map((r) => {
          const on = !!kept[r] && inPlan(kept[r]);
          const hint = !on && hinted.includes(r);
          return (
            <Tap
              key={r}
              onPress={() => press(r)}
              style={[st.chip, hint && st.chipHint, on && st.chipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={on ? tr("Прибрати {0} з тренування", NAME[r].toLowerCase()) : tr("Додати вправу на {0}", NAME[r].toLowerCase())}
            >
              <Icon name={on ? 'check' : 'plus'} size={14} color={on ? colors.onAccent : hint ? colors.accent : colors.muted} stroke={on ? 3.2 : 2.6} />
              <Text style={[st.chipText, hint && { color: colors.accent }, on && { color: colors.onAccent }]}>{NAME[r]}</Text>
            </Tap>
          );
        })}
        <Tap onPress={onMore} style={[st.chip, st.chipMore]} accessibilityRole="button" accessibilityLabel={tr("Інша вправа з каталогу")}>
          <Text style={st.chipText}>{tr("Ще…")}</Text>
        </Tap>
      </View>
      {last && lastEx ? (
        <View style={st.added}>
          <Tap onPress={() => onOpen(lastEx.id)} style={st.addedThumb} accessibilityRole="button" accessibilityLabel={lastEx.name}>
            <ExerciseThumb ex={lastEx} width={40} />
          </Tap>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.addedCap} numberOfLines={1}>{tr("Додано в тренування")}</Text>
            <Text style={st.addedName} numberOfLines={1}>{lastEx.name}</Text>
          </View>
          {canUndo(lastEx.id) && ranked(last).filter((x) => !inPlan(x.id)).length ? (
            <Tap onPress={swap} hitSlop={8} style={st.swap} accessibilityRole="button" accessibilityLabel={tr("Інша вправа на {0}", NAME[last].toLowerCase())}>
              <Icon name="repeat" size={14} color={colors.ink} />
              <Text style={st.swapText}>{tr("Інша")}</Text>
            </Tap>
          ) : null}
        </View>
      ) : hinted.length ? (
        <Text style={st.hint}>{tr("У золотій рамці — те, чого цього тижня було найменше. Натисни, і вправа додасться в тренування.")}</Text>
      ) : (
        <Text style={st.hint}>{tr("Натисни м’яз, і вправа на нього додасться в тренування.")}</Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { marginHorizontal: 16, gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipHint: { borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.08) },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipMore: { borderStyle: 'dashed' },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.faint, fontSize: 12.5, lineHeight: 17 },
  added: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 14, backgroundColor: alpha(colors.accent, 0.07) },
  addedThumb: { width: 40, height: 40, borderRadius: 9, overflow: 'hidden' },
  addedCap: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase' },
  addedName: { color: colors.ink, fontSize: 14.5, fontWeight: '700', marginTop: 2 },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: alpha('#FFFFFF', 0.08) },
  swapText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
});
