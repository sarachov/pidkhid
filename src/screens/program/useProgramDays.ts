// Дані для «Моїх днів»: кожен день програми з цифрами, стан у колі, тиждень.
import { useMemo } from 'react';
import { dayTemplates, DayTemplate, repRange, isCatalogDay } from '../../data/templates';
import { equipOf } from '../../data/exerciseInfo';
import { Exercise } from '../../data/exercises';
import { Session, useStore, Workout } from '../../store';
import { addDays, suggestNext, toDateKey, topWeight, volume, weekStart, workSets } from '../../utils';

export type DayState = 'today' | 'next' | 'done' | 'later' | 'never';

export type DayGoal = {
  ex: Exercise;
  /** підходи минулого разу; null — цю вправу в цей день ще не робив */
  last: Session | null;
  /** ціль на наступний раз */
  target: { weight: number; reps: number } | null;
  /** що змінилось проти минулого разу */
  step: 'weight' | 'reps' | 'same' | 'first';
  /** на скільки більша вага, якщо step = weight */
  plus: number;
};

export type DayStat = {
  t: DayTemplate;
  index: number;
  state: DayState;
  /** скільки разів зроблено (лише тренування із записаними підходами) */
  count: number;
  lastDate: string | null;
  /** коли зроблено в цьому колі */
  doneOn: string | null;
  lastTons: number;
  prevTons: number | null;
  avgMin: number | null;
  goals: DayGoal[];
  /** останні тренування цього дня: дата, тонни, хвилини */
  history: { date: string; tons: number; min: number | null }[];
  doneCount: Map<string, number>;
};

export type ProgramDays = {
  days: DayStat[];
  /** день, який показуємо головним: сьогоднішній, якщо вже почав, інакше наступний за колом */
  heroId: string;
  nextId: string;
  todayW: Workout | undefined;
  /** сьогоднішнє тренування вже має записані підходи */
  todayDone: number;
  todayPlanned: number;
  /** яке за рахунком коло */
  cycle: number;
  week: { date: string; trained: boolean; today: boolean }[];
  weekDone: number;
  goal: number;
};

const minsOf = (w: Workout) => {
  const end = w.finishedAt ?? w.endedAt;
  const m = w.startedAt && end ? (end - w.startedAt) / 60000 : 0;
  return m >= 10 && m <= 240 ? Math.round(m) : null;
};

export function useProgramDays(): ProgramDays {
  const { workouts, sessions, exerciseById, settings, program } = useStore();
  return useMemo(() => {
    const today = toDateKey();
    const byDate = new Map<string, Session[]>();
    for (const s of sessions) if (workSets(s.sets).length) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
    const real = workouts.filter((w) => byDate.has(w.date)).sort((a, b) => (a.date < b.date ? 1 : -1));
    const order = dayTemplates.map((t) => t.id);
    const todayW = workouts.find((w) => w.date === today);
    const todayType = todayW && order.includes(todayW.typeId) ? todayW.typeId : null;

    // наступний за колом: день після останнього зробленого дня програми (сьогоднішній теж рахуємо)
    const lastMain = real.find((w) => order.includes(w.typeId));
    const nextId = lastMain ? order[(order.indexOf(lastMain.typeId) + 1) % order.length] : order[0];
    const heroId = todayType ?? nextId;

    // коло: йдемо від найновішого назад, поки день не повториться
    const inCycle = new Map<string, string>();
    for (const w of real) {
      if (!order.includes(w.typeId)) continue;
      if (inCycle.has(w.typeId)) break;
      inCycle.set(w.typeId, w.date);
    }
    // коло закрите, якщо наступний день уже є в ньому: починається нове
    if (inCycle.has(nextId) && !(todayType && todayType === nextId)) inCycle.clear();
    const mainCount = real.filter((w) => order.includes(w.typeId)).length;
    const cycle = Math.floor(Math.max(0, mainCount - inCycle.size) / Math.max(1, order.length)) + 1;

    const days: DayStat[] = dayTemplates.map((t, index) => {
      const ws = real.filter((w) => w.typeId === t.id);
      const last = ws[0];
      const tonsOf = (date: string) => (byDate.get(date) ?? []).reduce((n, s) => n + volume(s.sets), 0) / 1000;
      const mins = ws.map(minsOf).filter((m): m is number => m !== null);
      const doneCount = new Map<string, number>();
      for (const w of ws) for (const s of byDate.get(w.date) ?? []) doneCount.set(s.exerciseId, (doneCount.get(s.exerciseId) ?? 0) + 1);
      const lastSessions = last ? byDate.get(last.date) ?? [] : [];
      // збережена своя програма: показуємо її план, тож картка й редактор збігаються
      const own = !!program && t.id.startsWith('u') && !isCatalogDay(t.id);
      const ids = (own ? t.blocks.flatMap((b) => b.ids) : lastSessions.length ? lastSessions.map((s) => s.exerciseId) : t.blocks.map((b) => b.ids[0]))
        .filter((id, i, arr) => !!id && arr.indexOf(id) === i);
      const goals: DayGoal[] = [];
      for (const id of ids) {
        const ex = exerciseById(id);
        if (!ex) continue;
        const ls = lastSessions.find((s) => s.exerciseId === id) ?? null;
        const tg = t.targets?.[id];
        const n = ls ? suggestNext(ls.sets, ex.timed, equipOf(id) === 'dumbbell', tg ? repRange(tg.reps) : null) : null;
        const top = ls ? topWeight(ls.sets) : 0;
        const atTop = ls ? workSets(ls.sets).filter((x) => x.weight === top) : [];
        const minReps = atTop.length ? Math.min(...atTop.map((x) => x.reps)) : 0;
        const step: DayGoal['step'] = !n ? 'first' : n.weight > top ? 'weight' : n.reps > minReps ? 'reps' : 'same';
        goals.push({ ex, last: ls, target: n ? { weight: n.weight, reps: n.reps } : null, step, plus: n && n.weight > top ? Math.round((n.weight - top) * 10) / 10 : 0 });
      }
      const state: DayState = todayType === t.id ? 'today' : t.id === nextId && !todayType ? 'next' : t.id === nextId ? 'next' : inCycle.has(t.id) ? 'done' : ws.length ? 'later' : 'never';
      return {
        t, index, state,
        count: ws.length,
        lastDate: last?.date ?? null,
        doneOn: inCycle.get(t.id) ?? null,
        lastTons: last ? tonsOf(last.date) : 0,
        prevTons: ws[1] ? tonsOf(ws[1].date) : null,
        avgMin: mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null,
        goals,
        history: ws.slice(0, 6).map((w) => ({ date: w.date, tons: tonsOf(w.date), min: minsOf(w) })),
        doneCount,
      };
    });

    const ws0 = weekStart(new Date());
    const week = Array.from({ length: 7 }, (_, i) => {
      const date = toDateKey(addDays(ws0, i));
      return { date, trained: byDate.has(date), today: date === today };
    });
    const todaySessions = byDate.get(today) ?? [];
    return {
      days, heroId, nextId, todayW,
      todayDone: todaySessions.length,
      todayPlanned: Math.max(todayW?.plan?.length ?? 0, todaySessions.length),
      cycle,
      week,
      weekDone: week.filter((d) => d.trained).length,
      goal: settings.weeklyGoal || 3,
    };
  }, [workouts, sessions, exerciseById, settings.weeklyGoal, program]); // eslint-disable-line react-hooks/exhaustive-deps
}
