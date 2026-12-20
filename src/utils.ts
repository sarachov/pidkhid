export type WorkSet = { weight: number; reps: number; /** розминковий підхід: не рахується в рекордах і тоннажі */ warm?: boolean; /** як далося: 1 легко, 2 норм, 3 на межі */ feel?: 1 | 2 | 3; /** тип підходу: дроп-сет (одразу після попереднього, з меншою вагою) або до відмови */ kind?: 'drop' | 'fail' };
import { fmtW, getStepKg, locale, num, pluralTr, tr } from './i18n';
/** Німецькою день пишуть із крапкою: 20. Dezember */
const dayDot = () => (locale().startsWith('de') ? '.' : locale().startsWith('pt') ? ' de' : '');

const pad = (n: number) => String(n).padStart(2, '0');

/** Локальна дата у форматі YYYY-MM-DD */
export function toDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Понеділок тижня, до якого належить дата */
export function weekStart(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (r.getDay() + 6) % 7; // пн = 0
  r.setDate(r.getDate() - day);
  return r;
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

const monthsGen = [
  tr("січня"), tr("лютого"), tr("березня"), tr("квітня"), tr("травня"), tr("червня"),
  tr("липня"), tr("серпня"), tr("вересня"), tr("жовтня"), tr("листопада"), tr("грудня"),
];
const weekdays = [tr("нд"), tr("пн"), tr("вт"), tr("ср"), tr("чт"), tr("пт"), tr("сб")];

export function formatDay(key: string): string {
  const d = fromDateKey(key);
  return `${d.getDate()}${dayDot()} ${monthsGen[d.getMonth()]}`;
}

export function formatDayShort(key: string): string {
  const d = fromDateKey(key);
  return `${weekdays[d.getDay()]}, ${d.getDate()}${dayDot()} ${monthsGen[d.getMonth()]}`;
}

export function relativeDay(key: string, today: string = toDateKey()): string {
  const diff = Math.round((fromDateKey(today).getTime() - fromDateKey(key).getTime()) / 86400000);
  if (diff === 0) return tr("сьогодні");
  if (diff === 1) return tr("вчора");
  if (diff < 7) return tr("{0} {1} тому", diff, plural(diff, 'день', 'дні', 'днів'));
  if (diff < 14) return tr("тиждень тому");
  return formatDay(key);
}

export function weekRangeLabel(start: Date): string {
  const end = addDays(start, 6);
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()}–${end.getDate()}${dayDot()} ${monthsGen[end.getMonth()]}`;
  }
  return `${start.getDate()}${dayDot()} ${monthsGen[start.getMonth()]} – ${end.getDate()}${dayDot()} ${monthsGen[end.getMonth()]}`;
}

export function plural(n: number, one: string, few: string, many: string): string {
  return pluralTr(n, one, few, many);
}

function pluralUk(n: number, one: string, few: string, many: string): string {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}

/** 57.5 → "57,5"; 60 → "60" */
export function fmtNum(n: number): string {
  return num(n);
}

export { fmtW } from './i18n';

/** 12840 → "12 840" */
export function fmtInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
}

export function fmtSet(s: WorkSet, timed = false): string {
  const tail = timed ? tr("{0}с", s.reps) : `${s.reps}`;
  const mark = s.kind === 'drop' ? '↓' : s.kind === 'fail' ? '!' : '';
  if (!s.weight) return tail + mark;
  return `${fmtW(s.weight)}×${tail}${mark}`;
}

/** Робочі підходи (без розминки) */
export const workSets = (sets: WorkSet[]): WorkSet[] => sets.filter((s) => !s.warm);

export function fmtSets(sets: WorkSet[], timed = false): string {
  const ws = workSets(sets);
  const list = ws.length ? ws : sets;
  // вправи з власною вагою: "10, 9, 8 повт"
  if (list.length && list.every((s) => !s.weight)) return `${list.map((s) => s.reps).join(', ')} ${timed ? tr("с") : tr("повт")}`;
  return list.map((s) => fmtSet(s, timed)).join(' / ');
}

/** Тоннаж; для вправ без ваги рахуємо повтори */
export function volume(sets: WorkSet[]): number {
  // лише підходи з вагою: секунди планки й повтори з власною вагою — не кілограми
  return workSets(sets).reduce((sum, s) => sum + (s.weight > 0 ? s.weight * s.reps : 0), 0);
}

export function topWeight(sets: WorkSet[]): number {
  return workSets(sets).reduce((m, s) => Math.max(m, s.weight), 0);
}

export function bestReps(sets: WorkSet[]): number {
  return workSets(sets).reduce((m, s) => Math.max(m, s.reps), 0);
}

/** Розрахунковий максимум на 1 повтор (формула Еплі) */
export function e1rm(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

export function best1RM(sets: WorkSet[]): number {
  return workSets(sets).reduce((m, s) => Math.max(m, e1rm(s.weight, s.reps)), 0);
}

/** Млинці з одного боку грифа: 62,5 → [20, 10, 1.25] при грифі 20 кг */
export const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
export function platesPerSide(weight: number, bar = 20, have?: number[]): number[] | null {
  let left = (weight - bar) / 2;
  if (left <= 0) return null;
  const out: number[] = [];
  const set = have && have.length ? ALL_PLATES.filter((x) => have.includes(x)) : ALL_PLATES;
  for (const p of set) {
    while (left + 1e-9 >= p) {
      out.push(p);
      left -= p;
    }
  }
  // цими млинцями таку вагу рівно не набрати
  if (left > 1e-6) return null;
  return out.length ? out : null;
}

/** Що спробувати цього разу, щоб рухатися вперед (подвійна прогресія) */
export function suggestNext(prev: WorkSet[], timed = false, dumbbell = false, range?: [number, number] | null): { weight: number; reps: number; reason: string } | null {
  const ws = workSets(prev);
  if (!ws.length) return null;
  const top = topWeight(ws);
  // гантелі: якщо в залі крок 2 кг (16, 18…), а не 2,5 — додаємо 2
  const step = dumbbell && top % 2 === 0 && top % 5 !== 0 ? 2 : getStepKg();
  const atTop = ws.filter((s) => s.weight === top);
  const minReps = Math.min(...atTop.map((s) => s.reps));
  if (timed) return { weight: top, reps: minReps + 5, reason: tr("Спробуй втриматися на 5 секунд довше") };
  if (top === 0) return { weight: 0, reps: minReps + 1, reason: tr("Спробуй зробити на 1 повтор більше") };
  const feels = atTop.map((s) => s.feel).filter((f): f is 1 | 2 | 3 => !!f);
  if (feels.length >= Math.ceil(atTop.length / 2) && feels.every((f) => f === 1)) {
    return { weight: top + step, reps: minReps, reason: tr("Минулого разу все було легко. Додай {0} кг", num(step)) };
  }
  if (feels.length && feels.filter((f) => f === 3).length * 2 >= atTop.length) {
    return { weight: top, reps: minReps, reason: tr("Минулого разу було на межі. Закріпи ту саму вагу й повтори") };
  }
  if (range && minReps >= range[1]) {
    return { weight: top + step, reps: range[0], reason: tr("Усі підходи на верхній межі плану ({0} повт.). Час додати {1} кг", range[1], num(step)) };
  }
  if (!range && minReps >= 10 && atTop.length >= 2) {
    return { weight: top + step, reps: 8, reason: tr("Усі підходи на 10+ повторів. Час додати {0} кг", num(step)) };
  }
  return { weight: top, reps: minReps + 1, reason: tr("Та сама вага, але хоч на 1 повтор більше в слабшому підході") };
}

export type PRKind = 'weight' | '1rm';

/** Які підходи сьогодні побили колишній рекорд вправи (мітка на першому такому підході) */
export function markPRs(sets: WorkSet[], past: { sets: WorkSet[] }[]): (PRKind | null)[] {
  if (!past.length) return sets.map(() => null);
  let w = Math.max(...past.map((p) => topWeight(p.sets)));
  let r = Math.max(...past.map((p) => best1RM(p.sets)));
  return sets.map((s) => {
    if (s.warm || s.weight <= 0) return null;
    const e = e1rm(s.weight, s.reps);
    let kind: PRKind | null = null;
    if (s.weight > w) kind = 'weight';
    else if (e > r + 0.4) kind = '1rm';
    w = Math.max(w, s.weight);
    r = Math.max(r, e);
    return kind;
  });
}

export type PREvent = { exerciseId: string; date: string; kind: PRKind; value: number };

/** Рекорди для підрахунків у «Прогресі»: не більше одного на вправу за тиждень, інакше кожне +0,5 кг дає «54 рекорди» */
export function solidPRs(sessions: { exerciseId: string; date: string; sets: WorkSet[] }[]): PREvent[] {
  const seen = new Set<string>();
  return computePRs(sessions).filter((p) => {
    const k = `${p.exerciseId}|${toDateKey(weekStart(new Date(`${p.date}T12:00:00`)))}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Усі рекорди за історію (від найновішого) */
export function computePRs(sessions: { exerciseId: string; date: string; sets: WorkSet[] }[]): PREvent[] {
  const by = new Map<string, typeof sessions>();
  for (const s of sessions) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
  const out: PREvent[] = [];
  for (const [exerciseId, list] of by) {
    const sorted = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let bw = 0;
    let br = 0;
    let seen = false;
    for (const s of sorted) {
      const w = topWeight(s.sets);
      const r = best1RM(s.sets);
      if (seen && w > 0) {
        if (w > bw) out.push({ exerciseId, date: s.date, kind: 'weight', value: w });
        else if (r > br + 0.4) out.push({ exerciseId, date: s.date, kind: '1rm', value: r });
      }
      bw = Math.max(bw, w);
      br = Math.max(br, r);
      seen = true;
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** 3120000 → "52 хв", 4500000 → "1 год 15 хв" */
export function fmtDuration(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? tr("{0} год {1} хв", Math.floor(m / 60), String(m % 60).padStart(2, '0')) : tr("{0} хв", m);
}

/** 83 → "1:23" */
export function fmtClock(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function parseNum(text: string): number | null {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const weekdaysLong = [tr("неділя"), tr("понеділок"), tr("вівторок"), tr("середа"), tr("четвер"), tr("п'ятниця"), tr("субота")];

/** «вівторок, 3 листопада» */
export function formatDayLong(key: string): string {
  const d = fromDateKey(key);
  return `${weekdaysLong[d.getDay()]}, ${d.getDate()}${dayDot()} ${monthsGen[d.getMonth()]}`;
}

/** «Сьогодні», «Вчора», «Завтра» або «Вівторок» */
export function dayTitle(key: string, today: string = toDateKey()): string {
  const diff = Math.round((fromDateKey(today).getTime() - fromDateKey(key).getTime()) / 86400000);
  if (diff === 0) return tr("Сьогодні");
  if (diff === 1) return tr("Вчора");
  if (diff === -1) return tr("Завтра");
  const w = weekdaysLong[fromDateKey(key).getDay()];
  return w[0].toUpperCase() + w.slice(1);
}

export function shiftDate(key: string, days: number): string {
  return toDateKey(addDays(fromDateKey(key), days));
}

/** Скільки разів: «1 вправа», «3 вправи», «5 вправ» */
export function countOf(n: number, one: string, few: string, many: string): string {
  return `${n} ${plural(n, one, few, many)}`;
}

/** Що було на робочій (найбільшій) вазі: найкращий підхід, сума повторів, кількість підходів */
export function topStats(sets: WorkSet[]) {
  const ws = workSets(sets);
  const top = topWeight(ws);
  const at = ws.filter((x) => x.weight === top);
  return { top, best: Math.max(0, ...at.map((x) => x.reps)), reps: at.reduce((n, x) => n + x.reps, 0), n: at.length, vol: volume(sets) };
}

/** >0 — сьогодні сильніше, <0 — слабше: робоча вага → найкращий підхід на ній → повтори на ній → об’єм */
export function cmpProgress(a: WorkSet[], b: WorkSet[]): number {
  const x = topStats(a);
  const y = topStats(b);
  return x.top - y.top || x.best - y.best || x.reps - y.reps || x.vol - y.vol;
}

/** З чим порівняти піднятий за тренування тоннаж, щоб число стало відчутним: «Це як підняти слона» */
export function liftLike(kg: number): string | null {
  const table: [number, string][] = [
    [30000, "Це як підняти танк"],
    [15000, "Це як підняти вантажівку"],
    [8000, "Це як підняти міський автобус"],
    [4000, "Це як підняти слона"],
    [2000, "Це як підняти позашляховик"],
    [1000, "Це як підняти легковик"],
    [600, "Це як підняти коня"],
    [300, "Це як підняти піаніно"],
  ];
  const hit = table.find(([n]) => kg >= n);
  return hit ? tr(hit[1]) : null;
}
