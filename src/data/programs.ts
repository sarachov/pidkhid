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
  days: DayTemplate[];
};

const C = ['#D8B25A', '#EFE4CC', '#D9764A', '#9DB06A', '#B07BC0'];

/** Важкі базові: менше повторів */
const HEAVY = new Set(['squat', 'bench', 'incline', 'bb-row', 'ohp', 'rdl', 'deadlift', 'hip-thrust', 'smith-squat']);
/** Багатоповторні: ікри й прес */
const LIGHT = new Set(['calf-raise', 'calf-seated', 'calf-leg-press', 'crunch', 'cable-crunch', 'machine-crunch', 'hanging-raise']);
/** Ціль для першої вправи кожного блоку: без неї новачок не знає, скільки робити */
const targetsOf = (blocks: Block[]): Record<string, Target> =>
  Object.fromEntries(blocks.filter((b) => b.ids.length).map((b) => [b.ids[0], { sets: 3, reps: HEAVY.has(b.ids[0]) ? '6–10' : LIGHT.has(b.ids[0]) ? '12–20' : '10–15' }]));
const day = (id: string, n: number, name: string, blocks: Block[]): DayTemplate => ({
  id, short: tr("День {0}", n), name, color: C[(n - 1) % C.length], blocks, targets: targetsOf(blocks),
});
/** Той самий блок, але з іншою першою вправою (саме вона стає в план) */
const first = (b: Block, id: string): Block => ({ title: b.title, ids: [id, ...b.ids.filter((x) => x !== id)] });

const LEGS_Q: Block = { title: tr("Квадрицепс"), ids: ['squat', 'leg-press', 'hack-squat', 'smith-squat', 'front-squat', 'goblet-squat', 'leg-ext', 'bulgarian', 'lunges'] };
const LEGS_H: Block = { title: tr("Задня поверхня стегна"), ids: ['rdl', 'leg-curl', 'leg-curl-seated', 'leg-curl-lying', 'good-morning', 'hyperext'] };
const LEG_EXT: Block = { title: tr("Розгинання ніг"), ids: ['leg-ext', 'bulgarian', 'lunges'] };
const LEG_CURL: Block = { title: tr("Згинання ніг"), ids: ['leg-curl', 'leg-curl-seated', 'leg-curl-lying'] };
const GLUTES: Block = { title: tr("Сідниці"), ids: ['hip-thrust', 'glute-machine', 'bulgarian', 'cable-kickback', 'abductor'] };
const CALVES: Block = { title: tr("Ікри"), ids: ['calf-raise', 'calf-seated', 'calf-leg-press'] };
const CHEST: Block = { title: tr("Груди"), ids: ['bench', 'db-bench', 'chest-press', 'smith-bench', 'hammer-chest', 'dips'] };
const CHEST_UP: Block = { title: tr("Верх грудей"), ids: ['incline', 'incline-db', 'smith-incline', 'incline-machine', 'incline-flyes', 'crossover-low'] };
const CHEST_ISO: Block = { title: tr("Розведення"), ids: ['pec-deck', 'flyes', 'crossover', 'incline-flyes'] };
// першим іде верхній блок, а не підтягування: новачок підтягнутись ще не може
const BACK_W: Block = { title: tr("Ширина спини"), ids: ['lat-pulldown', 'pullup', 'lat-narrow', 'lat-reverse', 'hammer-pulldown', 'assisted-pullup', 'chinup', 'straight-pulldown'] };
const BACK_T: Block = { title: tr("Товщина спини"), ids: ['bb-row', 't-bar-row', 'cable-row', 'hammer-row', 'machine-row', 'chest-row', 'db-row'] };
const TRAPS: Block = { title: tr("Трапеція"), ids: ['bb-shrug', 'db-shrug'] };
const SH_PRESS: Block = { title: tr("Жим на плечі"), ids: ['ohp', 'db-press', 'shoulder-press', 'smith-ohp', 'arnold'] };
const REAR: Block = { title: tr("Задня дельта"), ids: ['face-pull', 'reverse-pec', 'rear-delt', 'cable-rear'] };
const ABS: Block = { title: tr("Прес"), ids: ['crunch', 'cable-crunch', 'hanging-raise', 'plank', 'ab-wheel', 'machine-crunch'] };

export const programs: Program[] = [
  {
    id: 'start',
    name: tr("Старт у тренажерах"),
    tagline: tr("2–3 дні: два тренування по черзі, усе тіло"),
    about: tr("Для тих, хто щойно прийшов у зал. Майже все в тренажерах: рух задає сам тренажер, тож техніку опанувати легко. Два тренування чергуються: А, Б, А, Б."),
    days: [
      day('st-a', 1, tr("Усе тіло А: жим ногами і груди"), [first(LEGS_Q, 'leg-press'), first(CHEST, 'chest-press'), BACK_W, first(SH_PRESS, 'shoulder-press'), LEG_CURL, ABS]),
      day('st-b', 2, tr("Усе тіло Б: присідання і спина"), [first(LEGS_Q, 'smith-squat'), first(BACK_T, 'cable-row'), first(CHEST_UP, 'incline-machine'), first(MID_DELT, 'machine-lateral'), LEG_EXT, first(ABS, 'machine-crunch')]),
    ],
  },
  {
    id: 'fullbody',
    name: tr("Фулбоді"),
    tagline: tr("3 дні: усе тіло щоразу"),
    about: tr("Кожне тренування на все тіло, але з різними базовими вправами. Добре для старту і коли можеш ходити лише 2–3 рази на тиждень."),
    days: [
      day('fb-a', 1, tr("Усе тіло А: присідання і жим лежачи"), [LEGS_Q, CHEST, first(BACK_T, 'cable-row'), MID_DELT, ABS]),
      day('fb-b', 2, tr("Усе тіло Б: румунська тяга і верхній блок"), [LEGS_H, first(CHEST_UP, 'incline-db'), BACK_W, first(SH_PRESS, 'db-press'), TRICEPS]),
      day('fb-c', 3, tr("Усе тіло В: жим ногами і тренажери"), [first(LEGS_Q, 'leg-press'), first(CHEST, 'chest-press'), BACK_W, LEG_CURL, BICEPS]),
    ],
  },
  {
    id: 'ul',
    name: tr("Верх / низ"),
    tagline: tr("4 дні: верх і низ тіла по черзі"),
    about: tr("Чергуєш день верху тіла з днем ніг. Кожна група м’язів отримує навантаження двічі на тиждень."),
    days: [
      day('ul-u1', 1, tr("Верх А: жими й тяги"), [CHEST, BACK_T, SH_PRESS, BICEPS, TRICEPS]),
      day('ul-l1', 2, tr("Низ А: присідання"), [LEGS_Q, LEG_CURL, LEG_EXT, CALVES, ABS]),
      day('ul-u2', 3, tr("Верх Б: похила лава і верхній блок"), [CHEST_UP, BACK_W, MID_DELT, REAR, BICEPS, TRICEPS]),
      day('ul-l2', 4, tr("Низ Б: румунська тяга і сідниці"), [LEGS_H, first(LEGS_Q, 'leg-press'), GLUTES, first(CALVES, 'calf-seated'), first(ABS, 'cable-crunch')]),
    ],
  },
  {
    id: 'ppl',
    name: tr("Жим / тяга / ноги"),
    tagline: tr("3 дні: жими, тяги, ноги. Можна два кола на тиждень"),
    about: tr("Класичний поділ за рухом. День жимів (груди, плечі, трицепс), день тяг (спина, задня дельта, біцепс) і день ніг. За три дні кожен м’яз працює раз на тиждень; хто ходить шість разів, проходить коло двічі."),
    days: [
      day('ppl-push', 1, tr("Жим: груди, плечі, трицепс"), [CHEST, CHEST_UP, SH_PRESS, MID_DELT, TRICEPS]),
      day('ppl-pull', 2, tr("Тяга: спина, задня дельта, біцепс"), [BACK_W, BACK_T, REAR, BICEPS, TRAPS]),
      day('ppl-legs', 3, tr("Ноги: квадрицепс, задня поверхня, ікри"), [LEGS_Q, LEGS_H, LEG_EXT, LEG_CURL, CALVES, ABS]),
    ],
  },
  {
    id: 'bro',
    name: tr("Класичний спліт"),
    tagline: tr("5 днів: одна група м’язів на день"),
    about: tr("Кожен день присвячений одній групі. Великий об’єм на м’яз за тренування, але кожен м’яз раз на тиждень. Для тих, хто вже має досвід і ходить 5 разів."),
    days: [
      day('bro-chest', 1, tr("Груди"), [CHEST, first(CHEST_UP, 'incline-db'), CHEST_ISO, { title: tr("Кросовер"), ids: ['crossover', 'crossover-low'] }, { title: tr("Бруси"), ids: ['dips', 'dips-machine'] }]),
      day('bro-back', 2, tr("Спина"), [BACK_W, BACK_T, { title: tr("Тяга до пояса"), ids: ['cable-row', 'machine-row', 'chest-row'] }, { title: tr("Пуловер"), ids: ['straight-pulldown', 'machine-pullover', 'db-pullover'] }, TRAPS]),
      day('bro-legs', 3, tr("Ноги"), [LEGS_Q, first(LEGS_Q, 'leg-press'), LEG_CURL, LEG_EXT, CALVES]),
      day('bro-sh', 4, tr("Плечі"), [SH_PRESS, MID_DELT, first(REAR, 'reverse-pec'), { title: tr("Махи на блоці"), ids: ['cable-lateral', 'machine-lateral'] }, { title: tr("Тяга до обличчя"), ids: ['face-pull', 'cable-rear'] }]),
      day('bro-arms', 5, tr("Руки і прес"), [BICEPS, TRICEPS, { title: tr("Молотки"), ids: ['hammer', 'incline-curl', 'cable-curl'] }, { title: tr("Французький жим"), ids: ['skull', 'overhead-ext', 'db-overhead'] }, first(ABS, 'cable-crunch')]),
    ],
  },
  {
    id: 'antag',
    name: tr("Антагоністи"),
    tagline: tr("3 дні: груди зі спиною двічі, ноги з плечима раз"),
    about: tr("Груди тренуються в парі зі спиною: поки одні м’язи працюють, протилежні відпочивають. Два таких дні з різним акцентом і окремий день ніг і плечей. Для тих, хто вже має досвід."),
    days: defaultTemplates,
  },
];

registerCatalogDays(programs.filter((p) => p.id !== 'antag').flatMap((p) => p.days));

/** Яка з готових програм зараз обрана (за id днів); null — своя, складена з нуля або тренером */
export function programOf(days: DayTemplate[]): Program | null {
  return programs.find((p) => days.length > 0 && days.every((d) => p.days.some((x) => x.id === d.id))) ?? null;
}
