import { en } from './lang/en';
import { es, esHow } from './lang/es';
import { de, deHow } from './lang/de';
import { pl, plHow } from './lang/pl';
import { fr, frHow } from './lang/fr';
import { pt, ptHow } from './lang/pt';
import { kv, onKvReady } from './kv';

/** Мова й одиниці. Зберігаються на пристрої; зміна перезавантажує застосунок, щоб усі тексти й числа перерахувались. */
export type Lang = 'uk' | 'en' | 'es' | 'de' | 'pl' | 'fr' | 'pt';
/** Мови застосунку: назва своєю мовою й підпис латинкою для тих, хто не читає письма */
export const LANGS: { key: Lang; label: string; hint: string; code: string }[] = [
  { key: 'uk', label: 'Українська', hint: 'Ukrainian', code: 'UA' },
  { key: 'en', label: 'English', hint: 'English', code: 'EN' },
  { key: 'es', label: 'Español', hint: 'Spanish', code: 'ES' },
  { key: 'de', label: 'Deutsch', hint: 'German', code: 'DE' },
  { key: 'pl', label: 'Polski', hint: 'Polish', code: 'PL' },
  { key: 'fr', label: 'Français', hint: 'French', code: 'FR' },
  { key: 'pt', label: 'Português', hint: 'Portuguese', code: 'PT' },
];
const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.key === x);
/** Мова пристрою, якщо ми її маємо; інакше англійська. Українська лишається для тих, у кого пристрій українською */
export function deviceLang(): Lang {
  try {
    const nav = (globalThis as any).navigator;
    for (const raw of [...(nav?.languages ?? []), nav?.language]) {
      const c = String(raw || '').toLowerCase().slice(0, 2);
      if (isLang(c)) return c;
    }
    return nav?.language ? 'en' : 'uk';
  } catch { return 'uk'; }
}
/** Чи людина вже вибирала мову сама (тоді на вході про неї не питаємо) */
export const langChosen = () => { try { return isLang(JSON.parse(kv.get(KEY) || '{}').lang); } catch { return false; } };
export type WeightUnit = 'kg' | 'lb';
export type LengthUnit = 'cm' | 'in';
export type Prefs = { lang: Lang; weight: WeightUnit; length: LengthUnit };

const KEY = 'forma-prefs';
const LB = 2.2046226218;
const IN = 2.54;

function load(): Prefs {
  // без збереженого вибору лишаємо українську: мову пристрою пропонує лише знайомство для нової людини
  const def: Prefs = { lang: 'uk', weight: 'kg', length: 'cm' };
  try {
    const raw = JSON.parse(kv.get(KEY) || '{}');
    return {
      lang: isLang(raw.lang) ? raw.lang : def.lang,
      weight: raw.weight === 'lb' ? 'lb' : 'kg',
      length: raw.length === 'in' ? 'in' : 'cm',
    };
  } catch {
    return def;
  }
}

export const prefs: Prefs = load();
// на телефоні збережене приходить трохи згодом: підхоплюємо до першого екрана
onKvReady(() => { Object.assign(prefs, load()); });

const subs = new Set<() => void>();
/** Телефон: замість перезавантаження сторінки перемальовуємо застосунок */
export function onPrefsChange(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }

/** back=false: після перезавантаження лишитись на першому екрані, а не в налаштуваннях */
export function setPrefs(p: Partial<Prefs>, back = true) {
  const next = { ...prefs, ...p };
  kv.set(KEY, JSON.stringify(next));
  Object.assign(prefs, next);
  const loc = (globalThis as any).location;
  if (typeof loc?.reload === 'function') {
    try {
      if (back) (globalThis as any).sessionStorage?.setItem('nextset:back', 'settings');
      loc.reload();
    } catch { /* лишаємось як є */ }
  } else subs.forEach((f) => f());
}

export const isLb = () => prefs.weight === 'lb';
export const isIn = () => prefs.length === 'in';

/** Назва одиниці ваги в поточній мові */
export const wUnit = () => (isLb() ? 'lb' : prefs.lang !== 'uk' ? 'kg' : 'кг');
/** Кілограми → число в одиницях користувача */
export const toW = (kg: number) => (isLb() ? Math.round(kg * LB * 2) / 2 : kg);
/** Число в одиницях користувача → кілограми */
export const fromW = (v: number) => (isLb() ? v / LB : v);
/** Різниця ваги (без округлення до пів фунта) */
export const toWd = (kg: number) => (isLb() ? Math.round(kg * LB * 10) / 10 : kg);
/** Об'єм (кг × повтори) в одиницях користувача */
export const toV = (kg: number) => (isLb() ? kg * LB : kg);
/** Тонни (тисячі кг) → тисячі в одиницях користувача */
export const toT = (t: number) => (isLb() ? Math.round(t * LB * 10) / 10 : t);
export const tUnit = () => (isLb() ? 'k lb' : prefs.lang !== 'uk' ? 't' : 'т');
export const lUnit = () => (isIn() ? 'in' : prefs.lang !== 'uk' ? 'cm' : 'см');
export const toL = (cm: number) => (isIn() ? Math.round((cm / IN) * 10) / 10 : cm);
export const fromL = (v: number) => (isIn() ? v * IN : v);

/** Десяткове число в стилі мови: 57,5 / 57.5 */
export function num(n: number): string {
  const r = Math.round(n * 100) / 100;
  return prefs.lang === 'en' ? String(r) : String(r).replace('.', ',');
}

/** Вага з кг у рядок в одиницях користувача */
export const fmtW = (kg: number) => num(toW(kg));

/** Крок ваги для підказок, у кг (налаштування; за замовчуванням 2,5 кг або 5 lb) */
let stepKg = 2.5;
export const setStepKg = (kg: number) => { stepKg = kg; };
export const getStepKg = () => (isLb() && stepKg === 2.5 ? 5 / LB : stepKg);
const stepText = () => `${num(toW(getStepKg()))} ${wUnit()}`;

const locales: Record<Lang, string> = { uk: 'uk-UA', en: 'en-GB', es: 'es-ES', de: 'de-DE', pl: 'pl-PL', fr: 'fr-FR', pt: 'pt-BR' };
const dicts: Record<Lang, Record<string, string> | null> = { uk: null, en, es, de, pl, fr, pt };
const hows: Partial<Record<Lang, Record<string, string[]>>> = { es: esHow, de: deHow, pl: plHow, fr: frHow, pt: ptHow };
/** Кроки «як виконувати» мовою інтерфейсу, якщо для неї є переклад */
export const howDict = () => hows[prefs.lang] ?? null;
export const locale = () => locales[prefs.lang];

/**
 * Переклад за українським текстом. {0}, {1}… підставляються з аргументів.
 * Одиниці ваги й крок у текстах підлаштовуються під налаштування.
 */
export function tr(key: string, ...args: unknown[]): string {
  const d = dicts[prefs.lang];
  // чого ще не переклали цією мовою, показуємо англійською
  let s = d ? d[key] ?? en[key] ?? key : key;
  if (s.includes('2,5 кг') || s.includes('2.5 kg')) s = s.split('2,5 кг').join(stepText()).split('2.5 kg').join(stepText());
  if (isLb()) {
    s = s.replace(/\(20 (кг|kg)\)/g, '(45 lb)').replace(/20 (кг|kg)/g, '45 lb');
    s = s.replace(/(^|[^А-Яа-яЇїІіЄєҐґA-Za-z])(кг|kg)(?![А-Яа-яЇїІіЄєҐґA-Za-z])/g, '$1lb');
  }
  if (isLb() && /(^|[\s{}0-9+▲▼])т($|[\s.,)])/.test(key)) s = s.replace(/(^|[\s}0-9+▲▼])(т|t)(?=$|[\s.,)])/g, '$1k lb');
  for (let i = 0; i < args.length; i++) s = s.split(`{${i}}`).join(String(args[i]));
  return s;
}

/** Множина: українські три форми або англійські дві */
export function pluralTr(n: number, one: string, few: string, many: string): string {
  if (prefs.lang === 'pl') {
    const a = Math.abs(n), p10 = a % 10, p100 = a % 100;
    return tr(a === 1 ? one : p10 >= 2 && p10 <= 4 && (p100 < 12 || p100 > 14) ? few : many);
  }
  if (prefs.lang === 'fr' || prefs.lang === 'pt') return tr(Math.abs(n) < 2 ? one : many);
  if (prefs.lang !== 'uk') return tr(Math.abs(n) === 1 ? one : many);
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}
