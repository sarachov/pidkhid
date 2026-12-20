// Досягнення 2.0: рівні медалей (бронза → діамант), клуби млинців на штанзі,
// щомісячний персональний виклик (як в Apple Fitness), секретні нагороди і Качок, що росте.
import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, SectionTitle, Tap } from './ui';
import { Icon, IconName } from './Icon';
import { levelOf, rankOf, UNLOCKS } from './Mascot';
import { RANK_INFO, RankPath, RankPortrait, rankN } from './Legion';
import { RankUp } from './RankUp';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { dayTemplates } from '../data/templates';
import { Session, useStore } from '../store';
import { alpha, colors, fonts } from '../theme';
import { addDays, best1RM, computePRs, toDateKey, volume, weekStart, workSets } from '../utils';
import { fmtW, locale, num, toT, tr, tUnit, wUnit } from '../i18n';
import { BANK_EVERY, BANK_MAX, Service, serviceOf, useService } from '../service';

const DAY = 864e5;
/** Правила «Подвоїв», «+20 % сили» і «До відмови» стали суворішими; зароблене до цього дня лишається */
const OLD_RULES_TILL = '2026-12-20';
const dms = (k: string) => new Date(`${k}T12:00:00`).getTime();
const wkey = (d: string) => toDateKey(weekStart(new Date(`${d}T12:00:00`)));

type Tier = { need: number; name: string; date?: string };
export type Ach = {
  id: string; cat: string; icon: IconName; title: string; desc: string;
  done: boolean; have: number; need: number; unit: string; date?: string;
  tiers?: Tier[]; tier: number; secret?: boolean;
};
export type MonthCh = { key: string; kind: 'wk' | 'ton' | 'sets' | 'pr'; target: number; value: number; ok: boolean; current: boolean; first: boolean };

/** Бронза, срібло, золото, вольт, діамант */
export const TIER_C = ['#CD7F32', '#D9DEE3', '#FFC93C', '#D8B25A', '#B07BC0'];
const TIER_N = ['Бронза', 'Срібло', 'Золото', 'Вольт', 'Діамант'];

const CATS: { id: string; name: string }[] = [
  { id: 'reg', name: 'Регулярність' },
  { id: 'str', name: 'Клуб млинців' },
  { id: 'vol', name: 'Тоннаж' },
  { id: 'pr', name: 'Прогрес' },
  { id: 'style', name: 'Стиль' },
  { id: 'secret', name: 'Секретні' },
];

const BENCH = ['bench', 'wide-bench', 'smith-bench', 'smith-wide-bench'];
const SQUAT = ['squat', 'low-bar-squat', 'box-squat', 'front-squat', 'smith-squat'];
const DEAD = ['deadlift', 'sumo-deadlift', 'trap-deadlift'];
const OHP = ['ohp', 'smith-ohp', 'smith-standing-press'];

/** Усе для екрана досягнень: медалі, виклики місяців і загальний рахунок для Качка */
export function useAchData(): { list: Ach[]; months: MonthCh[]; k: number; awards: number } {
  const { sessions, workouts, exerciseById, settings, bodyweight, setSettings } = useStore();
  const data = useMemo(() => {
    const work = sessions.filter((s) => workSets(s.sets).length).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const days = [...new Set(work.map((s) => s.date))].sort();
    const dayKg = new Map<string, number>();
    const setsOn = new Map<string, number>();
    for (const s of work) {
      dayKg.set(s.date, (dayKg.get(s.date) ?? 0) + volume(s.sets));
      setsOn.set(s.date, (setsOn.get(s.date) ?? 0) + workSets(s.sets).length);
    }
    const prs = computePRs(work).sort((a, b) => (a.date < b.date ? -1 : 1));
    const out: Ach[] = [];
    const bw = bodyweight[0]?.kg ?? 0;
    const today = toDateKey();

    const RETIRED = new Set(['row4', 'm25']);
    const one = (cat: string, id: string, icon: IconName, title: string, desc: string, have: number, need: number, unit: string, date?: string, secret?: boolean) =>
      (RETIRED.has(id) && have < need) ? 0 : out.push({ id, cat, icon, title, desc, have: Math.min(have, need), need, unit, done: have >= need, tier: have >= need ? 1 : 0, date: have >= need ? date : undefined, secret });
    const ladder = (cat: string, id: string, icon: IconName, title: string, unit: string, have: number, steps: Tier[], descOf: (t: Tier) => string) => {
      const tier = steps.filter((s) => have >= s.need).length;
      const next = steps[tier];
      out.push({
        id, cat, icon, title, unit, tier, tiers: steps.map((s) => ({ ...s, date: have >= s.need ? s.date : undefined })),
        desc: next ? descOf(next) : tr("Усі рівні зібрано"),
        have: Math.min(have, next?.need ?? have), need: next?.need ?? steps[steps.length - 1].need,
        done: tier > 0, date: tier > 0 ? steps[tier - 1].date : undefined,
      });
    };
    /** Дата, коли наростаючий ряд уперше дійшов до порогу */
    const cross = (pts: { d: string; v: number }[], need: number, cumulative = false) => {
      let acc = 0;
      for (const p of pts) { acc = cumulative ? acc + p.v : Math.max(acc, p.v); if (acc >= need) return p.d; }
      return undefined;
    };
    /** Найдовша серія тижнів, де виконано умову; дати досягнення порогів */
    const frozen = serviceOf(days, settings.weeklyGoal || 3).frozen;
    const weekRun = (ok: (k: string) => boolean, needs: number[]) => {
      const dates = new Map<number, string>();
      if (!days.length) return { best: 0, dates };
      let w = weekStart(new Date(`${days[0]}T12:00:00`));
      const nowK = toDateKey(weekStart(new Date()));
      let run = 0;
      let best = 0;
      for (let i = 0; i < 600; i++) {
        const k = toDateKey(w);
        if (k > nowK) break;
        if (ok(k)) {
          run++;
          best = Math.max(best, run);
          for (const n of needs) if (run >= n && !dates.has(n)) dates.set(n, k);
        } else if (k !== nowK && !frozen.has(k)) run = 0;
        w = addDays(w, 7);
      }
      return { best, dates };
    };

    // ── Регулярність
    ladder('reg', 'wk', 'calendar', tr("Тренування"), tr("трен."), days.length,
      [[1, "Перше тренування"], [3, "Три тренування"], [10, "Новачок"], [50, "Свій у залі"], [100, "Сотня"], [250, "Ветеран"], [500, "Легенда залу"]].map(([n, name]) => ({ need: n as number, name: tr(name as string), date: days[(n as number) - 1] })),
      (t) => tr("{0} тренувань — рівень «{1}»", t.need, t.name));
    const perWeek = new Map<string, number>();
    for (const d of days) perWeek.set(wkey(d), (perWeek.get(wkey(d)) ?? 0) + 1);
    const goal = settings.weeklyGoal || 3;
    const sN = [4, 12, 26, 52];
    const sr = weekRun((k) => perWeek.has(k), sN);
    ladder('reg', 'streak', 'flame', tr("Без пропусків"), tr("тиж."), sr.best,
      [[4, "Місяць"], [12, "Квартал"], [26, "Півроку"], [52, "Рік"]].map(([n, name]) => ({ need: n as number, name: tr(name as string), date: sr.dates.get(n as number) })),
      (t) => tr("{0} тижнів поспіль, і щотижня хоч одне тренування. Відпустка серію не рве", t.need));
    const gr = weekRun((k) => (perWeek.get(k) ?? 0) >= goal, [4]);
    one('reg', 'gs4', 'check', tr("Слово тримаю"), tr("4 тижні поспіль виконати тижневу ціль ({0} трен.)", goal), gr.best, 4, tr("тиж."), gr.dates.get(4));

    const wos = workouts.filter((x) => days.includes(x.date));
    const progDays = dayTemplates.filter((t) => t.id !== 'free').map((t) => t.id);
    const weekTypes = new Map<string, Set<string>>();
    for (const x of wos) weekTypes.set(wkey(x.date), (weekTypes.get(wkey(x.date)) ?? new Set()).add(x.typeId));
    const fullWeek = progDays.length > 1 ? [...weekTypes.entries()].sort().find(([, ts]) => progDays.every((d) => ts.has(d))) : undefined;
    one('reg', 'fullw', 'star', tr("Ідеальний тиждень"), tr("За один тиждень пройти всі дні своєї програми"), fullWeek ? 1 : 0, 1, '', fullWeek?.[0]);
    const weekGroups = new Map<string, Set<string>>();
    for (const s of work) {
      const ex = exerciseById(s.exerciseId);
      if (ex) weekGroups.set(wkey(s.date), (weekGroups.get(wkey(s.date)) ?? new Set()).add(ex.group));
    }
    const six = ['legs', 'back', 'chest', 'shoulders', 'arms', 'core'];
    const bestCover = Math.max(0, ...[...weekGroups.values()].map((g) => six.filter((x) => g.has(x)).length));
    const coverWeek = [...weekGroups.entries()].sort().find(([, g]) => six.every((x) => g.has(x)))?.[0];
    one('reg', 'all6', 'layers', tr("Повний арсенал"), tr("За тиждень пропрацювати всі 6 груп: ноги, спину, груди, плечі, руки й прес"), bestCover, 6, tr("груп"), coverWeek);
    const lr = weekRun((k) => !!weekGroups.get(k)?.has('legs'), [8]);
    one('reg', 'legs8', 'dumbbell', tr("Ноги не пропускаю"), tr("8 тижнів поспіль тренувати ноги"), lr.best, 8, tr("тиж."), lr.dates.get(8));
    let back: string | undefined;
    for (let i = 1; i < days.length; i++) if (!back && (dms(days[i]) - dms(days[i - 1])) / DAY >= 14) back = days[i];
    one('reg', 'back', 'repeat', tr("Повернення"), tr("Повернутися в зал після перерви в 2+ тижні"), back ? 1 : 0, 1, '', back);

    // ── Клуб млинців: реальна вага на штанзі в робочому підході (гриф 20 + млинці по 20 з боку)
    const lift = (ids: string[]) =>
      work.filter((s) => ids.includes(s.exerciseId)).map((s) => ({ d: s.date, v: Math.max(0, ...workSets(s.sets).filter((x) => x.reps >= 1).map((x) => x.weight)) }));
    const plates = (n: number) => (n === 1 ? tr("1 млинець з боку") : n < 5 ? tr("{0} млинці з боку", n) : tr("{0} млинців з боку", n));
    const kgName = (kg: number) => `${fmtW(kg)} ${wUnit()}`;
    const plateLadder = (id: string, title: string, ids: string[], needs: number[], what: string) => {
      const pts = lift(ids);
      const top = Math.max(0, ...pts.map((p) => p.v));
      ladder('str', id, 'dumbbell', title, wUnit(), top,
        needs.map((n) => ({ need: n, name: n >= 60 && (n - 20) % 40 === 0 ? plates((n - 20) / 40) : kgName(n), date: cross(pts, n) })),
        (t) => tr("{0}: робочий підхід з {1} на штанзі", what, kgName(t.need)));
      return pts;
    };
    const pb = plateLadder('bench', tr("Жим лежачи"), BENCH, [40, 60, 100, 140], tr("Жим штанги лежачи"));
    const ps = plateLadder('squat', tr("Присід"), SQUAT, [40, 60, 100, 140, 180], tr("Присід зі штангою"));
    const pd = plateLadder('dead', tr("Станова"), DEAD, [60, 100, 140, 180, 220], tr("Станова тяга"));
    plateLadder('ohp', tr("Жим стоячи"), OHP, [30, 40, 60, 80], tr("Жим штанги стоячи"));
    // сума трьох (пауерліфтинг-тотал)
    const all3 = [...pb.map((p) => ({ ...p, l: 0 })), ...ps.map((p) => ({ ...p, l: 1 })), ...pd.map((p) => ({ ...p, l: 2 }))].sort((a, b) => (a.d < b.d ? -1 : 1));
    const m3 = [0, 0, 0];
    const totPts = all3.map((p) => { m3[p.l] = Math.max(m3[p.l], p.v); return { d: p.d, v: m3[0] + m3[1] + m3[2] }; });
    const total = Math.max(0, ...totPts.map((p) => p.v));
    ladder('str', 'total', 'trophy', tr("Сума трьох"), wUnit(), total,
      [300, 400, 500].map((n) => ({ need: n, name: tr("Клуб {0}", fmtW(n)), date: cross(totPts, n) })),
      (t) => tr("Жим лежачи + присід + станова разом — {0}", kgName(t.need)));
    if (bw) {
      const benchAny = lift(BENCH);
      one('str', 'bwp', 'user', tr("Своя вага в жимі"), tr("Вижати на груди власну вагу ({0})", kgName(bw)), Math.max(0, ...benchAny.map((p) => p.v)), bw, wUnit(), cross(benchAny, bw));
      const legsAny = work.filter((s) => /squat|deadlift|leg-press/.test(s.exerciseId) && !/db-|goblet|bw-|jump/.test(s.exerciseId))
        .map((s) => ({ d: s.date, v: Math.max(0, ...workSets(s.sets).map((x) => x.weight)) }));
      one('str', 'bwl', 'user', tr("Дві своїх ваги"), tr("Присід, станова чи жим ногами на 2× власну вагу ({0})", kgName(bw * 2)), Math.max(0, ...legsAny.map((p) => p.v)), bw * 2, wUnit(), cross(legsAny, bw * 2));
    }

    // ── Тоннаж: на що схоже те, що ти підняв
    const kgPts = days.map((d) => ({ d, v: (dayKg.get(d) ?? 0) / 1000 }));
    const totT = kgPts.reduce((a, p) => a + p.v, 0);
    ladder('vol', 'tonAll', 'scale', tr("Підняв за весь час"), tUnit(), totT,
      [[6, "Слон"], [150, "Синій кит"], [285, "Ан-225 «Мрія»"], [1000, "Тисяча тонн"], [7300, "Ейфелева вежа"]].map(([n, name]) => ({ need: n as number, name: tr(name as string), date: cross(kgPts, n as number, true) })),
      (t) => tr("Сумарно {0} т за весь час. Рівень «{1}»", num(toT(t.need)), t.name));
    const topDay = Math.max(0, ...kgPts.map((p) => p.v));
    ladder('vol', 'tonDay', 'zap', tr("За одне тренування"), tUnit(), topDay,
      [5, 10, 20].map((n) => ({ need: n, name: tr("{0} т", num(toT(n))), date: kgPts.find((p) => p.v >= n)?.d })),
      (t) => tr("Підняти {0} т за одне тренування", num(toT(t.need))));
    const topSets = Math.max(0, ...setsOn.values());
    one('vol', 'm25', 'layers', tr("Марафон"), tr("25 робочих підходів за одне тренування"), topSets, 25, tr("підх."), days.find((d) => (setsOn.get(d) ?? 0) >= 25));

    // ── Прогрес
    ladder('pr', 'prs', 'trophy', tr("Рекорди"), tr("рек."), prs.length,
      [[1, "Перший рекорд"], [5, "П’ять рекордів"], [10, "Перша десятка"], [50, "Машина рекордів"], [100, "Сотня рекордів"], [250, "Рекордсмен"]].map(([n, name]) => ({ need: n as number, name: tr(name as string), date: prs[(n as number) - 1]?.date })),
      (t) => tr("Побити свій найкращий результат {0} разів", t.need));
    const prDays = new Set(prs.map((p) => p.date));
    let ser = 0;
    let bestSer = 0;
    let serDate: string | undefined;
    for (const d of days) {
      if (prDays.has(d)) { ser++; bestSer = Math.max(bestSer, ser); if (ser >= 3 && !serDate) serDate = d; } else ser = 0;
    }
    one('pr', 'ser3', 'flame', tr("На хвилі"), tr("Рекорд на трьох тренуваннях поспіль"), bestSer, 3, tr("трен."), serDate);
    const prMonth = new Map<string, number>();
    for (const p of prs) prMonth.set(p.date.slice(0, 7), (prMonth.get(p.date.slice(0, 7)) ?? 0) + 1);
    const m12 = [...prMonth.entries()].sort().find(([, n]) => n >= 12)?.[0];
    one('pr', 'pr12', 'trophy', tr("Дюжина за місяць"), tr("12 рекордів за один календарний місяць"), Math.max(0, ...prMonth.values()), 12, tr("рек."), m12 ? prs.filter((p) => p.date.startsWith(m12))[11]?.date : undefined);
    const byEx = new Map<string, Session[]>();
    for (const s of work) byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) ?? []), s]);
    let dblKeep: string | undefined, upKeep: string | undefined;
    let dbl = 0, dblName = '', dblD: string | undefined, up = 0, upName = '', upD: string | undefined, loyal = 0, loyalName = '', loyalD: string | undefined;
    for (const [id, list] of byEx) {
      const ex = exerciseById(id);
      // старт рахуємо за найкращим із трьох перших записів: розминковий перший день не робить «подвоєння» подарунком
      const head = list.slice(0, 3);
      const w0 = Math.max(0, ...head.flatMap((h) => workSets(h.sets).map((x) => x.weight)));
      const r0 = Math.max(0, ...head.map((h) => best1RM(h.sets)));
      const wOld = Math.max(0, ...workSets(list[0].sets).map((x) => x.weight));
      const rOld = best1RM(list[0].sets);
      for (const s of list) {
        if (s.date <= OLD_RULES_TILL) {
          const wo = Math.max(0, ...workSets(s.sets).map((x) => x.weight));
          if (wOld > 0 && wo / wOld >= 2 && (!dblKeep || s.date < dblKeep)) dblKeep = s.date;
          if (rOld > 0 && best1RM(s.sets) / rOld >= 1.2 && (!upKeep || s.date < upKeep)) upKeep = s.date;
        }
        const w = Math.max(0, ...workSets(s.sets).map((x) => x.weight));
        if (w0 > 0 && w / w0 > dbl) { dbl = w / w0; dblName = ex?.name ?? ''; }
        if (w0 > 0 && w / w0 >= 2 && (!dblD || s.date < dblD)) dblD = s.date;
        const r = best1RM(s.sets);
        if (r0 > 0 && r / r0 - 1 > up) { up = r / r0 - 1; upName = ex?.name ?? ''; }
        if (r0 > 0 && r / r0 >= 1.2 && (!upD || s.date < upD)) upD = s.date;
      }
      if (list.length > loyal) { loyal = list.length; loyalName = ex?.name ?? ''; loyalD = list[29]?.date; }
    }
    one('pr', 'x2', 'zap', tr("Подвоїв"), dblName ? tr("Удвічі більша вага, ніж у перший раз (найближче: {0})", dblName) : tr("Удвічі більша вага, ніж у перший раз"), dblKeep ? 2 : Math.round(dbl * 100) / 100, 2, '×', dblKeep ?? dblD);
    one('pr', 'up20', 'chart', tr("Плюс 20% сили"), upName ? tr("Максимум у вправі на 20% більший, ніж на старті (найближче: {0})", upName) : tr("Максимум у вправі на 20% більший, ніж на старті"), upKeep ? 20 : Math.round(up * 100), 20, '%', upKeep ?? upD);
    one('pr', 'loyal', 'repeat', tr("Вірність вправі"), loyalName ? tr("Одна вправа 30 разів (лідер: {0})", loyalName) : tr("Одна вправа 30 разів"), loyal, 30, tr("разів"), loyalD);

    // ── Стиль
    const start = (x: (typeof wos)[number]) => (x.startedAt ? new Date(x.startedAt) : null);
    const end = (x: (typeof wos)[number]) => x.finishedAt ?? x.endedAt ?? null;
    const fast = wos.filter((x) => x.startedAt && end(x) && end(x)! - x.startedAt <= 50 * 60000 && (setsOn.get(x.date) ?? 0) >= 15);
    one('style', 'fast', 'timer', tr("Швидко й по ділу"), tr("15+ підходів менш ніж за 50 хвилин"), fast.length ? 1 : 0, 1, '', fast[0]?.date);
    const early = wos.filter((x) => { const t = start(x); return t && t.getHours() < 9; });
    one('secret', 'early', 'zap', tr("Ранній птах"), tr("5 тренувань, розпочатих до 9:00"), early.length, 5, tr("трен."), early[4]?.date, true);
    const late = wos.filter((x) => { const t = start(x); return t && t.getHours() >= 21; });
    one('secret', 'late', 'star', tr("Нічна зміна"), tr("5 тренувань, розпочатих після 21:00"), late.length, 5, tr("трен."), late[4]?.date, true);
    const hard = work.flatMap((s) => workSets(s.sets).filter((x) => x.feel === 3).map(() => s.date));
    // нове правило: один підхід «на межі» за тренування, щоб медаль не штовхала робити все до відмови
    const hardDays = [...new Set(hard)];
    const failKeep = hard[19] && hard[19] <= OLD_RULES_TILL ? hard[19] : undefined;
    one('style', 'fail', 'flame', tr("До відмови"), tr("20 тренувань із підходом «на межі»"), failKeep ? 20 : hardDays.length, 20, tr("трен."), failKeep ?? hardDays[19]);

    // ── Секретні: умову видно лише після отримання
    const ny = days.find((d) => d.endsWith('-12-31') || d.endsWith('-01-01'));
    one('secret', 'ny', 'star', tr("Залізний Новий рік"), tr("Тренування 31 грудня або 1 січня"), ny ? 1 : 0, 1, '', ny, true);
    const f13 = days.find((d) => d.endsWith('-13') && new Date(`${d}T12:00:00`).getDay() === 5);
    one('secret', 'f13', 'zap', tr("П’ятниця, 13-те"), tr("Тренування в п’ятницю 13-го"), f13 ? 1 : 0, 1, '', f13, true);
    const ann = days.length ? days.find((d) => Math.abs(dms(d) - dms(days[0]) - 365 * DAY) <= 7 * DAY) : undefined;
    one('secret', 'ann', 'calendar', tr("Річниця"), tr("Тренування рівно через рік після першого"), ann ? 1 : 0, 1, '', ann, true);
    const hundred = work.find((s) => workSets(s.sets).some((x) => x.weight === 100 && x.reps >= 1));
    one('secret', 'h100', 'dumbbell', tr("Рівна сотня"), tr("Робочий підхід рівно з {0} на штанзі", kgName(100)), hundred ? 1 : 0, 1, '', hundred?.date, true);
    let row = 1;
    let row4: string | undefined;
    for (let i = 1; i < days.length; i++) {
      row = Math.round((dms(days[i]) - dms(days[i - 1])) / DAY) === 1 ? row + 1 : 1;
      if (row >= 4 && !row4) row4 = days[i];
    }
    one('secret', 'row4', 'flame', tr("Без вихідних"), tr("Чотири дні поспіль у залі"), row4 ? 1 : 0, 1, '', row4, true);
    const prOn = new Map<string, number>();
    for (const p of prs) prOn.set(p.date, (prOn.get(p.date) ?? 0) + 1);
    const prDay = [...prOn.entries()].sort().find(([, n]) => n >= 5)?.[0];
    one('secret', 'prday', 'trophy', tr("Рекордний день"), tr("5 рекордів за одне тренування"), prDay ? 1 : 0, 1, '', prDay, true);
    let single: string | undefined;
    for (const list of byEx.values()) {
      let mx = 0;
      for (const s of list) {
        const ws = workSets(s.sets);
        if (mx > 0 && ws.some((x) => x.reps === 1 && x.weight > mx) && (!single || s.date < single)) single = s.date;
        mx = Math.max(mx, ...ws.map((x) => x.weight));
      }
    }
    one('secret', 'single', 'zap', tr("Синґл"), tr("Один повтор з вагою, більшою за твій попередній максимум"), single ? 1 : 0, 1, '', single, true);
    const pump = work.find((s) => workSets(s.sets).some((x) => x.reps >= 30 && x.weight > 0));
    one('secret', 'pump', 'repeat', tr("Насос"), tr("30+ повторень з вагою в одному підході"), pump ? 1 : 0, 1, '', pump?.date, true);

    // ── Виклик місяця: ціль із твоїх же попередніх місяців, +10%
    const months: MonthCh[] = [];
    if (days.length) {
      const KINDS: MonthCh['kind'][] = ['wk', 'ton', 'sets', 'pr'];
      const MIN = { wk: Math.max(6, goal * 3), ton: 10, sets: 50, pr: 4 };
      const val = (m: string, kind: MonthCh['kind']) => {
        const ds = days.filter((d) => d.startsWith(m));
        if (kind === 'wk') return ds.length;
        if (kind === 'ton') return ds.reduce((a, d) => a + (dayKg.get(d) ?? 0), 0) / 1000;
        if (kind === 'sets') return ds.reduce((a, d) => a + (setsOn.get(d) ?? 0), 0);
        return prMonth.get(m) ?? 0;
      };
      const first = new Date(`${days[0]}T12:00:00`);
      let y = first.getFullYear();
      let mo = first.getMonth();
      const curK = today.slice(0, 7);
      if (first.getDate() > 10 && days[0].slice(0, 7) !== curK) { mo++; if (mo > 11) { mo = 0; y++; } }
      const all: string[] = [];
      for (let i = 0; i < 240; i++) {
        const k = `${y}-${String(mo + 1).padStart(2, '0')}`;
        if (k > curK) break;
        all.push(k);
        mo++; if (mo > 11) { mo = 0; y++; }
      }
      // попередні повні місяці (і місяць старту) — база для цілі
      const startM = days[0].slice(0, 7);
      all.forEach((k, i) => {
        const [yy, mm] = k.split('-').map(Number);
        const fresh = k >= '2027-01' || (k === curK && k === startM);
        const kind = fresh ? 'wk' : KINDS[(yy * 12 + mm) % 4];
        const prev: number[] = [];
        for (let j = 1; j <= 3; j++) {
          const d = new Date(yy, mm - 1 - j, 15);
          const pk = toDateKey(d).slice(0, 7);
          if (pk >= startM) prev.push(val(pk, kind));
        }
        const base = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
        const dim = new Date(yy, mm, 0).getDate();
        const weeksLeft = k === startM ? Math.max(1, Math.round((dim - first.getDate() + 1) / 7)) : Math.floor(dim / 7);
        const target = fresh
          ? (k === startM ? Math.max(1, goal * weeksLeft) : Math.max(goal * 2, Math.min(goal * weeksLeft, Math.ceil(base * 1.1))))
          : Math.max(MIN[kind], Math.ceil(base * 1.1));
        const value = val(k, kind);
        months.push({ key: k, kind, target, value, ok: value >= target, current: k === curK, first: !prev.length });
        void i;
      });
    }
    const awards = out.reduce((a, x) => a + x.tier, 0) + months.filter((m) => m.ok).length;
    // ранг легіону — це служба: скільки тижнів виконано свою тижневу ціль. Вони накопичуються й не згорають
    const k = [...perWeek.values()].filter((v) => v >= goal).length;
    return { list: out, months, k, awards };
  }, [sessions, workouts, exerciseById, settings.weeklyGoal, bodyweight]);
  // ранг не падає, коли людина підняла тижневу ціль: пам'ятаємо найвищий зароблений рахунок
  const peak = settings.rankPeak ?? 0;
  React.useEffect(() => {
    if (data.k > peak) setSettings({ rankPeak: data.k });
  }, [data.k, peak]);
  return data.k >= peak ? data : { ...data, k: peak };
}

/** Сумісність зі старими викликами */
export function useAchievements(): Ach[] {
  return useAchData().list;
}

const monthName = (k: string, style: 'long' | 'short') => new Date(`${k}-15T12:00:00`).toLocaleDateString(locale(), { month: style }).replace('.', '');
const chText = (m: MonthCh) =>
  m.kind === 'wk' ? tr("Зроби {0} тренувань", m.target)
    : m.kind === 'ton' ? tr("Підніми {0} т сумарно", num(toT(m.target)))
      : m.kind === 'sets' ? tr("Зроби {0} робочих підходів", m.target)
        : tr("Побий {0} рекордів", m.target);
const chVal = (m: MonthCh, v: number) => (m.kind === 'ton' ? num(toT(Math.round(v * 10) / 10)) : String(Math.round(v)));

function MonthChallenge({ months, wide }: { months: MonthCh[]; wide?: boolean }) {
  const cur = months.find((m) => m.current);
  const past = months.filter((m) => !m.current).slice(-11);
  const got = months.filter((m) => m.ok).length;
  if (!cur) return null;
  const now = new Date();
  const left = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
  const p = Math.min(1, cur.value / cur.target);
  return (
    <View style={[st.ch, cur.ok && { borderColor: colors.accent }]}>
      <View style={[{ gap: 14 }, wide && { flexDirection: 'row', alignItems: 'center', gap: 22 }]}>
        <View style={{ flex: wide ? 1.2 : undefined, gap: 6 }}>
          <View style={st.chTop}>
            <Text style={st.chCap}>{tr("Виклик місяця · {0}", monthName(cur.key, 'long'))}</Text>
            <Text style={st.chLeft}>{cur.ok ? tr("Виконано") : left === 0 ? tr("останній день") : tr("ще {0} дн.", left)}</Text>
          </View>
          <Text style={st.chTitle}>{chText(cur)}</Text>
          <Text style={st.small}>{cur.first ? tr("Перший виклик — ціль стартова") : tr("На 10% більше, ніж твої три попередні місяці")}</Text>
          <View style={[st.track, { marginTop: 4 }]}><View style={[st.fill, { width: `${Math.max(3, p * 100)}%`, backgroundColor: colors.accent }]} /></View>
          <Text style={st.chNum}>{chVal(cur, cur.value)} <Text style={{ color: colors.faint }}>/ {chVal(cur, cur.target)}{cur.kind === 'ton' ? ` ${tUnit()}` : ''}</Text></Text>
        </View>
        <View style={{ flex: wide ? 1 : undefined, gap: 8 }}>
          <Text style={st.chCap2}>{tr("Медалі місяців · {0}", got)}</Text>
          <View style={st.chRow}>
            {[...past, cur].map((m) => (
              <View key={m.key} style={st.chMed}>
                <View style={[st.chDot, m.ok ? st.chOk : m.current ? st.chCur : st.chMiss]}>
                  {m.ok ? <Icon name="check" size={14} color="#000" /> : m.current ? <Text style={st.chPct}>{Math.round(p * 100)}</Text> : <Icon name="x" size={12} color={colors.faint} />}
                </View>
                <Text style={[st.chM, m.current && { color: colors.ink }]}>{monthName(m.key, 'short')}</Text>
              </View>
            ))}
          </View>
          <Text style={st.hint}>{tr("Здобуті медалі лишаються назавжди.")}</Text>
        </View>
      </View>
    </View>
  );
}

function Medal({ a, sel, onPress, wide }: { a: Ach; sel: boolean; onPress: () => void; wide?: boolean }) {
  const hidden = a.secret && !a.done;
  const maxed = a.tiers ? a.tier === a.tiers.length : a.done;
  const c = a.tiers ? (a.tier ? TIER_C[a.tier - 1] : null) : a.done ? (a.secret ? '#B4A2FF' : colors.accent) : null;
  const recent = !!a.date && a.date >= toDateKey(addDays(new Date(), -6));
  const sub = hidden ? tr("Секретне") : a.tiers ? (a.tier ? a.tiers[a.tier - 1].name : tr("Ще немає")) : a.desc;
  return (
    <Tap onPress={onPress} style={[st.medal, wide && { flexBasis: '15%', flexGrow: 0, maxWidth: '16%' }]} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={hidden ? tr("Секретне досягнення") : a.title}>
      <View style={[st.medalCircle, c ? { backgroundColor: c, borderColor: alpha(c, 0.4) } : st.medalOff, c && maxed && { shadowColor: c, shadowOpacity: 0.6, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }, sel && { borderColor: colors.ink }]}>
        {hidden ? <Text style={st.q}>?</Text> : <Icon name={a.icon} size={20} color={c ? '#000' : colors.faint} />}
        {recent ? <View style={st.newDot} /> : null}
      </View>
      {a.tiers ? (
        <View style={st.pips}>{a.tiers.map((_, i) => <View key={i} style={[st.pip, { backgroundColor: i < a.tier ? TIER_C[i] : colors.surfaceHi }]} />)}</View>
      ) : null}
      <Text style={[st.medalTitle, !a.done && { color: colors.muted }]} numberOfLines={2}>{hidden ? '???' : a.title}</Text>
      <Text style={st.medalSub} numberOfLines={2}>{sub}</Text>
      {!maxed && !hidden ? <View style={st.medalTrack}><View style={[st.medalFill, { width: `${Math.max(4, (a.have / a.need) * 100)}%` }]} /></View> : null}
    </Tap>
  );
}

const maxedOf = (a: Ach) => (a.tiers ? a.tier === a.tiers.length : a.done);
const nearOf = (list: Ach[], n: number) =>
  list.filter((a) => !a.secret && !maxedOf(a) && a.need > 0).sort((a, b) => b.have / b.need - a.have / a.need).slice(0, n);
const valOf = (a: Ach, v: number) => (a.unit === wUnit() ? fmtW(Math.round(v * 2) / 2) : a.unit === tUnit() ? num(toT(Math.round(v * 10) / 10)) : num(Math.round(v * 10) / 10));

/** Три найближчі нагороди на головному: що саме лишилось зробити */
export function NearAwards({ onPress }: { onPress: () => void }) {
  const { list } = useAchData();
  const near = nearOf(list, 3);
  if (!near.length) return null;
  return (
    <Tap onPress={onPress} style={st.near} accessibilityRole="button" accessibilityLabel={tr("Найближчі нагороди")}>
      <View style={st.nearHead}>
        <Text style={st.catName}>{tr("Найближчі нагороди")}</Text>
        <Icon name="right" size={16} color={colors.muted} />
      </View>
      {near.map((a) => {
        const next = a.tiers?.[a.tier];
        const left = Math.max(0, a.need - a.have);
        return (
          <View key={a.id} style={st.nearRow}>
            <View style={st.nearIcon}><Icon name={a.icon} size={18} color={colors.accent} /></View>
            <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
              <View style={st.nearTop}>
                <Text style={st.nearTitle} numberOfLines={2}>{a.title}{next ? ` · ${next.name}` : ''}</Text>
                <Text style={st.nearLeft}>{tr("ще {0}", `${valOf(a, left)}${a.unit ? `\u00A0${a.unit}` : ''}`).replace(/ (?=\S+$)/, '\u00A0')}</Text>
              </View>
              <View style={st.nearTrack}><View style={[st.nearFill, { width: `${Math.max(4, Math.min(100, (a.have / a.need) * 100))}%` }]} /></View>
            </View>
          </View>
        );
      })}
    </Tap>
  );
}

const honorName = (h: 'triumph' | 'ovation') => (h === 'triumph' ? tr("Тріумф") : tr("Овація"));

/** Відпустка (запас заморозок серії) і тріумфи місяців */
function ServiceBlock() {
  const sv: Service = useService();
  const honors = [...sv.honors.entries()].sort().slice(-6);
  const tri = [...sv.honors.values()].filter((h) => h === 'triumph').length;
  const ova = sv.honors.size - tri;
  return (
    <View style={st.svc}>
      <View style={st.svcRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={st.chCap}>{tr("Відпустка")}</Text>
          <Text style={st.small}>
            {sv.bank >= BANK_MAX
              ? tr("Запас повний. Пропустиш тиждень — серія не згорить.")
              : tr("Пропущений тиждень не рве серію. Одна відпустка за кожні {0} тижні в строю. До наступної: {1} тиж.", BANK_EVERY, sv.toNext)}
          </Text>
        </View>
        <View style={st.svcDots} accessibilityLabel={tr("Відпусток у запасі: {0} з {1}", sv.bank, BANK_MAX)}>
          {Array.from({ length: BANK_MAX }, (_, i) => (
            <View key={i} style={[st.svcDot, i < sv.bank && st.svcDotOn]}>
              <Icon name="calendar" size={16} color={i < sv.bank ? '#1A1408' : colors.faint} />
            </View>
          ))}
        </View>
      </View>
      <View style={st.svcLine} />
      <View style={{ gap: 6 }}>
        <View style={st.chTop}>
          <Text style={st.chCap}>{tr("Тріумфи")}</Text>
          <Text style={st.chLeft}>{tr("тріумфів {0} · овацій {1}", tri, ova)}</Text>
        </View>
        <Text style={st.small}>{tr("Місяць, де кожен тиждень у строю, — тріумф. З однією відпусткою — овація.")}</Text>
        {honors.length ? (
          <View style={st.honRow}>
            {honors.map(([ym, h]) => (
              <View key={ym} style={[st.hon, h === 'triumph' && st.honTri]}>
                <Text style={[st.honM, h === 'triumph' && { color: '#1A1408' }]}>{monthName(ym, 'short')}</Text>
                <Text style={[st.honT, h === 'triumph' && { color: '#1A1408' }]}>{honorName(h)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function AchievementsCard({ flat, wide }: { flat?: boolean; wide?: boolean }) {
  const { list, months, k, awards } = useAchData();
  const [sel, setSel] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [up, setUp] = useState(false);
  const lv = levelOf(k);
  const near = nearOf(list, wide ? 6 : 4);
  const fmtD = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  const val = (a: Ach, v: number) => (a.unit === wUnit() ? fmtW(Math.round(v * 2) / 2) : a.unit === tUnit() ? num(toT(Math.round(v * 10) / 10)) : num(Math.round(v * 10) / 10));
  const cur = sel ? list.find((a) => a.id === sel) : null;
  const left = lv.next ? lv.next.at - k : 0;
  const pts = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? tr("нагорода") : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? tr("нагороди") : tr("нагород"));
  const detail = cur ? (
    <View style={st.achDetail}>
      {cur.secret && !cur.done ? (
        <>
          <Text style={st.achDTitle}>{tr("Секретне досягнення")}</Text>
          <Text style={st.small}>{tr("Умову не розкриваємо. Тренуйся — і воно відкриється саме.")}</Text>
        </>
      ) : (
        <>
          <Text style={st.achDTitle}>{cur.title}</Text>
          <Text style={st.small}>{cur.desc}</Text>
          {cur.tiers ? (
            <View style={{ gap: 6, marginTop: 4 }}>
              {cur.tiers.map((t, i) => {
                const got = i < cur.tier;
                const isNext = i === cur.tier;
                return (
                  <View key={i} style={st.tierRow}>
                    <View style={[st.tierDot, { backgroundColor: got ? TIER_C[i] : colors.surfaceHi }]} />
                    <Text style={[st.tierName, !got && { color: colors.muted }]}>{t.name}</Text>
                    <Text style={st.tierMeta}>{tr(TIER_N[i])} · {val(cur, t.need)} {cur.unit}</Text>
                    <Text style={[st.tierWhen, got && { color: colors.accent }]}>
                      {got ? (t.date ? fmtD(t.date) : '✓') : isNext ? tr("{0} / {1}", val(cur, cur.have), val(cur, t.need)) : ''}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : cur.done ? (
            <Text style={[st.goalEta, { color: colors.accent }]}>{cur.date ? tr("Отримано {0}", fmtD(cur.date)) : tr("Отримано")}</Text>
          ) : (
            <>
              <View style={st.track}><View style={[st.fill, { width: `${Math.max(3, (cur.have / cur.need) * 100)}%`, backgroundColor: colors.accent }]} /></View>
              <Text style={st.goalEta}>{tr("{0} / {1} {2} · лишилось {3}", val(cur, cur.have), val(cur, cur.need), cur.unit, val(cur, Math.max(0, cur.need - cur.have)))}</Text>
            </>
          )}
        </>
      )}
    </View>
  ) : null;
  return (
    <>
      <SectionTitle hint={tr("{0} з {1} медалей", list.filter((a) => a.done).length, list.filter((a) => !a.secret || a.done).length)} style={flat ? { paddingHorizontal: 0 } : undefined}>{tr("Досягнення")}</SectionTitle>
      <Card style={[st.card, flat && st.flat]}>
        <View style={[st.hero, wide && { flexDirection: 'row', alignItems: 'center' }]}>
          <Tap onPress={() => lv.n && setUp(true)} style={st.mascotBox} accessibilityRole="button" accessibilityLabel={tr("Мій ранг")}><RankPortrait k={k} size={wide ? 200 : 176} /></Tap>
          <View style={{ flex: 1, gap: 6, alignSelf: 'stretch', justifyContent: 'center' }}>
            <Text style={st.lvlCap}>{lv.n ? RANK_INFO[lv.n - 1].latin : tr("Старт")}</Text>
            <Text style={st.lvlName}>{lv.n ? rankOf(lv.n) : tr("Новобранець")}</Text>
            <Text style={st.small}>{tr(lv.n ? RANK_INFO[lv.n - 1].desc : "Виконай тижневу ціль, і ти в легіоні.")}</Text>
            {lv.next ? (
              <View style={st.track}><View style={[st.fill, { width: `${Math.max(4, ((k - lv.prevAt) / (lv.next.at - lv.prevAt)) * 100)}%`, backgroundColor: colors.accent }]} /></View>
            ) : null}
          </View>
        </View>

        <RankPath k={k} />
        {up ? <RankUp k={k} replay onClose={() => setUp(false)} /> : null}

        <ServiceBlock />

        <MonthChallenge months={months} wide={wide} />

        {!all ? (
          <View style={st.catBlock}>
            <View style={st.catHead}>
              <Text style={st.catName}>{tr("Майже твоє")}</Text>
            </View>
            <View style={st.medals}>
              {near.map((a) => <Medal key={a.id} a={a} wide={wide} sel={sel === a.id} onPress={() => setSel(sel === a.id ? null : a.id)} />)}
            </View>
            {near.some((a) => a.id === sel) ? detail : null}
          </View>
        ) : null}
        <Tap onPress={() => { setAll(!all); setSel(null); }} style={st.more} accessibilityRole="button" accessibilityState={{ expanded: all }}>
          <Text style={st.moreText}>{all ? tr("Згорнути") : tr("Показати всі досягнення")}</Text>
          <Icon name={all ? 'minus' : 'plus'} size={16} color={colors.ink} />
        </Tap>

        {all && CATS.map((c) => {
          const items = list.filter((a) => a.cat === c.id);
          if (!items.length) return null;
          const got = items.reduce((a, x) => a + x.tier, 0);
          const max = items.reduce((a, x) => a + (x.tiers?.length ?? 1), 0);
          const open = items.some((a) => a.id === sel);
          return (
            <View key={c.id} style={st.catBlock}>
              <View style={st.catHead}>
                <Text style={st.catName}>{tr(c.name)}</Text>
                <Text style={st.catN}>{got} / {max}</Text>
              </View>
              <View style={st.medals}>
                {items.map((a) => <Medal key={a.id} a={a} wide={wide} sel={sel === a.id} onPress={() => setSel(sel === a.id ? null : a.id)} />)}
              </View>
              {open ? detail : null}
            </View>
          );
        })}
      </Card>
    </>
  );
}

/** Смужка рангу на головному: портрет, ранг, шлях до наступного; тап — до нагород */
export function RankStrip({ onPress }: { onPress: () => void }) {
  const { k } = useAchData();
  const n = rankN(k);
  const next = UNLOCKS.find((u) => u.at > k) ?? null;
  const prevAt = [...UNLOCKS].reverse().find((u) => u.at <= k)?.at ?? 0;
  const left = next ? next.at - k : 0;
  const pts = (x: number) => (x % 10 === 1 && x % 100 !== 11 ? tr("тиждень служби") : [2, 3, 4].includes(x % 10) && ![12, 13, 14].includes(x % 100) ? tr("тижні служби") : tr("тижнів служби"));
  return (
    <Tap onPress={onPress} style={st.strip} accessibilityRole="button" accessibilityLabel={tr("Досягнення: рівень {0}", n)}>
      <RankPortrait k={k} size={86} numeral={false} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={st.stripCap}>{tr("Твій ранг")} · {n} / 10</Text>
        <Text style={st.stripName} numberOfLines={2}>{n ? rankOf(n) : tr("Новобранець")}</Text>
        {next ? (
          <>
            <View style={st.stripTrack}><View style={[st.stripFill, { width: `${Math.max(5, ((k - prevAt) / (next.at - prevAt)) * 100)}%` }]} /></View>
            <Text style={st.stripNext} numberOfLines={2}>{tr("До {0}", rankOf(n + 1))} · {tr("ще {0} {1}", left, pts(left))}</Text>
          </>
        ) : (
          <Text style={st.stripNext}>{tr("Ти на вершині. Ave, Caesar!")}</Text>
        )}
      </View>
      <Icon name="right" size={18} color={colors.muted} />
    </Tap>
  );
}

const MSEEN = 'virtus:medals-seen';
/** Коротке привітання вгорі екрана, коли щойно зароблено медаль або її новий рівень */
export function MedalGate() {
  const { list } = useAchData();
  const [toast, setToast] = useState<{ title: string; sub: string } | null>(null);
  const seen = React.useRef<Record<string, number> | null>(null);
  const sig = list.map((a) => `${a.id}:${a.tier}`).join(',');
  const check = () => {
    if (!seen.current) return;
    const fresh = toDateKey(addDays(new Date(), -2));
    let hit: { title: string; sub: string } | null = null;
    let changed = false;
    for (const a of list) {
      const was = seen.current[a.id] ?? 0;
      if (a.tier === was) continue;
      changed = true;
      // вітаємо лише за щойно зароблене; перенесені з іншого пристрою записи — мовчки
      if (a.tier > was && a.date && a.date >= fresh && !hit) hit = { title: a.title, sub: a.tiers ? a.tiers[a.tier - 1]?.name ?? '' : a.desc };
      seen.current[a.id] = a.tier;
    }
    if (changed) AsyncStorage.setItem(MSEEN, JSON.stringify(seen.current)).catch(() => {});
    if (hit) setToast(hit);
  };
  React.useEffect(() => {
    let live = true;
    AsyncStorage.getItem(MSEEN).then((v) => {
      if (!live) return;
      try { seen.current = v ? JSON.parse(v) : null; } catch { seen.current = null; }
      if (!seen.current) {
        // перший запуск: мовчки запам'ятовуємо те, що вже є
        seen.current = Object.fromEntries(list.map((a) => [a.id, a.tier]));
        AsyncStorage.setItem(MSEEN, JSON.stringify(seen.current)).catch(() => {});
      } else check();
    }).catch(() => {});
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(check, [sig]);
  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={st.toastWrap}>
      <Tap onPress={() => setToast(null)} style={st.toast} accessibilityRole="button" accessibilityLabel={tr("Нова медаль")}>
        <Icon name="trophy" size={22} color={colors.gold} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.toastCap}>{tr("Нова медаль")}</Text>
          <Text style={st.toastTitle} numberOfLines={1}>{toast.title}{toast.sub ? ` · ${toast.sub}` : ''}</Text>
        </View>
      </Tap>
    </View>
  );
}

const SEEN = 'virtus:rank-seen';
/** Показує екран нового рангу один раз, коли ранг виріс; у перший запуск мовчки запам'ятовує поточний */
export function RankUpGate() {
  const { k } = useAchData();
  // святкуємо лише ранг, зароблений цього тижня; перенесені з іншого пристрою записи — мовчки
  const earnedNow = useService().nowHit;
  const n = rankN(k);
  const [show, setShow] = useState(false);
  const ready = React.useRef(false);
  const seen = React.useRef<number | null>(null);
  React.useEffect(() => {
    let live = true;
    AsyncStorage.getItem(SEEN).then((v) => {
      if (!live) return;
      seen.current = v === null ? null : Number(v);
      ready.current = true;
      if (seen.current === null || n < seen.current) { seen.current = n; AsyncStorage.setItem(SEEN, String(n)).catch(() => {}); }
      else if (n > seen.current) { if (earnedNow) setShow(true); else { seen.current = n; AsyncStorage.setItem(SEEN, String(n)).catch(() => {}); } }
    }).catch(() => { ready.current = true; });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => {
    if (!ready.current || seen.current === null) return;
    if (n > seen.current && earnedNow) setShow(true);
    else if (n !== seen.current) { seen.current = n; AsyncStorage.setItem(SEEN, String(n)).catch(() => {}); }
  }, [n]);
  if (!show) return null;
  return <RankUp k={k} onClose={() => { seen.current = n; AsyncStorage.setItem(SEEN, String(n)).catch(() => {}); setShow(false); }} />;
}

/** Портрет Цезаря на головному: рамка за рангом, тап — до досягнень */
export function MascotBadge({ onPress, size = 58 }: { onPress: () => void; size?: number }) {
  const { list, k } = useAchData();
  const lv = levelOf(k);
  const fresh = list.some((a) => a.done && a.date && a.date >= toDateKey(addDays(new Date(), -6)));
  return (
    <Tap onPress={onPress} style={[st.mBadge, { width: size + 14, height: size + 14, borderRadius: (size + 14) / 2 }]} accessibilityRole="button" accessibilityLabel={tr("Досягнення: рівень {0}", lv.n)}>
      <RankPortrait k={k} size={size + 14} numeral={false} />
      <View style={st.mLvl}><Text style={st.mLvlText}>{rankN(k) ? rankOf(rankN(k)) : tr("Новобранець")}</Text></View>
      {fresh ? <View style={st.mDot} /> : null}
    </Tap>
  );
}

const st = StyleSheet.create({
  toastWrap: { position: 'absolute', bottom: 104, left: 0, right: 0, alignItems: 'center', zIndex: 50, paddingHorizontal: 16 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: '#211B12', borderWidth: 1, borderColor: colors.gold, maxWidth: 420, width: '100%', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  toastCap: { color: colors.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  toastTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  near: { marginTop: 18, padding: 16, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, gap: 14 },
  nearHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nearRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nearIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(colors.accent, 0.1), borderWidth: 1, borderColor: alpha(colors.accent, 0.3) },
  nearTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  nearTitle: { color: colors.ink, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  nearLeft: { color: colors.accent, fontSize: 12, fontWeight: '800', flexShrink: 0 },
  nearTrack: { height: 5, borderRadius: 3, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  nearFill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  svc: { padding: 16, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: colors.hair, gap: 14, marginBottom: 14 },
  svcRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  svcDots: { flexDirection: 'row', gap: 8 },
  svcDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.hair, borderStyle: 'dashed' },
  svcDotOn: { backgroundColor: colors.accent, borderColor: alpha(colors.accent, 0.4), borderStyle: 'solid' },
  svcLine: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  honRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  hon: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: alpha(colors.accent, 0.4), alignItems: 'center' },
  honTri: { backgroundColor: colors.accent },
  honM: { color: colors.muted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  honT: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  card: { marginHorizontal: 16, padding: 16 },
  flat: { marginHorizontal: 0 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  hint: { color: colors.faint, fontSize: 12, lineHeight: 17 },
  goalEta: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  catBlock: { marginTop: 18 },
  catHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  catName: { color: colors.ink, fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  catN: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14, paddingVertical: 8, paddingLeft: 6, paddingRight: 14, borderRadius: 22, backgroundColor: alpha(colors.accent, 0.07), borderWidth: 1, borderColor: alpha(colors.accent, 0.28) },
  stripCap: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  stripName: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, lineHeight: 28, textTransform: 'uppercase' },
  stripTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceHi, overflow: 'hidden', marginTop: 2 },
  stripFill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  stripNext: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  mBadge: { alignItems: 'center', justifyContent: 'center', shadowColor: colors.accent, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  mLvl: { position: 'absolute', bottom: -6, alignSelf: 'center', minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  mLvlText: { color: '#1A1408', fontSize: 10, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.5 },
  mDot: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF4D3D', borderWidth: 2, borderColor: colors.bg },
  stageAt: { color: colors.faint, fontSize: 9, fontWeight: '700' },
  hero: { gap: 16, alignItems: 'center', paddingBottom: 16, marginBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  mascotBox: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  caesar: { overflow: 'hidden', borderWidth: 3, borderColor: colors.accent, backgroundColor: '#E2C58C' },
  caesarSign: { position: 'absolute', right: -6, bottom: -10 },
  lvlCap: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  lvlName: { color: colors.ink, fontFamily: fonts.display, fontSize: 30, lineHeight: 34, textTransform: 'uppercase' },
  stages: { gap: 8, paddingTop: 8 },
  stage: { width: 74, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.03)' },
  stageOn: { backgroundColor: alpha(colors.accent, 0.08) },
  stageTxt: { color: colors.faint, fontSize: 10, fontWeight: '700', textAlign: 'center', paddingHorizontal: 4 },
  ch: { padding: 16, borderRadius: 16, backgroundColor: alpha(colors.accent, 0.05), borderWidth: 1, borderColor: alpha(colors.accent, 0.25) },
  chTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chCap: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', flexShrink: 1 },
  chCap2: { color: colors.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  chLeft: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  chTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, lineHeight: 26, textTransform: 'uppercase' },
  chNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 18 },
  chRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chMed: { alignItems: 'center', gap: 4, width: 38 },
  chDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  chOk: { backgroundColor: colors.accent, borderColor: alpha(colors.accent, 0.4) },
  chCur: { borderColor: colors.accent, borderStyle: 'dashed', backgroundColor: 'transparent' },
  chMiss: { borderColor: colors.hair, backgroundColor: 'rgba(255,255,255,0.03)' },
  chPct: { color: colors.accent, fontSize: 10, fontWeight: '900' },
  chM: { color: colors.faint, fontSize: 10, fontWeight: '700' },
  medals: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, columnGap: 8 },
  medal: { flexBasis: '22%', flexGrow: 1, minWidth: 70, alignItems: 'center', gap: 6 },
  medalCircle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  medalOff: { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: colors.hair, borderStyle: 'dashed' },
  q: { color: colors.faint, fontFamily: fonts.display, fontSize: 22 },
  pips: { flexDirection: 'row', gap: 3 },
  pip: { width: 8, height: 4, borderRadius: 2 },
  newDot: { position: 'absolute', top: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF4D3D', borderWidth: 2, borderColor: '#111' },
  medalSub: { color: colors.faint, fontSize: 10, textAlign: 'center', lineHeight: 13 },
  medalTitle: { color: colors.ink, fontSize: 11, fontWeight: '700', textAlign: 'center', lineHeight: 14 },
  medalTrack: { width: 44, height: 3, borderRadius: 2, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  medalFill: { height: '100%', backgroundColor: colors.accent },
  achDetail: { marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)', gap: 8 },
  achDTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  more: { marginTop: 18, height: 46, borderRadius: 14, borderWidth: 1, borderColor: colors.hair, backgroundColor: 'rgba(255,255,255,0.04)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  moreText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tierDot: { width: 14, height: 14, borderRadius: 7 },
  tierName: { color: colors.ink, fontSize: 13, fontWeight: '700', flex: 1 },
  tierMeta: { color: colors.faint, fontSize: 12 },
  tierWhen: { color: colors.muted, fontSize: 12, fontWeight: '700', minWidth: 80, textAlign: 'right' },
});
