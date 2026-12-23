// Усе, що на iPhone/Android робиться не так, як у браузері: сповіщення, вибір фото, файли, екран, відгук.
// У браузері й на Маку ці функції тихо нічого не роблять — там свої способи.
import { Platform, Vibration } from 'react-native';

export const isNative = Platform.OS === 'ios' || Platform.OS === 'android';

type NotifyResult = 'ok' | 'denied' | 'unsupported';
const N = (): typeof import('expo-notifications') | null => {
  if (!isNative) return null;
  try { return require('expo-notifications'); } catch { return null; }
};

let handlerSet = false;
/** Раз на старті: поки застосунок відкритий, сигнал кінця відпочинку даємо самі, а нагадування показуємо банером */
export function setupNotifications() {
  const n = N();
  if (!n || handlerSet) return;
  handlerSet = true;
  n.setNotificationHandler({
    handleNotification: async (x) => {
      const rest = x.request.content.data?.kind === 'rest';
      return { shouldShowBanner: !rest, shouldShowList: !rest, shouldPlaySound: !rest, shouldSetBadge: false };
    },
  });
  if (Platform.OS === 'android') {
    n.setNotificationChannelAsync('default', { name: 'Virtus', importance: n.AndroidImportance.HIGH }).catch(() => {});
  }
}

export async function notifyAllowed(): Promise<boolean> {
  const n = N();
  if (!n) return false;
  try { return (await n.getPermissionsAsync()).granted; } catch { return false; }
}

/** Просить дозвіл на сповіщення (системне вікно показується лише раз) */
export async function askNotifications(): Promise<NotifyResult> {
  const n = N();
  if (!n) return 'unsupported';
  try {
    let p = await n.getPermissionsAsync();
    if (!p.granted && p.canAskAgain !== false) p = await n.requestPermissionsAsync();
    return p.granted ? 'ok' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function notifyNow(title: string, body: string): Promise<NotifyResult> {
  const n = N();
  if (!n) return 'unsupported';
  const a = await askNotifications();
  if (a !== 'ok') return a;
  try {
    await n.scheduleNotificationAsync({ content: { title, body, sound: true }, trigger: null });
    return 'ok';
  } catch {
    return 'unsupported';
  }
}

const REMIND = 'virtus-remind-';
/** Замінює заплановані нагадування про тренування на нові. Порожній список — просто знімає старі */
export async function planReminders(list: { at: Date; title: string; body: string }[]) {
  const n = N();
  if (!n) return;
  try {
    for (let i = 0; i < 4; i++) await n.cancelScheduledNotificationAsync(REMIND + i).catch(() => {});
    if (!list.length || !(await notifyAllowed())) return;
    let i = 0;
    for (const r of list.slice(0, 4)) {
      if (r.at.getTime() <= Date.now() + 60_000) continue;
      await n.scheduleNotificationAsync({
        identifier: REMIND + i++,
        content: { title: r.title, body: r.body, sound: true, data: { kind: 'remind' } },
        trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: r.at },
      });
    }
  } catch {}
}

const REST = 'virtus-rest';
/** Кінець відпочинку: сповіщення спрацює, навіть якщо телефон заблоковано або відкрито інший застосунок */
export async function planRestEnd(endsAt: number | null, title: string, body: string) {
  const n = N();
  if (!n) return;
  try {
    await n.cancelScheduledNotificationAsync(REST).catch(() => {});
    if (endsAt === null || endsAt <= Date.now() + 1500 || !(await notifyAllowed())) return;
    await n.scheduleNotificationAsync({
      identifier: REST,
      content: { title, body, sound: true, data: { kind: 'rest' } },
      trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: new Date(endsAt) },
    });
  } catch {}
}

/** Легкий відгук пальцю: підхід відмічено, рекорд, кінець відпочинку */
export function haptic(kind: 'tap' | 'ok' | 'done' = 'tap') {
  if (!isNative) return;
  try {
    const H: typeof import('expo-haptics') = require('expo-haptics');
    if (kind === 'tap') void H.impactAsync(H.ImpactFeedbackStyle.Light);
    else if (kind === 'ok') void H.notificationAsync(H.NotificationFeedbackType.Success);
    else {
      void H.notificationAsync(H.NotificationFeedbackType.Success);
      Vibration.vibrate([0, 250, 120, 250]);
    }
  } catch {}
}

const AWAKE = 'virtus-workout';
/** Не гасити екран, поки триває тренування. Повертає функцію, що знімає заборону */
export function keepScreenOn(): () => void {
  if (!isNative) return () => {};
  try {
    const K: typeof import('expo-keep-awake') = require('expo-keep-awake');
    K.activateKeepAwakeAsync(AWAKE).catch(() => {});
    return () => { K.deactivateKeepAwake(AWAKE).catch(() => {}); };
  } catch {
    return () => {};
  }
}

/** Фото з галереї телефона: square — квадрат по центру (аватар), інакше довша сторона до side. Повертає data:… */
export async function pickPhotoNative(side: number, square: boolean): Promise<string | null> {
  if (!isNative) return null;
  try {
    const P: typeof import('expo-image-picker') = require('expo-image-picker');
    const M: typeof import('expo-image-manipulator') = require('expo-image-manipulator');
    const r = await P.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: square, aspect: square ? [1, 1] : undefined, quality: 1 });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return null;
    const w = a.width || side;
    const h = a.height || side;
    const actions: import('expo-image-manipulator').Action[] = [];
    if (square) {
      const s = Math.min(w, h);
      if (w !== h) actions.push({ crop: { originX: Math.round((w - s) / 2), originY: Math.round((h - s) / 2), width: s, height: s } });
      actions.push({ resize: { width: side, height: side } });
    } else if (Math.max(w, h) > side) {
      actions.push(w >= h ? { resize: { width: side } } : { resize: { height: side } });
    }
    const out = await M.manipulateAsync(a.uri, actions, { compress: square ? 0.82 : 0.78, format: M.SaveFormat.JPEG, base64: true });
    return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
  } catch {
    return null;
  }
}

/** Зберегти текстовий файл: відкриває системне «Поділитися» (Файли, пошта, месенджер) */
export async function shareTextFile(text: string, name: string, mime: string): Promise<boolean> {
  if (!isNative) return false;
  try {
    const F: typeof import('expo-file-system') = require('expo-file-system');
    const S: typeof import('expo-sharing') = require('expo-sharing');
    const f = new F.File(F.Paths.cache, name);
    if (f.exists) f.delete();
    f.create();
    f.write(text);
    if (!(await S.isAvailableAsync())) return false;
    await S.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
    return true;
  } catch {
    return false;
  }
}

/** Вибрати файл копії з телефона й прочитати його текст */
export async function pickTextFile(): Promise<string | null> {
  if (!isNative) return null;
  try {
    const D: typeof import('expo-document-picker') = require('expo-document-picker');
    const F: typeof import('expo-file-system') = require('expo-file-system');
    const r = await D.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets?.[0];
    if (!a) return null;
    return await new F.File(a.uri).text();
  } catch {
    return null;
  }
}

export async function copyText(text: string): Promise<boolean> {
  if (!isNative) return false;
  try {
    const C: typeof import('expo-clipboard') = require('expo-clipboard');
    await C.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
