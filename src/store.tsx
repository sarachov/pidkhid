import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { demoSessions } from './data/demo';
import { Exercise, presetExercises } from './data/exercises';
import { applyProgram, DayTemplate, guessTemplate, isProgram, registerPastDays, templateById, isCatalogDay, isDays } from './data/templates';
import type { GroupId } from './theme';
import { toDateKey, uid, WorkSet } from './utils';
import { tr } from './i18n';

export type Session = {
  id: string;
  exerciseId: string;
  date: string; // YYYY-MM-DD
  sets: WorkSet[];
};

/** Тренування: один на дату. typeId: 'd1' | 'd2' | 'd3' | 'free' */
export type Workout = {
  id: string;
  date: string;
  typeId: string;
  /** Відмічене «Додатково»: 'abs' | 'neck' | 'forearms' | 'lowerback' */
  extras?: string[];
  /** Нотатка до дня */
  note?: string;
  /** Час першого й останнього запису в цей день (мс), для тривалості */
  startedAt?: number;
  endedAt?: number;
  /** Які вправи заплановані на день, у порядку виконання */
  plan?: string[];
  /** Коли натиснув «Завершити тренування» */
  finishedAt?: number;
  /** Суперсети: id вправ, які робляться разом із наступною в плані, без відпочинку між ними */
  supers?: string[];
  /** Раніше завершені тренування цього ж дня: який був день і скільки тривало (мс) */
  parts?: { typeId: string; ms: number }[];
  /** Чернетки підходів за id вправи: що вписано, але ще не відмічено галочкою (щоб не зникало при переходах) */
  drafts?: Record<string, DraftRow[]>;
};

/** Тривалість тренування в мс разом із раніше завершеними частинами дня */
export function workoutMs(w?: Workout | null): number {
  if (!w) return 0;
  const end = w.finishedAt ?? w.endedAt;
  const cur = w.startedAt && end ? Math.max(0, end - w.startedAt) : 0;
  return cur + (w.parts ?? []).reduce((n, p) => n + p.ms, 0);
}

export type DraftRow = { weight: number; reps: number; warm?: boolean; done: boolean; feel?: 1 | 2 | 3; kind?: 'drop' | 'fail' };

export type BodyWeight = { date: string; kg: number };

/** Замір тіла: що міряли (талія, груди…), коли і скільки сантиметрів */
export type Measure = { date: string; part: string; cm: number };

/** Кардіо й інша активність поза підходами: біг, велосипед, плавання, гра */
export type Activity = { id: string; date: string; kind: string; minutes: number; km?: number };

/** Фото прогресу: стиснений JPEG у data-URL */
export type Photo = { id: string; date: string; uri: string; note?: string };

export type Settings = {
  /** Відпочинок між підходами, секунди */
  restSec: number;
  /** Скільки тренувань на тиждень */
  weeklyGoal: number;
  /** Запускати відпочинок, коли відмічаєш підхід */
  autoRest?: boolean;
  /** Звук і вібрація наприкінці відпочинку */
  restSound?: boolean;
  /** Крок ваги для підказок, кг */
  stepKg?: number;
  /** Не гасити екран під час тренування */
  keepAwake?: boolean;
  /** Зріст, см */
  heightCm?: number | null;
  /** Нагадування про тренування */
  remind?: boolean;
  /** О котрій годині нагадувати */
  remindHour?: number;
  /** Після скількох днів без тренування нагадувати */
  remindAfter?: number;
  /** Вага грифа для підказки млинців, кг */
  barKg?: number;
  /** Які млинці є в залі, кг; порожньо — усі звичні */
  plates?: number[];
  /** Стать: лише для нормативів сили */
  sex?: 'm' | 'f';
  /** найвищий зароблений рахунок тижнів служби: ранг не падає, якщо підняти тижневу ціль */
  rankPeak?: number;
  /** Аватар на цьому пристрої (data URL); з акаунтом головним є фото профілю */
  avatar?: string;
};

export type Data = {
  version: 2;
  /** Коли дані востаннє змінювались (мс); потрібно для синхронізації між пристроями */
  updatedAt?: number;
  customExercises: Exercise[];
  sessions: Session[];
  workouts: Workout[];
  bodyweight: BodyWeight[];
  /** Заміри тіла в сантиметрах; один на частину тіла й дату */
  measures?: Measure[];
  /** Свій час відпочинку для вправи, секунди */
  restBy?: Record<string, number>;
  /** Кардіо за днями; день може мати кардіо без силового тренування */
  activities?: Activity[];
  /** Фото прогресу */
  photos?: Photo[];
  /** Id видалених фото, щоб вони не повернулись із сервера */
  photosDeleted?: string[];
  /** Нотатки до вправ (налаштування тренажера тощо) за id вправи */
  notes: Record<string, string>;
  settings: Settings;
  /** Програма від тренера (якщо нема, стандартна) */
  program?: DayTemplate[] | null;
  /** Назва власної програми */
  programName?: string;
  /** Дні попередніх власних програм (для назв старих тренувань) */
  pastDays?: DayTemplate[];
  /**
   * Мітки видаленого, щоб воно не поверталося з іншого пристрою: ключ запису → час.
   * Додатне число: видалено тоді-то; від'ємне: запис створили знову тоді-то.
   */
  deleted?: Record<string, number>;
};

const delKeys = (d: Data): Set<string> =>
  new Set([
    ...d.sessions.map((x) => `s|${x.exerciseId}|${x.date}`),
    ...d.workouts.map((x) => `w|${x.date}`),
    ...d.bodyweight.map((x) => `b|${x.date}`),
    ...(d.activities ?? []).map((x) => `a|${x.id}`),
  ]);

/** Після зміни користувача: що зникло, отримує мітку «видалено»; що з'явилося знову, її знімає */
export function stampDeleted(before: Data, after: Data, now: number): Data {
  const a = delKeys(before);
  const b = delKeys(after);
  let del = after.deleted;
  const set = (k: string, v: number) => { del = { ...(del ?? {}), [k]: v }; };
  for (const k of a) if (!b.has(k)) set(k, now);
  for (const k of b) if ((del?.[k] ?? 0) > 0) set(k, -now);
  return del === after.deleted ? after : { ...after, deleted: del };
}

/** Злиття міток двох пристроїв (перемагає свіжіша) і прибирання записів, які видалено */
export function applyDeleted(d: Data, x?: Record<string, number>, y?: Record<string, number>): Data {
  const del: Record<string, number> = { ...(x ?? {}) };
  for (const [k, v] of Object.entries(y ?? {})) if (!(k in del) || Math.abs(v) > Math.abs(del[k])) del[k] = v;
  const gone = (k: string) => (del[k] ?? 0) > 0;
  if (!Object.keys(del).length) return d;
  const sessions = d.sessions.filter((s) => !gone(`s|${s.exerciseId}|${s.date}`));
  // тренування з уцілілими підходами лишається: на іншому пристрої в цей день записали щось нове
  for (const s of sessions) if (gone(`w|${s.date}`)) del[`w|${s.date}`] = -Math.abs(del[`w|${s.date}`]);
  return {
    ...d,
    sessions,
    workouts: d.workouts.filter((w) => !gone(`w|${w.date}`)),
    bodyweight: d.bodyweight.filter((b) => !gone(`b|${b.date}`)),
    activities: (d.activities ?? []).filter((a) => !gone(`a|${a.id}`)),
    deleted: del,
  };
}

// Ключ лишається тим самим, щоб старі записи підхопилися
const KEY = 'pidkhid:data:v1';
const defaultSettings: Settings = { restSec: 90, weeklyGoal: 3 };
const empty: Data = {
  version: 2, customExercises: [], sessions: [], workouts: [], bodyweight: [], notes: {}, settings: defaultSettings,
};

/** Кожна дата з підходами має отримати тренування; тип вгадуємо за вправами */
function withWorkouts(d: Data): Data {
  const known = new Set(d.workouts.map((w) => w.date));
  const missing = [...new Set(d.sessions.map((s) => s.date))].filter((date) => !known.has(date));
  if (missing.length === 0) return d;
  const added = missing.map((date) => ({
    id: uid(),
    date,
    typeId: guessTemplate(d.sessions.filter((s) => s.date === date).map((s) => s.exerciseId)),
  }));
  return { ...d, workouts: [...d.workouts, ...added] };
}

function omit<T>(o: Record<string, T> | undefined, key: string): Record<string, T> | undefined {
  if (!o || !(key in o)) return o;
  const { [key]: _, ...rest } = o;
  return rest;
}

export function migrate(raw: any): Data {
  const st = raw?.settings ?? {};
  const d: Data = {
    version: 2,
    updatedAt: Number.isFinite(raw?.updatedAt) ? raw.updatedAt : undefined,
    customExercises: Array.isArray(raw?.customExercises) ? raw.customExercises : [],
    sessions: Array.isArray(raw?.sessions) ? raw.sessions : [],
    workouts: Array.isArray(raw?.workouts) ? raw.workouts : [],
    bodyweight: Array.isArray(raw?.bodyweight) ? raw.bodyweight : [],
    activities: Array.isArray(raw?.activities)
      ? raw.activities.filter((x: any) => x && typeof x.id === 'string' && typeof x.date === 'string' && typeof x.kind === 'string' && Number.isFinite(x.minutes) && x.minutes > 0)
      : [],
    measures: Array.isArray(raw?.measures) ? raw.measures.filter((x: any) => x && typeof x.date === 'string' && typeof x.part === 'string' && Number.isFinite(x.cm) && x.cm > 0) : [],
    restBy: raw?.restBy && typeof raw.restBy === 'object' ? raw.restBy : {},
    notes: raw?.notes && typeof raw.notes === 'object' ? raw.notes : {},
    settings: {
      restSec: Number.isFinite(st.restSec) ? st.restSec : defaultSettings.restSec,
      weeklyGoal: Number.isFinite(st.weeklyGoal) ? st.weeklyGoal : defaultSettings.weeklyGoal,
      autoRest: st.autoRest !== false,
      restSound: st.restSound !== false,
      stepKg: Number.isFinite(st.stepKg) && st.stepKg > 0 ? st.stepKg : 2.5,
      keepAwake: st.keepAwake !== false,
      heightCm: Number.isFinite(st.heightCm) && st.heightCm > 0 ? st.heightCm : null,
      remind: st.remind === true,
      remindHour: Number.isFinite(st.remindHour) ? st.remindHour : 18,
      remindAfter: Number.isFinite(st.remindAfter) ? st.remindAfter : 2,
      barKg: Number.isFinite(st.barKg) && st.barKg > 0 ? st.barKg : 20,
      plates: Array.isArray(st.plates) ? st.plates.filter((x: any) => Number.isFinite(x) && x > 0) : undefined,
      sex: st.sex === 'f' ? 'f' : st.sex === 'm' ? 'm' : undefined,
      rankPeak: Number.isFinite(st.rankPeak) && st.rankPeak > 0 ? st.rankPeak : undefined,
      avatar: typeof st.avatar === 'string' && st.avatar.startsWith('data:image/') ? st.avatar : undefined,
    },
    photos: Array.isArray(raw?.photos) ? raw.photos.filter((x: any) => x && typeof x.uri === 'string' && typeof x.date === 'string') : [],
    photosDeleted: Array.isArray(raw?.photosDeleted) ? raw.photosDeleted.filter((x: any) => typeof x === 'string').slice(-500) : [],
    program: isProgram(raw?.program) ? raw.program : null,
    programName: typeof raw?.programName === 'string' ? raw.programName.slice(0, 60) : undefined,
    pastDays: isDays(raw?.pastDays) ? raw.pastDays.slice(-40) : [],
    deleted: raw?.deleted && typeof raw.deleted === 'object' && !Array.isArray(raw.deleted)
      ? Object.fromEntries(Object.entries(raw.deleted).filter(([, v]) => Number.isFinite(v)).slice(-3000)) as Record<string, number>
      : undefined,
  };
  return withWorkouts(d);
}

/** Вправи, які були в останнє тренування такого ж типу (для кнопки «Як минулого разу») */
function lastPlanOf(d: Data, typeId: string, date: string): string[] {
  const prev = [...d.workouts]
    .filter((w) => w.typeId === typeId && w.date < date && d.sessions.some((s) => s.date === w.date))
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return prev ? d.sessions.filter((s) => s.date === prev.date).map((s) => s.exerciseId) : [];
}

/** План дня: збережений, а якщо його нема, то вже зроблене або типовий для цього дня */
/** План нового тренування: вправи з минулого разу цього ж дня, а якщо такого ще не було — по одній найтиповішій з кожного блоку */
function startPlan(d: Data, date: string, typeId: string): string[] {
  if (typeId === 'free') return [];
  const t = templateById(typeId);
  // свій день (людина сама склала): завжди всі її вправи з програми, щоб правки в програмі діяли одразу
  if (typeId.startsWith('u') && !isCatalogDay(typeId)) {
    const own = [...new Set((t?.blocks ?? []).flatMap((b) => b.ids))];
    if (own.length) return own;
  }
  const prev = d.workouts.filter((w) => w.typeId === typeId && w.date < date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (prev) {
    const ids = planOf(d, prev);
    if (ids.length) return ids;
  }
  // готовий день: по одній найтиповішій з блоку
  return (t?.blocks ?? []).map((b) => b.ids[0]).filter(Boolean);
}

function planOf(d: Data, w: Workout): string[] {
  const done = d.sessions.filter((s) => s.date === w.date).map((s) => s.exerciseId);
  const base = w.plan ?? [];
  return [...base, ...done.filter((id) => !base.includes(id))];
}

type Store = {
  ready: boolean;
  exercises: Exercise[];
  sessions: Session[];
  /** Від найновішого */
  workouts: Workout[];
  bodyweight: BodyWeight[];
  notes: Record<string, string>;
  settings: Settings;
  exerciseById: (id: string) => Exercise | undefined;
  workoutOn: (date: string) => Workout | undefined;
  /** Підходи за дату в порядку, в якому записував */
  sessionsOn: (date: string) => Session[];
  /** Усі записи вправи, від найновішого */
  historyOf: (exerciseId: string) => Session[];
  /** Почати тренування на дату (або змінити тип, якщо вже є) */
  startWorkout: (date: string, typeId: string) => void;
  /** Відмітити або зняти «Додатково» (прес, шия, передпліччя, поперек) */
  toggleExtra: (date: string, extraId: string) => void;
  setWorkoutNote: (date: string, note: string) => void;
  /** Вправи дня у порядку виконання (заплановані й уже зроблені) */
  planFor: (date: string) => string[];
  addToPlan: (date: string, exerciseId: string) => void;
  /** Додає вправи з останнього такого ж дня (за бажанням, не автоматично) */
  repeatLast: (date: string) => void;
  draftOf: (date: string, exerciseId: string) => DraftRow[] | undefined;
  setDraft: (date: string, exerciseId: string, rows: DraftRow[]) => void;
  /** Прибрати вправу з дня разом з її підходами */
  removeExercise: (date: string, exerciseId: string) => void;
  swapExercise: (date: string, oldId: string, newId: string) => void;
  /** Пересунути вправу на одне місце вгору (-1) чи вниз (+1) */
  moveExercise: (date: string, exerciseId: string, dir: -1 | 1) => void;
  finishWorkout: (date: string) => void;
  reopenWorkout: (date: string) => void;
  /** Ще одне тренування в той самий день: завершене лишається, час рахується окремо і складається */
  startAnother: (date: string, typeId: string) => void;
  /** З'єднати вправу з наступною в суперсет або роз'єднати */
  toggleSuper: (date: string, exerciseId: string) => void;
  /** Видалити тренування разом з усіма підходами цього дня */
  deleteWorkout: (date: string) => void;
  /** Записати підходи вправи на дату (порожній список прибирає вправу з дня) */
  saveSets: (exerciseId: string, date: string, sets: WorkSet[]) => void;
  deleteSession: (id: string) => void;
  addExercise: (name: string, group: GroupId) => Exercise;
  setNote: (exerciseId: string, note: string) => void;
  setBodyweight: (date: string, kg: number) => void;
  removeBodyweight: (date: string) => void;
  activities: Activity[];
  measures: Measure[];
  setMeasure: (date: string, part: string, cm: number | null) => void;
  restBy: Record<string, number>;
  setRestFor: (exerciseId: string, sec: number | null) => void;
  addActivity: (date: string, kind: string, minutes: number, km?: number) => void;
  removeActivity: (id: string) => void;
  setSettings: (p: Partial<Settings>) => void;
  moveWorkout: (from: string, to: string) => void;
  photos: Photo[];
  addPhoto: (date: string, uri: string) => void;
  removePhoto: (id: string) => void;
  /** Програма від тренера; null означає стандартну */
  program: DayTemplate[] | null;
  /** Назва власної програми (для готових береться з каталогу) */
  programName: string | null;
  setProgram: (p: DayTemplate[] | null, name?: string | null) => void;
  /** Усі дані одним текстом (для копії) */
  /** Поточні дані та їх мітка часу (для синхронізації) */
  getData: () => Data;
  /** Підставити дані з іншого пристрою без нової мітки часу */
  applyRemote: (d: Data) => void;
  updatedAt: number;
  exportJson: () => string;
  /** Замінює всі записи даними з копії; false, якщо файл не схожий на копію */
  importJson: (text: string) => boolean;
  /** Стерти всі записи */
  resetAll: () => void;
  /** Останнє збереження на пристрій не вдалося (немає місця) */
  saveError: SaveError;
};

const PHOTOS_SUFFIX = ':photos';
/** Що не вдалося зберегти на пристрої: фото чи взагалі всі записи */
export type SaveError = null | 'photos' | 'data';

const Ctx = createContext<Store | null>(null);

export function StoreProvider({
  children,
  storageKey = KEY,
  initialData,
  onChange,
  parentProgram,
}: {
  children: React.ReactNode;
  /** Окреме сховище (наприклад, для учня, якого веде тренер) */
  storageKey?: string;
  /** Дані з хмари: беруться, якщо новіші за збережені на пристрої */
  initialData?: Data | null;
  /** Кожна зміна записів (для збереження учня в хмару) */
  onChange?: (d: Data) => void;
  /** Програма зовнішнього сховища: повертається, коли це сховище закривається */
  parentProgram?: DayTemplate[] | null;
}) {
  const [data, setRaw] = useState<Data>(empty);
  // кожна зміна від користувача ставить мітку часу; вона потрібна синхронізації
  const setData = useCallback((f: Data | ((d: Data) => Data)) => {
    setRaw((d) => {
      // імпорт і повне стирання (не функція) міток видалення не ставлять
      const n = typeof f === 'function' ? stampDeleted(d, f(d), Date.now()) : f;
      return n === d ? d : { ...n, updatedAt: Math.max(Date.now(), (d.updatedAt ?? 0) + 1) };
    });
  }, []);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  const latest = useRef(data);
  latest.current = data;

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(storageKey);
        let local = raw ? migrate(JSON.parse(raw)) : null;
        // фото лежать окремо від записів; у старих даних вони ще всередині
        try {
          const rawPhotos = await AsyncStorage.getItem(storageKey + PHOTOS_SUFFIX);
          if (rawPhotos) {
            const own = migrate({ photos: JSON.parse(rawPhotos) }).photos ?? [];
            const ids = new Set(own.map((x) => x.id));
            const base = local ?? migrate({});
            local = { ...base, photos: [...own, ...(base.photos ?? []).filter((x) => !ids.has(x.id))] };
          }
        } catch {
          // фото не прочиталися: записи тренувань важливіші
        }
        const cloud = initialData ? migrate(initialData) : null;
        if (local && cloud) {
          setRaw((cloud.updatedAt ?? 0) > (local.updatedAt ?? 0) ? cloud : local);
        } else if (local || cloud) {
          setRaw((local ?? cloud)!);
        } else if (storageKey === KEY && process.env.EXPO_PUBLIC_DEMO === '1') {
          setRaw(migrate({ sessions: demoSessions() }));
        }
      } catch {
        // пошкоджені дані: стартуємо з чистого аркуша, щоб застосунок не падав,
        // але спершу відкладаємо зіпсований запис убік — перше ж збереження інакше затре його назавжди
        try {
          const bad = await AsyncStorage.getItem(storageKey);
          if (bad) await AsyncStorage.setItem(`${storageKey}:damaged`, bad);
        } catch {}
      }
      loaded.current = true;
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    // записи й фото зберігаємо окремо: якщо фото не влізуть, тренування все одно запишуться
    const { photos: ph, ...lean } = data;
    const photosChanged = savedPhotos.current !== ph;
    (async () => {
      let failed: SaveError = null;
      if (photosChanged) {
        try {
          await AsyncStorage.setItem(storageKey + PHOTOS_SUFFIX, JSON.stringify(ph ?? []));
          savedPhotos.current = ph;
        } catch {
          failed = 'photos';
        }
      }
      try {
        // поки фото не лягли окремо, лишаємо їх у старому місці, щоб не загубити
        await AsyncStorage.setItem(storageKey, JSON.stringify(failed === 'photos' ? data : lean));
      } catch {
        try {
          await AsyncStorage.setItem(storageKey, JSON.stringify(lean));
          failed = 'photos';
        } catch {
          failed = 'data';
        }
      }
      setSaveError(failed);
    })();
    onChangeRef.current?.(data);
  }, [data, storageKey]);
  const savedPhotos = useRef<Photo[] | undefined>(undefined);
  const [saveError, setSaveError] = useState<SaveError>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // окреме сховище (учень) повертає програму зовнішнього, коли закривається
  useEffect(
    () => () => {
      // лише вкладене сховище (учень тренера); сховище акаунта нічого не повертає
      if (parentProgram !== undefined) applyProgram(parentProgram ?? null);
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // програму ставимо до рендеру екранів, щоб усі бачили однакові дні
  useMemo(() => { registerPastDays(data.pastDays); applyProgram(data.program); }, [data.program, data.pastDays]);
  const exercises = useMemo(() => [...presetExercises, ...data.customExercises], [data.customExercises]);
  const exerciseById = useCallback((id: string) => exercises.find((e) => e.id === id), [exercises]);

  const workouts = useMemo(
    () => [...data.workouts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [data.workouts],
  );
  const bodyweight = useMemo(
    () => [...data.bodyweight].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [data.bodyweight],
  );
  const activities = useMemo(() => data.activities ?? [], [data.activities]);
  const measures = useMemo(() => data.measures ?? [], [data.measures]);
  const restBy = useMemo(() => data.restBy ?? {}, [data.restBy]);
  const workoutOn = useCallback((date: string) => data.workouts.find((w) => w.date === date), [data.workouts]);
  const sessionsOn = useCallback((date: string) => data.sessions.filter((s) => s.date === date), [data.sessions]);

  const historyOf = useCallback(
    (exerciseId: string) =>
      data.sessions
        .filter((s) => s.exerciseId === exerciseId)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [data.sessions],
  );

  const patchWorkout = (d: Data, date: string, p: (w: Workout) => Workout): Data => {
    const w = d.workouts.find((x) => x.date === date);
    return w ? { ...d, workouts: d.workouts.map((x) => (x === w ? p(x) : x)) } : d;
  };

  const startWorkout = useCallback((date: string, typeId: string) => {
    setData((d) => {
      const existing = d.workouts.find((w) => w.date === date);
      const plan = startPlan(d, date, typeId);
      if (existing) {
        const hasDone = d.sessions.some((s) => s.date === date);
        // поки нічого не записано, при зміні дня підставляємо його план; інакше лишаємо як є
        // уже щось записано, а обрали інший день: лишаємо зроблене і додаємо вправи нового дня
        const cur = existing.plan ?? [];
        const next =
          existing.typeId === typeId ? (cur.length ? cur : plan)
          : hasDone ? [...cur, ...plan.filter((id) => !cur.includes(id))]
          : plan;
        return { ...d, workouts: d.workouts.map((w) => (w === existing ? { ...w, typeId, plan: next } : w)) };
      }
      return { ...d, workouts: [...d.workouts, { id: uid(), date, typeId, plan }] };
    });
  }, []);

  const planFor = useCallback(
    (date: string) => {
      const w = data.workouts.find((x) => x.date === date);
      return w ? planOf(data, w) : data.sessions.filter((s) => s.date === date).map((s) => s.exerciseId);
    },
    [data],
  );

  const addToPlan = useCallback((date: string, exerciseId: string) => {
    setData((d) =>
      patchWorkout(d, date, (w) => {
        const cur = planOf(d, w);
        return { ...w, plan: cur.includes(exerciseId) ? cur : [...cur, exerciseId] };
      }),
    );
  }, []);

  const draftOf = useCallback(
    (date: string, exerciseId: string) => data.workouts.find((w) => w.date === date)?.drafts?.[exerciseId],
    [data.workouts],
  );

  const setDraft = useCallback((date: string, exerciseId: string, rows: DraftRow[]) => {
    setData((d) => patchWorkout(d, date, (w) => ({ ...w, drafts: { ...w.drafts, [exerciseId]: rows } })));
  }, []);

  const repeatLast = useCallback((date: string) => {
    setData((d) =>
      patchWorkout(d, date, (w) => {
        const cur = planOf(d, w);
        const add = lastPlanOf(d, w.typeId, date).filter((id) => !cur.includes(id));
        return { ...w, plan: [...cur, ...add] };
      }),
    );
  }, []);

  const removeExercise = useCallback((date: string, exerciseId: string) => {
    setData((d) => {
      const next = patchWorkout(d, date, (w) => ({ ...w, plan: planOf(d, w).filter((id) => id !== exerciseId), drafts: omit(w.drafts, exerciseId) }));
      return { ...next, sessions: next.sessions.filter((s) => !(s.date === date && s.exerciseId === exerciseId)) };
    });
  }, []);

  const swapExercise = useCallback((date: string, oldId: string, newId: string) => {
    setData((d) => {
      const next = patchWorkout(d, date, (w) => {
        const cur = planOf(d, w).filter((id) => id !== newId);
        return { ...w, plan: cur.map((id) => (id === oldId ? newId : id)), drafts: omit(w.drafts, oldId) };
      });
      return { ...next, sessions: next.sessions.filter((s) => !(s.date === date && s.exerciseId === oldId)) };
    });
  }, []);

  const moveExercise = useCallback((date: string, exerciseId: string, dir: -1 | 1) => {
    setData((d) =>
      patchWorkout(d, date, (w) => {
        const cur = [...planOf(d, w)];
        const i = cur.indexOf(exerciseId);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= cur.length) return w;
        [cur[i], cur[j]] = [cur[j], cur[i]];
        return { ...w, plan: cur };
      }),
    );
  }, []);

  const finishWorkout = useCallback((date: string) => {
    setData((d) => patchWorkout(d, date, (w) => ({ ...w, finishedAt: Date.now() })));
  }, []);

  const toggleSuper = useCallback((date: string, exerciseId: string) => {
    setData((d) => patchWorkout(d, date, (w) => {
      const cur = w.supers ?? [];
      return { ...w, supers: cur.includes(exerciseId) ? cur.filter((x) => x !== exerciseId) : [...cur, exerciseId] };
    }));
  }, []);

  const startAnother = useCallback((date: string, typeId: string) => {
    setData((d) => {
      const w = d.workouts.find((x) => x.date === date);
      if (!w) return d;
      const end = w.finishedAt ?? w.endedAt;
      const ms = w.startedAt && end ? Math.max(0, end - w.startedAt) : 0;
      const cur = planOf(d, w);
      const plan = startPlan(d, date, typeId);
      const next: Workout = {
        ...w,
        parts: [...(w.parts ?? []), { typeId: w.typeId, ms }],
        typeId,
        plan: [...cur, ...plan.filter((id) => !cur.includes(id))],
        startedAt: undefined, endedAt: undefined, finishedAt: undefined,
      };
      return { ...d, workouts: d.workouts.map((x) => (x === w ? next : x)) };
    });
  }, []);

  const reopenWorkout = useCallback((date: string) => {
    setData((d) => patchWorkout(d, date, (w) => ({ ...w, finishedAt: undefined })));
  }, []);

  const toggleExtra = useCallback((date: string, extraId: string) => {
    setData((d) =>
      patchWorkout(d, date, (w) => {
        const cur = w.extras ?? [];
        return { ...w, extras: cur.includes(extraId) ? cur.filter((x) => x !== extraId) : [...cur, extraId] };
      }),
    );
  }, []);

  const setWorkoutNote = useCallback((date: string, note: string) => {
    setData((d) => patchWorkout(d, date, (w) => ({ ...w, note })));
  }, []);

  const deleteWorkout = useCallback((date: string) => {
    setData((d) => ({
      ...d,
      workouts: d.workouts.filter((w) => w.date !== date),
      sessions: d.sessions.filter((s) => s.date !== date),
    }));
  }, []);

  /** Переносить тренування з усіма підходами на іншу дату, якщо вона вільна */
  const moveWorkout = useCallback((from: string, to: string) => {
    setData((d) => {
      if (from === to || d.workouts.some((w) => w.date === to) || d.sessions.some((s) => s.date === to)) return d;
      return {
        ...d,
        workouts: d.workouts.map((w) => (w.date === from ? { ...w, date: to } : w)),
        sessions: d.sessions.map((s) => (s.date === from ? { ...s, date: to } : s)),
      };
    });
  }, []);

  const saveSets = useCallback((exerciseId: string, date: string, sets: WorkSet[]) => {
    setData((d) => {
      const existing = d.sessions.find((s) => s.exerciseId === exerciseId && s.date === date);
      let sessions: Session[];
      if (sets.length === 0) sessions = d.sessions.filter((s) => s !== existing);
      // правка вже записаної вправи лишає її на своєму місці, щоб зберігся порядок виконання
      else if (existing) sessions = d.sessions.map((s) => (s === existing ? { ...s, sets } : s));
      else sessions = [...d.sessions, { id: uid(), exerciseId, date, sets }];
      let next = withWorkouts({ ...d, sessions });
      // тривалість рахуємо лише для записів «наживо», сьогодні
      if (sets.length && date === toDateKey()) {
        const now = Date.now();
        next = patchWorkout(next, date, (w) => ({ ...w, startedAt: w.startedAt ?? now, endedAt: now }));
      }
      return next;
    });
  }, []);

  const deleteSession = useCallback((id: string) => {
    setData((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }));
  }, []);

  const addExercise = useCallback((name: string, group: GroupId) => {
    const ex: Exercise = { id: 'c-' + uid(), name: name.trim(), group, custom: true };
    setData((d) => ({ ...d, customExercises: [...d.customExercises, ex] }));
    return ex;
  }, []);

  const setNote = useCallback((exerciseId: string, note: string) => {
    setData((d) => {
      const notes = { ...d.notes };
      if (note.trim()) notes[exerciseId] = note;
      else delete notes[exerciseId];
      return { ...d, notes };
    });
  }, []);

  const setBodyweight = useCallback((date: string, kg: number) => {
    setData((d) => ({ ...d, bodyweight: [...d.bodyweight.filter((b) => b.date !== date), { date, kg }] }));
  }, []);

  const removeBodyweight = useCallback((date: string) => {
    setData((d) => ({ ...d, bodyweight: d.bodyweight.filter((b) => b.date !== date) }));
  }, []);

  const setMeasure = useCallback((date: string, part: string, cm: number | null) => {
    setData((d) => {
      const rest = (d.measures ?? []).filter((m) => !(m.date === date && m.part === part));
      return { ...d, measures: cm && cm > 0 ? [...rest, { date, part, cm }] : rest };
    });
  }, []);

  const setRestFor = useCallback((exerciseId: string, sec: number | null) => {
    setData((d) => {
      const restBy = { ...(d.restBy ?? {}) };
      if (sec && sec > 0) restBy[exerciseId] = sec;
      else delete restBy[exerciseId];
      return { ...d, restBy };
    });
  }, []);

  const addActivity = useCallback((date: string, kind: string, minutes: number, km?: number) => {
    setData((d) => ({ ...d, activities: [...(d.activities ?? []), { id: uid(), date, kind, minutes, ...(km && km > 0 ? { km } : {}) }] }));
  }, []);

  const removeActivity = useCallback((id: string) => {
    setData((d) => ({ ...d, activities: (d.activities ?? []).filter((a) => a.id !== id) }));
  }, []);

  const addPhoto = useCallback((date: string, uri: string) => {
    setData((d) => ({ ...d, photos: [...(d.photos ?? []), { id: uid(), date, uri }] }));
  }, []);
  const removePhoto = useCallback((id: string) => {
    setData((d) => ({ ...d, photos: (d.photos ?? []).filter((x) => x.id !== id), photosDeleted: [...(d.photosDeleted ?? []), id] }));
  }, []);
  const photos = useMemo(() => [...(data.photos ?? [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), [data.photos]);

  const setSettings = useCallback((p: Partial<Settings>) => {
    setData((d) => ({ ...d, settings: { ...d.settings, ...p } }));
  }, []);

  const setProgram = useCallback((p: DayTemplate[] | null, name?: string | null) => {
    setData((d) => {
      const next = p && p.length ? p : null;
      const keep = new Set((next ?? []).map((x) => x.id));
      // старі дні не губимо: за ними й далі видно назву і колір минулих тренувань
      const prev = [...(d.pastDays ?? []), ...(d.program ?? [])].filter((x) => !keep.has(x.id));
      const pastDays = [...new Map(prev.map((x) => [x.id, x])).values()].slice(-40);
      return { ...d, program: next, pastDays, programName: name === undefined ? d.programName : (name?.trim() || undefined) };
    });
  }, []);

  const getData = useCallback(() => latest.current, []);
  const applyRemote = useCallback((d: Data) => setRaw(migrate(d)), []);

  const exportJson = useCallback(() => JSON.stringify(latest.current, null, 1), []);

  const importJson = useCallback((text: string) => {
    try {
      const raw = JSON.parse(text);
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sessions)) return false;
      setData(migrate(raw));
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetAll = useCallback(() => setData(empty), []);

  const value = useMemo<Store>(
    () => ({
      ready, exercises, sessions: data.sessions, workouts, bodyweight, notes: data.notes, settings: data.settings,
      exerciseById, workoutOn, sessionsOn, historyOf,
      startWorkout, toggleExtra, setWorkoutNote, planFor, addToPlan, repeatLast, draftOf, setDraft, removeExercise, swapExercise, moveExercise, finishWorkout, reopenWorkout, startAnother, toggleSuper,
      deleteWorkout, saveSets, deleteSession, addExercise,
      setNote, setBodyweight, removeBodyweight, activities, addActivity, removeActivity, measures, setMeasure, restBy, setRestFor, setSettings, moveWorkout, exportJson, importJson, resetAll, getData, applyRemote, saveError,
      updatedAt: data.updatedAt ?? 0, program: data.program ?? null, programName: data.programName ?? null, setProgram, photos, addPhoto, removePhoto,
    }),
    [ready, exercises, data.sessions, data.notes, data.settings, workouts, bodyweight, exerciseById, workoutOn, sessionsOn,
      historyOf, startWorkout, toggleExtra, setWorkoutNote, planFor, addToPlan, repeatLast, draftOf, setDraft, removeExercise, swapExercise, moveExercise, finishWorkout, reopenWorkout, startAnother, toggleSuper,
      deleteWorkout, saveSets, deleteSession, addExercise,
      setNote, setBodyweight, removeBodyweight, activities, addActivity, removeActivity, measures, setMeasure, restBy, setRestFor, setSettings, moveWorkout, exportJson, importJson, resetAll, getData, applyRemote, saveError, data.updatedAt,
      data.program, data.programName, setProgram, photos, addPhoto, removePhoto],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error(tr("useStore поза StoreProvider"));
  return s;
}
