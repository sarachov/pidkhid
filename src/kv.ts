// Дрібні налаштування пристрою (мова, улюблені, цілі, нагадування).
// У браузері й на Маку — сховище браузера, як і було. На телефоні — AsyncStorage:
// читаємо раз на старті в пам'ять, далі беремо звідти одразу, а пишемо у фоні.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEYS = ['virtus-notify-asked', 'forma-prefs', 'forma-fav', 'forma-goals', 'forma-remind-dismiss', 'forma-remind-sent', 'virtus-coach-notes', 'forma-backup-at', 'virtus-coach-seen', 'virtus-muted-muscles', 'virtus-sm-day'];
const web = Platform.OS === 'web';
const mem = new Map<string, string>();
const ls = (): any => { try { return (globalThis as any).localStorage ?? null; } catch { return null; } };
const ready = new Set<() => void>();
let loaded = web;

export const kv = {
  get(k: string): string | null {
    if (web) { try { return ls()?.getItem(k) ?? null; } catch { return null; } }
    return mem.get(k) ?? null;
  },
  set(k: string, v: string) {
    if (web) { try { ls()?.setItem(k, v); } catch { /* сховища нема: діє до перезапуску */ } return; }
    mem.set(k, v);
    AsyncStorage.setItem(k, v).catch(() => {});
  },
};

/** Виклич, коли збережене з телефона вже в пам'яті (у браузері — одразу) */
export function onKvReady(f: () => void) { if (loaded) f(); else ready.add(f); }

/** Раз на старті застосунку, до першого екрана */
export async function kvLoad(): Promise<void> {
  if (loaded) return;
  try {
    const rows = await AsyncStorage.multiGet(KEYS);
    for (const [k, v] of rows) if (v != null) mem.set(k, v);
  } catch { /* читатимемо як порожнє */ }
  loaded = true;
  ready.forEach((f) => f());
  ready.clear();
}
