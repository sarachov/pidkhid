// Тренувальні дні Романа: три різні дні на тиждень.
// Кожен день поділено на блоки; у блоці перелічено вправи, з яких зазвичай обирає.
// Порядок у блоці: спершу найтиповіші.

export type Block = { title: string; ids: string[] };
import { tr } from '../i18n';
/** Ціль вправи в дні програми: підходи й діапазон повторів («8–12») */
export type Target = { sets: number; reps: string };

/** Межі діапазону повторів: «8–12» → [8, 12], «10» → [10, 10] */
export function repRange(reps: string): [number, number] | null {
  const m = reps.match(/(\d+)\D*(\d+)?/);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  return lo > 0 && hi >= lo ? [lo, hi] : null;
}

export type DayTemplate = {
  id: string;
  /** Коротко, для мітки: «День 1» */
  short: string;
  /** Що в цей день основне */
  name: string;
  color: string;
  blocks: Block[];
  /** Цілі за id вправи (якщо задані) */
  targets?: Record<string, Target>;
};

export const TRICEPS: Block = {
  title: tr("Трицепс"),
  ids: ['rope-pushdown', 'pushdown', 'overhead-ext', 'skull', 'db-overhead', 'triceps-machine', 'dips-machine', 'close-grip', 'kickback', 'bench-dips'],
};
export const BICEPS: Block = {
  title: tr("Біцепс"),
  ids: ['bb-curl', 'ez-curl', 'db-curl', 'hammer', 'preacher', 'incline-curl', 'machine-curl', 'cable-curl', 'concentration'],
};
export const MID_DELT: Block = {
  title: tr("Середня дельта"),
  ids: ['lateral', 'cable-lateral', 'machine-lateral', 'upright-row'],
};

const NUMBERED = /^(День|Day|Tag|Jour|Día|Dia|Dzień)\s*\d+$/i;
/** Повна назва дня: те, як його назвала людина («Груди + спина»), а не «День 1» */
export const dayFull = (t: { name: string; short: string }) => (t.name && !NUMBERED.test(t.name.trim()) ? t.name : t.short || t.name);
/** Коротка назва дня для тісних місць: перша частина назви («Верх грудей + ширина спини» → «Верх грудей») */
export function dayTag(t: { name: string; short: string }): string {
  if (t.short && !NUMBERED.test(t.short.trim())) return t.short;
  const full = dayFull(t);
  let s = full.split(/\s\+\s|[:,(/]/)[0].trim() || full;
  const ch = Array.from(s);
  if (ch.length > 18) { const cut = ch.slice(0, 18).join(''); const sp = cut.lastIndexOf(' '); s = sp >= 8 ? cut.slice(0, sp).trim() : cut.trim() + '…'; }
  return s;
}
/** Зовсім коротко, для клітинки календаря на телефоні: перше слово, до 6 літер */
export const dayMini = (t: { name: string; short: string }) => {
  const parts = dayTag(t).split(/\s+/);
  const ch = Array.from(parts[0]);
  // «Усе тіло А» і «Усе тіло Б» мають різнитись: дописуємо останню літеру-мітку
  const tail = parts.length > 1 && Array.from(parts[parts.length - 1]).length === 1 ? ' ' + parts[parts.length - 1] : '';
  const max = tail ? 4 : 6;
  return (ch.length > max ? ch.slice(0, max - 1).join('') + '.' : parts[0]) + tail;
};

/** Додаткове, що відмічається просто галочкою, без вправ і підходів */
export const extras = [
  { id: 'abs', label: tr("Прес") },
  { id: 'obliques', label: tr("Косі м’язи") },
  { id: 'lowback', label: tr("Поперек") },
  { id: 'neck', label: tr("Шия") },
  { id: 'traps', label: tr("Трапеції") },
  { id: 'reardelt', label: tr("Задня дельта") },
  { id: 'rotators', label: tr("Ротатори") },
  { id: 'forearms', label: tr("Передпліччя") },
  { id: 'grip', label: tr("Хват") },
  { id: 'calves', label: tr("Литки") },
  { id: 'hips', label: tr("Привідні") },
  { id: 'abductors', label: tr("Відвідні") },
];
/** Позначка буває «м'яз» або «м'яз:вправа»; назва — за м'язом */
export const extraLabel = (id: string) => { const m = id.split(':')[0]; return extras.find((e) => e.id === m)?.label ?? m; };
/** Назви м'язів без повторів, для рядка «Додатково: …» */
export const extraNames = (list: string[]) => [...new Set(list.map(extraLabel))].join(', ').toLowerCase();

/** Стандартна програма Романа */
export const defaultTemplates: DayTemplate[] = [
  {
    id: 'd1',
    short: tr("День 1"),
    name: tr("Верх грудей + ширина спини"),
    color: '#D8B25A',
    blocks: [
      { title: tr("Верх грудей"), ids: ['incline', 'incline-db', 'smith-incline', 'incline-machine', 'incline-flyes', 'crossover-low', 'pec-deck'] },
      { title: tr("Ширина спини"), ids: ['lat-pulldown', 'pullup', 'lat-narrow', 'lat-reverse', 'lat-single', 'hammer-pulldown', 'machine-pullover', 'assisted-pullup', 'chinup', 'straight-pulldown', 'db-row'] },
      TRICEPS,
      BICEPS,
      MID_DELT,
    ],
  },
  {
    id: 'd2',
    short: tr("День 2"),
    name: tr("Ноги + плечі"),
    color: '#EFE4CC',
    blocks: [
      {
        title: tr("Ноги"),
        ids: ['squat', 'leg-press', 'hack-squat', 'smith-squat', 'rdl', 'leg-ext', 'leg-curl', 'leg-curl-seated', 'leg-curl-lying', 'bulgarian', 'lunges', 'smith-lunges', 'front-squat', 'goblet-squat', 'leg-press-narrow', 'step-up', 'sumo-deadlift', 'adductor', 'abductor', 'hip-thrust', 'glute-machine', 'cable-kickback'],
      },
      { title: tr("Ікри"), ids: ['calf-raise', 'calf-seated', 'calf-leg-press'] },
      { title: tr("Передня дельта"), ids: ['ohp', 'db-press', 'shoulder-press', 'smith-ohp', 'arnold', 'front-raise'] },
      MID_DELT,
      { title: tr("Задня дельта"), ids: ['reverse-pec', 'rear-delt', 'face-pull', 'cable-rear'] },
    ],
  },
  {
    id: 'd3',
    short: tr("День 3"),
    name: tr("Низ грудей + глибина спини"),
    color: '#D9764A',
    blocks: [
      { title: tr("Низ грудей"), ids: ['bench', 'decline', 'dips', 'chest-press', 'hammer-chest', 'smith-bench', 'db-bench', 'crossover', 'pec-deck', 'flyes', 'db-pullover', 'pushups'] },
      { title: tr("Глибина спини і трапеція"), ids: ['bb-row', 't-bar-row', 'cable-row', 'hammer-row', 'machine-row', 'chest-row', 'cable-row-wide', 'db-row', 'deadlift', 'bb-shrug', 'db-shrug'] },
      TRICEPS,
      BICEPS,
      MID_DELT,
    ],
  },
];

/**
 * Поточна програма: стандартна або та, що склав тренер.
 * Масив змінюється на місці, тож усі екрани, що його читають, бачать актуальну.
 */
export const dayTemplates: DayTemplate[] = [...defaultTemplates];

export function applyProgram(p?: DayTemplate[] | null) {
  const next = (p && p.length ? p : defaultTemplates).map((t) =>
    legacy[t.color.toUpperCase()] ? { ...t, color: legacy[t.color.toUpperCase()] } : t,
  );
  if (next.length === dayTemplates.length && next.every((t, i) => JSON.stringify(t) === JSON.stringify(dayTemplates[i]))) return;
  dayTemplates.splice(0, dayTemplates.length, ...next);
}

/** Чи це день готової програми або стандартної: у них у план іде лише перша вправа блоку, решта — заміни */
export const isCatalogDay = (id: string) => catalogDays.some((d) => d.id === id) || defaultTemplates.some((d) => d.id === id);

/** Чи схоже це на список днів (без обмеження на кількість: колишніх днів може бути багато) */
export function isDays(x: unknown): x is DayTemplate[] {
  return Array.isArray(x) && x.every(
    (t) =>
      t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.short === 'string' && typeof t.color === 'string' &&
      Array.isArray(t.blocks) && t.blocks.every((b: any) => b && typeof b.title === 'string' && Array.isArray(b.ids)),
  );
}

/** Чи схоже це на програму (захист від битих даних із сервера) */
export function isProgram(x: unknown): x is DayTemplate[] {
  return (
    Array.isArray(x) &&
    x.length > 0 &&
    x.length <= 7 &&
    x.every(
      (t) =>
        t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.short === 'string' && typeof t.color === 'string' &&
        Array.isArray(t.blocks) && t.blocks.every((b: any) => b && typeof b.title === 'string' && Array.isArray(b.ids)),
    )
  );
}

/** Кольори для днів у редакторі програми */
export const programColors = ['#D8B25A', '#EFE4CC', '#D9764A', '#9DB06A', '#B07BC0', '#8E8E93', '#B9824A'];

/** Старі кольори з минулих версій → нові */
const legacy: Record<string, string> = {
  '#FF9F0A': '#D8B25A', '#FF375F': '#EFE4CC', '#0A84FF': '#D9764A', '#30D158': '#9DB06A', '#BF5AF2': '#B07BC0', '#64D2FF': '#8E8E93', '#FFD60A': '#B9824A',
  '#EDB519': '#D8B25A', '#D7332B': '#EFE4CC', '#2160C4': '#D9764A', '#33D17A': '#9DB06A', '#B08CFF': '#B07BC0', '#FF8A3D': '#D8B25A', '#2EC4D6': '#8E8E93', '#2F8F50': '#9DB06A',
  '#D4A84B': '#D8B25A', '#C9784A': '#EFE4CC', '#7FAF8E': '#D9764A', '#EDE6D6': '#9DB06A', '#5E9C9A': '#8E8E93', '#B9A27A': '#B07BC0', '#8C9A8E': '#8E8E93',
  '#FFFFFF': '#EFE4CC', '#3DD9FF': '#D9764A', '#FF4D3D': '#9DB06A', '#B4A2FF': '#B07BC0', '#FFB020': '#B9824A',
};

/** Для днів, що не схожі на жоден із трьох */
export const freeDay: DayTemplate = {
  id: 'free',
  short: tr("Інше"),
  name: tr("Вільне тренування"),
  color: '#8E8E93',
  blocks: [],
};

/** Дні всіх готових програм: щоб старі тренування з іншої програми показувались правильно */
let catalogDays: DayTemplate[] = [];
export function registerCatalogDays(days: DayTemplate[]) {
  catalogDays = days;
}

/** Дні колишніх власних програм: щоб старі тренування й далі показували свою назву і колір */
let pastDays: DayTemplate[] = [];
export function registerPastDays(days: DayTemplate[] | undefined) {
  pastDays = days ?? [];
}

const palCache = new Map<DayTemplate, DayTemplate>();
/** Старі кольори з будь-якого джерела показуємо в новій палітрі */
const pal = (t: DayTemplate): DayTemplate => {
  const c = legacy[t.color.toUpperCase()];
  if (!c) return t;
  let x = palCache.get(t);
  if (!x) { x = { ...t, color: c }; palCache.set(t, x); }
  return x;
};
export const templateById = (id: string): DayTemplate =>
  pal(
    dayTemplates.find((t) => t.id === id) ??
    pastDays.find((t) => t.id === id) ??
    catalogDays.find((t) => t.id === id) ??
    defaultTemplates.find((t) => t.id === id) ??
    freeDay,
  );

/** Вгадує тип дня за вправами: який шаблон містить найбільше з них (без спільних блоків) */
export function guessTemplate(exerciseIds: string[]): string {
  let best = 'free';
  let bestScore = 0;
  for (const t of dayTemplates) {
    const own = new Set(t.blocks.slice(0, 2).flatMap((b) => b.ids));
    const score = exerciseIds.filter((id) => own.has(id)).length;
    if (score > bestScore) {
      best = t.id;
      bestScore = score;
    }
  }
  return best;
}


/** Що тренується в день: назви перших блоків одним рядком */
export function focusOf(t: DayTemplate): string {
  const titles = t.blocks.map((b) => b.title.trim()).filter(Boolean).slice(0, 3);
  if (!titles.length) return tr("Вправи на свій вибір");
  const txt = titles.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ');
  return t.blocks.length > 3 ? tr("{0} і ще {1}", txt, t.blocks.length - 3) : txt;
}
