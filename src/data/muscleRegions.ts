// На які частини групи м'язів припадає вправа: верх/середина/низ грудей, пучки дельт тощо.
// Основні м'язи вправи рахуються за 1 підхід, допоміжні — за 0,5.
import type { Exercise } from './exercises';
import { musclesOf } from '../components/ExerciseArt';

export type Region =
  | 'chestUpper' | 'chestMid' | 'chestLower'
  | 'lats' | 'midBack' | 'traps' | 'lowerBack'
  | 'deltFront' | 'deltSide' | 'deltRear'
  | 'biceps' | 'triceps' | 'forearms'
  | 'quads' | 'hamstrings' | 'glutes' | 'hips' | 'calves'
  | 'abs' | 'obliques' | 'neck';

export type Zone = { id: string; name: string; regions: { id: Region; name: string }[] };

export const ZONES: Zone[] = [
  { id: 'chest', name: 'Груди', regions: [
    { id: 'chestUpper', name: 'Верх (ключична частина)' },
    { id: 'chestMid', name: 'Середина' },
    { id: 'chestLower', name: 'Низ' },
  ] },
  { id: 'back', name: 'Спина', regions: [
    { id: 'lats', name: 'Широчайші (ширина)' },
    { id: 'midBack', name: 'Середина спини (товщина)' },
    { id: 'traps', name: 'Трапеції' },
    { id: 'lowerBack', name: 'Поперек' },
  ] },
  { id: 'shoulders', name: 'Плечі', regions: [
    { id: 'deltFront', name: 'Передня дельта' },
    { id: 'deltSide', name: 'Середня дельта' },
    { id: 'deltRear', name: 'Задня дельта' },
  ] },
  { id: 'arms', name: 'Руки', regions: [
    { id: 'biceps', name: 'Біцепс' },
    { id: 'triceps', name: 'Трицепс' },
    { id: 'forearms', name: 'Передпліччя' },
  ] },
  { id: 'legs', name: 'Ноги', regions: [
    { id: 'quads', name: 'Квадрицепс' },
    { id: 'hamstrings', name: 'Задня поверхня стегна' },
    { id: 'glutes', name: 'Сідниці' },
    { id: 'hips', name: 'Привідні й відвідні' },
    { id: 'calves', name: 'Литки' },
  ] },
  { id: 'core', name: 'Прес', regions: [
    { id: 'abs', name: 'Прямий м’яз' },
    { id: 'obliques', name: 'Косі м’язи' },
  ] },
];

const chestPart = (id: string): Region => {
  if (/incline-pushup/.test(id)) return 'chestLower';
  if (/decline-pushup|crossover-low|low-fly|guillotine|svend|landmine-press/.test(id)) return 'chestUpper';
  if (/decline|dip|cable-decline|crossover$/.test(id)) return 'chestLower';
  if (/incline/.test(id)) return 'chestUpper';
  return 'chestMid';
};

const REAR = /rear|reverse-pec|face-pull|y-raise|external-rotation|internal-rotation|scapula/;
const SIDE = /lateral|upright|cuban|iron-cross/;
const FRONT_RAISE = /front-raise/;
const PRESS = /press|ohp|arnold|hspu|pike|bradford|snatch|thruster|clean/;
const OBL = /twist|oblique|side|woodchop|pallof|windmill|russian|bicycle|elbow-knee|heel-touch|landmine-180|cable-lift|turkish/;

/** Скільки «підходу» отримує кожна частина м'язів за один робочий підхід вправи */
export function regionsOf(ex: Exercise): Partial<Record<Region, number>> {
  const out: Partial<Record<Region, number>> = {};
  const add = (r: Region, w: number) => { out[r] = Math.max(out[r] ?? 0, w); };
  const mu = musclesOf(ex);
  const id = ex.id;
  const each = (list: string[], w: number) => {
    for (const m of list) {
      switch (m) {
        case 'chest': add(chestPart(id), w); break;
        case 'delts':
          if (REAR.test(id)) add('deltRear', w);
          else if (/lateral-front/.test(id)) { add('deltSide', w); add('deltFront', w * 0.5); }
          else if (SIDE.test(id)) add('deltSide', w);
          else if (FRONT_RAISE.test(id)) add('deltFront', w);
          else if (PRESS.test(id) && ex.group === 'shoulders') { add('deltFront', w); add('deltSide', w * 0.5); }
          else if (/row|pull|shrug/.test(id)) add('deltRear', w);
          else add('deltFront', w);
          break;
        case 'lats': add('lats', w); break;
        case 'midBack': add('midBack', w); break;
        case 'traps': add('traps', w); break;
        case 'lowerBack': add('lowerBack', w); break;
        case 'biceps': add('biceps', w); break;
        case 'triceps': add('triceps', w); break;
        case 'forearms': add('forearms', w); break;
        case 'quads': add('quads', w); break;
        case 'hamstrings': add('hamstrings', w); break;
        case 'glutes': add('glutes', w); break;
        case 'adductors': case 'abductors': add('hips', w); break;
        case 'calves': add('calves', w); break;
        case 'neck': add('neck', w); break;
        case 'abs': add(OBL.test(id) ? 'obliques' : 'abs', w); break;
        default: break;
      }
    }
  };
  each(mu.s, 0.5);
  each(mu.p, 1);
  return out;
}
