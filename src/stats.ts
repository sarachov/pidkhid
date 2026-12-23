// Анонімна статистика: скільки людей відкриває застосунок і скільки тренується.
// Надсилаємо випадковий номер встановлення, мову, тип пристрою, версію і сам факт «відкрив» / «закінчив тренування».
// Жодних записів щоденника, імен чи пошти. Вимикається в налаштуваннях.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { anonRpc } from './cloud/api';
import { APP_VERSION } from './cloud/config';
import { prefs } from './i18n';

const ID_KEY = 'virtus-install';
const OFF_KEY = 'virtus-stats-off';
const DAY_KEY = 'virtus-stats-day';

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0;
  return (c === 'x' ? r : (r & 3) | 8).toString(16);
});

function platform(): string {
  if (Platform.OS !== 'web') return Platform.OS;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/Electron/i.test(ua)) return 'mac-app';
  return /Android|iPhone|iPad|Mobile/i.test(ua) ? 'phone-web' : 'desktop-web';
}

/** Не рахуємо показовий режим і запуск на своєму комп'ютері під час розробки */
function quiet(): boolean {
  if (process.env.EXPO_PUBLIC_DEMO === '1' || process.env.EXPO_PUBLIC_DEMO_COACH === '1') return true;
  if (Platform.OS === 'web' && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return true;
  return false;
}

export const statsOff = async () => (await AsyncStorage.getItem(OFF_KEY)) === '1';
export const setStatsOff = (off: boolean) => (off ? AsyncStorage.setItem(OFF_KEY, '1') : AsyncStorage.removeItem(OFF_KEY));

async function send(workout: boolean, account: boolean) {
  try {
    if (quiet() || (await statsOff())) return;
    let id = await AsyncStorage.getItem(ID_KEY);
    if (!id) {
      id = uuid();
      await AsyncStorage.setItem(ID_KEY, id);
    }
    await anonRpc('usage_ping', { p_install: id, p_lang: prefs.lang, p_platform: platform(), p_version: APP_VERSION, p_workout: workout, p_account: account });
  } catch {} // статистика ніколи не заважає роботі
}

/** Раз на день: застосунок відкрили */
export async function pingOpen(account: boolean) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    if ((await AsyncStorage.getItem(DAY_KEY)) === today) return;
    await AsyncStorage.setItem(DAY_KEY, today);
  } catch {
    return;
  }
  send(false, account);
}

/** Тренування закінчено */
export const pingWorkout = (account: boolean) => { send(true, account); };

let reported = 0;
/** Збій екрана: надсилаємо лише текст помилки й версію, не більше трьох за запуск. Без записів і без імен */
export function reportError(e: unknown) {
  if (reported >= 3) return;
  reported += 1;
  (async () => {
    try {
      if (quiet() || (await statsOff())) return;
      const msg = (e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(0, 6).join('\n')}` : String(e)).slice(0, 900);
      await anonRpc('log_error', { p_message: msg, p_platform: platform(), p_version: APP_VERSION, p_lang: prefs.lang });
    } catch {}
  })();
}
