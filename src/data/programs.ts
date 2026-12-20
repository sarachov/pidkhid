// Готові програми тренувань. Людина обирає одну; дні програми потім можна змінити під себе.
import { BICEPS, Block, DayTemplate, defaultTemplates, MID_DELT, registerCatalogDays, Target, TRICEPS } from './templates';
import { tr } from '../i18n';

export type Program = {
  id: string;
  /** Загальна назва програми */
  name: string;
  /** Одним рядком: скільки днів і в чому суть */
  tagline: string;
  /** Кому і як підходить */
  about: string;
  /** Кому: новачкові чи людині з досвідом */
  level: 'new' | 'exp';
  /** Чим тренуємось */
  kit: string;
  days: DayTemplate[];
};

const C = ['#D8B25A', '#EFE4CC', '#D9764A', '#9DB06A', '#B07BC0'];

/** Важкі базові: менше повторів */
const HEAVY = new Set(['squat', 'bench', 'incline', 'bb-row', 'ohp', 'rdl', 'deadlift', 'hip-thrust']);
/** Базові в тренажерах і з гантелями: середній діапазон */
const MID = new Set(['leg-press', 'hack-squat', 'smith-squat', 'chest-press', 'incline-machine', 'incline-db', 'db-bench', 'lat-pulldown', 'cable-row', 'machine-row', 'db-press', 'shoulder-press', 'goblet-squat', 'db-row', 'db-rdl', 'pushups']);
/** Багатоповторні: ікри й прес */
const LIGHT = new Set(['calf-raise', 'calf-seated', 'calf-leg-press', 'db-calf-raise', 'crunch', 'cable-crunch', 'machine-crunch', 'hanging-raise', 'lying-raise']);
const repsOf = (id: string) => (HEAVY.has(id) ? '6–10' : MID.has(id) ? '8–12' : LIGHT.has(id) ? '12–20' : '10–15');
/** Ціль для першої вправи кожного блоку: без неї новачок не знає, скільки робити */
const targetsOf = (blocks: Block[]): Record<string, Target> =>
  Object.fromEntries(blocks.filter((b) => b.ids.length).map((b) => [b.ids[0], { sets: 3, reps: repsOf(b.ids[0]) } as Target]));
const day = (id: string, n: number, name: string, blocks: Block[]): DayTemplate => ({
  id, short: tr("День {0}", n), name, color: C[(n - 1) % C.length], blocks, targets: targetsOf(blocks),
});
/** Той самий блок, але з іншою першою вправою (саме вона стає в план) */
const first = (b: Block, id: string): Block => ({ title: b.title, ids: [id, ...b.ids.filter((x) => x !== id)] });

const LEGS_Q: Block = { title: tr("Квадрицепс"), ids: ['squat', 'leg-press', 'hack-squat', 'smith-squat', 'front-squat', 'goblet-squat'] };
/** Те саме без вільної штанги: для програми в тренажерах */
const LEGS_QM: Block = { title: tr("Квадрицепс"), ids: ['leg-press', 'hack-squat', 'smith-squat', 'goblet-squat'] };
const LEGS_H: Block = { title: tr("Задня поверхня стегна"), ids: ['rdl', 'db-rdl', 'leg-curl', 'leg-curl-seated', 'leg-curl-lying', 'hyperext'] };
const LEG_EXT: Block = { title: tr("Розгинання ніг"), ids: ['leg-ext'] };
const LEG_CURL: Block = { title: tr("Згинання ніг"), ids: ['leg-curl', 'leg-curl-seated', 'leg-curl-lying'] };
const GLUTES: Block = { title: tr("Сідниці"), ids: ['hip-thrust', 'glute-machine', 'bulgarian', 'cable-kickback', 'abductor'] };
const CALVES: Block = { title: tr("Литки"), ids: ['calf-raise', 'calf-seated', 'calf-leg-press'] };
const CHEST: Block = { title: tr("Груди"), ids: ['bench', 'db-bench', 'chest-press', 'smith-bench', 'hammer-chest', 'dips'] };
const CHEST_UP: Block = { title: tr("Верх грудей"), ids: ['incline', 'incline-db', 'smith-incline', 'incline-machine'] };
const CHEST_ISO: Block = { title: tr("Розведення"), ids: ['pec-deck', 'flyes', 'crossover', 'incline-flyes'] };
// першим іде верхній блок, а не підтягування: новачок підтягнутись ще не може
const BACK_W: Block = { title: tr("Ширина спини"), ids: ['lat-pulldown', 'pullup', 'lat-narrow', 'lat-reverse', 'hammer-pulldown', 'assisted-pullup', 'chinup'] };
const BACK_T: Block = { title: tr("Товщина спини"), ids: ['bb-row', 't-bar-row', 'cable-row', 'hammer-row', 'machine-row', 'chest-row', 'db-row'] };
const TRAPS: Block = { title: tr("Трапеції"), ids: ['bb-shrug', 'db-shrug'] };
const SH_PRESS: Block = { title: tr("Жим на плечі"), ids: ['ohp', 'db-press', 'shoulder-press', 'smith-ohp', 'arnold'] };
const REAR: Block = { title: tr("Задня дельта"), ids: ['face-pull', 'reverse-pec', 'rear-delt', 'cable-rear'] };
const ABS: Block = { title: tr("Прес"), ids: ['crunch', 'cable-crunch', 'hanging-raise', 'plank', 'ab-wheel', 'machine-crunch'] };

const HAMMERS: Block = { title: tr("Молотки"), ids: ['hammer', 'rope-hammer-curl'] };

export const programs: Program[] = [
  {
    id: 'start',
    name: tr("Старт у тренажерах"),
    tagline: tr("2–3 рази на тиждень: два тренування по черзі, усе тіло"),
    about: tr("Якщо в залі вперше. Майже все в тренажерах: рух задає сам тренажер, тож техніку опанувати легко. Два тренування чергуються: А, Б, А, Б."),
    level: 'new',
    kit: tr("тренажери"),
    days: [
      day('st-a', 1, tr("Усе тіло А"), [LEGS_QM, first(CHEST, 'chest-press'), BACK_W, first(SH_PRESS, 'shoulder-press'), LEG_CURL, ABS]),
      day('st-b', 2, tr("Усе тіло Б"), [first(LEGS_QM, 'smith-squat'), first(BACK_T, 'cable-row'), first(CHEST_UP, 'incline-machine'), first(MID_DELT, 'machine-lateral'), { title: tr("Задня поверхня і поперек"), ids: ['hyperext', 'leg-curl', 'db-rdl'] }, first(ABS, 'machine-crunch')]),
    ],
  },
  {
    id: 'fullbody',
    name: tr("Усе тіло (фулбоді)"),
    tagline: tr("2–3 рази на тиждень: три тренування по колу, усе тіло щоразу"),
    about: tr("Кожне тренування на все тіло, але з різними головними вправами: штанга, гантелі, тренажери. Добре для старту, коли ходиш 2–3 рази на тиждень."),
    level: 'new',
    kit: tr("штанга, гантелі, тренажери"),
    days: [
      day('fb-a', 1, tr("Усе тіло А"), [LEGS_Q, CHEST, first(BACK_T, 'cable-row'), MID_DELT, CALVES, ABS]),
      day('fb-b', 2, tr("Усе тіло Б"), [LEGS_H, first(CHEST_UP, 'incline-db'), BACK_W, first(SH_PRESS, 'db-press'), TRICEPS, first(ABS, 'cable-crunch')]),
      day('fb-c', 3, tr("Усе тіло В"), [first(LEGS_Q, 'leg-press'), first(CHEST, 'chest-press'), first(BACK_T, 'machine-row'), LEG_CURL, REAR, first(BICEPS, 'db-curl')]),
    ],
  },
  {
    id: 'ul',
    name: tr("Верх / низ"),
    tagline: tr("4–5 разів на тиждень: чотири тренування по колу, верх і ноги по черзі"),
    about: tr("Чергуєш день верху тіла з днем ніг. Кожна група м’язів отримує навантаження двічі на тиждень."),
    level: 'new',
    kit: tr("штанга, гантелі, тренажери"),
    days: [
      day('ul-u1', 1, tr("Верх А"), [CHEST, first(BACK_T, 'cable-row'), first(SH_PRESS, 'db-press'), BACK_W, BICEPS, TRICEPS]),
      day('ul-l1', 2, tr("Низ А"), [LEGS_Q, LEG_CURL, LEG_EXT, CALVES, ABS]),
      day('ul-u2', 3, tr("Верх Б"), [first(CHEST_UP, 'incline-db'), BACK_W, first(BACK_T, 'db-row'), first(CHEST_ISO, 'pec-deck'), MID_DELT, REAR, first(BICEPS, 'hammer'), first(TRICEPS, 'overhead-ext')]),
      day('ul-l2', 4, tr("Низ Б"), [LEGS_H, first(LEGS_Q, 'leg-press'), GLUTES, first(CALVES, 'calf-seated'), first(ABS, 'cable-crunch')]),
    ],
  },
  {
    id: 'home',
    name: tr("Вдома з гантелями"),
    tagline: tr("2–3 рази на тиждень: два тренування по черзі, лише гантелі й підлога"),
    about: tr("Для дому або залу без тренажерів. Потрібна пара гантелей. Два тренування чергуються: А, Б, А, Б."),
    level: 'new',
    kit: tr("гантелі"),
    days: [
      day('hm-a', 1, tr("Дім А"), [
        { title: tr("Присідання"), ids: ['goblet-squat', 'db-squat', 'lunges'] },
        { title: tr("Віджимання"), ids: ['pushups', 'incline-pushup', 'wide-pushup'] },
        { title: tr("Тяга гантелі"), ids: ['db-row', 'chest-row'] },
        { title: tr("Плечі"), ids: ['db-press', 'arnold'] },
        { title: tr("Сідниці"), ids: ['glute-bridge', 'db-sl-deadlift'] },
        { title: tr("Прес"), ids: ['crunch', 'lying-raise', 'bicycle', 'reverse-crunch'] },
      ]),
      day('hm-b', 2, tr("Дім Б"), [
        { title: tr("Задня поверхня стегна"), ids: ['db-rdl', 'db-deadlift', 'db-sl-deadlift'] },
        { title: tr("Випади"), ids: ['lunges', 'bulgarian', 'step-up'] },
        { title: tr("Тяга гантелі"), ids: ['db-row', 'rear-delt'] },
        { title: tr("Махи в сторони"), ids: ['lateral'] },
        { title: tr("Біцепс"), ids: ['db-curl', 'hammer'] },
        { title: tr("Трицепс"), ids: ['db-overhead', 'close-pushup', 'bench-dips'] },
        { title: tr("Литки"), ids: ['db-calf-raise', 'sl-calf'] },
      ]),
    ],
  },
  {
    id: 'ppl',
    name: tr("Жим / тяга / ноги"),
    tagline: tr("6 разів на тиждень: три тренування, два кола за тиждень"),
    about: tr("День, коли штовхаєш вагу від себе (груди, плечі, трицепс), день, коли тягнеш до себе (спина, біцепс), і день ніг. Розрахована на шість тренувань на тиждень: тоді кожен м’яз працює двічі. Якщо ходиш тричі, краще взяти «Усе тіло»."),
    level: 'exp',
    kit: tr("штанга, гантелі, тренажери"),
    days: [
      day('ppl-push', 1, tr("Жим: груди, плечі, трицепс"), [CHEST, first(CHEST_UP, 'incline-db'), first(SH_PRESS, 'db-press'), MID_DELT, TRICEPS, { title: tr("Трицепс з-за голови"), ids: ['overhead-ext', 'skull', 'db-overhead'] }]),
      day('ppl-pull', 2, tr("Тяга: спина, біцепс"), [BACK_W, BACK_T, first(BACK_T, 'cable-row'), REAR, BICEPS, HAMMERS]),
      day('ppl-legs', 3, tr("Ноги"), [LEGS_Q, LEGS_H, LEG_EXT, LEG_CURL, CALVES, ABS]),
    ],
  },
  {
    id: 'bro',
    name: tr("Один м’яз на день (спліт)"),
    tagline: tr("5 разів на тиждень: щодня одна група м’язів"),
    about: tr("Кожен день присвячений одній групі. Багато вправ на одну групу за тренування, але кожен м’яз працює раз на тиждень. Для тих, хто вже має досвід і ходить 5 разів."),
    level: 'exp',
    kit: tr("штанга, гантелі, тренажери"),
    days: [
      day('bro-chest', 1, tr("Груди"), [CHEST, first(CHEST_UP, 'incline-db'), { title: tr("Бруси"), ids: ['assisted-dip', 'dips'] }, CHEST_ISO, { title: tr("Кросовер знизу"), ids: ['crossover-low', 'crossover'] }]),
      day('bro-back', 2, tr("Спина"), [BACK_W, BACK_T, { title: tr("Тяга до пояса"), ids: ['cable-row', 'machine-row', 'chest-row'] }, { title: tr("Пуловер"), ids: ['straight-pulldown', 'machine-pullover', 'db-pullover'] }, TRAPS]),
      day('bro-legs', 3, tr("Ноги"), [LEGS_Q, LEGS_H, first(LEGS_Q, 'leg-press'), LEG_CURL, LEG_EXT, CALVES]),
      day('bro-sh', 4, tr("Плечі"), [SH_PRESS, MID_DELT, first(REAR, 'reverse-pec'), { title: tr("Махи на блоці"), ids: ['cable-lateral', 'machine-lateral'] }, { title: tr("Тяга до обличчя"), ids: ['face-pull', 'cable-rear'] }, first(ABS, 'hanging-raise')]),
      day('bro-arms', 5, tr("Руки і прес"), [BICEPS, TRICEPS, HAMMERS, { title: tr("Французький жим"), ids: ['skull', 'overhead-ext', 'db-overhead'] }, first(ABS, 'cable-crunch'), first(CALVES, 'calf-seated')]),
    ],
  },
  {
    id: 'antag',
    name: tr("Антагоністи"),
    tagline: tr("3 рази на тиждень: груди зі спиною двічі, ноги з плечима раз"),
    about: tr("Груди тренуються в парі зі спиною: поки одні м’язи працюють, протилежні відпочивають. Два таких дні з різним акцентом і окремий день ніг і плечей. Для тих, хто вже має досвід."),
    level: 'exp',
    kit: tr("штанга, гантелі, тренажери"),
    days: defaultTemplates,
  },
];

/** Яку готову програму радимо новачкові під кількість тренувань на тиждень */
export const programForDays = (n: number) => (n <= 2 ? 'start' : n === 3 ? 'fullbody' : n <= 5 ? 'ul' : 'ppl');

registerCatalogDays(programs.filter((p) => p.id !== 'antag').flatMap((p) => p.days));

/** Ціль, яку ставимо вправі за замовчуванням: і в готових програмах, і коли людина додає вправу сама */
export const defaultTarget = (id: string): Target => ({ sets: 3, reps: repsOf(id) });

/** Типові вправи під назву дня («Груди + трицепс», «Ноги», «Верх тіла»): щоб новачок не починав з порожнього списку */
const STARTER: [RegExp, Block[]][] = [
  [/усе тіло|все тіло|full/i, [first(LEGS_Q, 'leg-press'), first(CHEST, 'chest-press'), BACK_W, first(SH_PRESS, 'shoulder-press'), LEG_CURL, ABS]],
  [/верх/i, [CHEST, BACK_T, SH_PRESS, BACK_W, BICEPS, TRICEPS]],
  [/груд/i, [CHEST, CHEST_UP, CHEST_ISO]],
  [/спин/i, [BACK_W, BACK_T, first(BACK_T, 'cable-row')]],
  [/ног|низ/i, [LEGS_Q, LEGS_H, LEG_EXT, LEG_CURL, CALVES]],
  [/сідниц/i, [GLUTES]],
  [/плеч|дельт/i, [SH_PRESS, MID_DELT, REAR]],
  [/біцепс/i, [BICEPS, { title: tr("Молотки"), ids: ['hammer', 'incline-curl', 'cable-curl'] }]],
  [/трицепс/i, [TRICEPS, { title: tr("Французький жим"), ids: ['skull', 'overhead-ext', 'db-overhead'] }]],
  [/рук/i, [BICEPS, TRICEPS, { title: tr("Молотки"), ids: ['hammer', 'incline-curl', 'cable-curl'] }]],
  [/жим|push/i, [CHEST, CHEST_UP, SH_PRESS, MID_DELT, TRICEPS]],
  [/тяг|pull/i, [BACK_W, BACK_T, REAR, BICEPS]],
  [/прес/i, [ABS, { title: tr("Підйом ніг"), ids: ['hanging-raise', 'captain-chair', 'lying-raise'] }]],
  [/литк|ікр/i, [CALVES]],
];
export function starterBlocks(name: string): { blocks: Block[]; targets: Record<string, Target> } {
  // слова беремо в тому порядку, як вони стоять у назві; на день не більше 6 вправ
  const hits = STARTER.map(([re, bl]) => ({ at: name.search(re), bl })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  const per = hits.length > 1 ? Math.max(2, Math.floor(6 / hits.length)) : 6;
  const blocks: Block[] = [];
  for (const h of hits) for (const bl of h.bl.slice(0, per)) if (blocks.length < 6 && !blocks.some((x) => x.ids[0] === bl.ids[0])) blocks.push({ title: bl.title, ids: [bl.ids[0]] });
  return { blocks, targets: targetsOf(blocks) };
}

/** Яка з готових програм зараз обрана (за id днів); null — своя, складена з нуля або тренером */
export function programOf(days: DayTemplate[]): Program | null {
  return programs.find((p) => days.length > 0 && days.every((d) => p.days.some((x) => x.id === d.id))) ?? null;
}
