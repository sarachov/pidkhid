import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { tr } from '../i18n';

/**
 * Тонкий клієнт Supabase без сторонніх бібліотек: вхід (Auth) і таблиці (REST).
 * Сесія зберігається на пристрої й оновлюється сама.
 */

export const cloudConfigured = !!SUPABASE_URL && !!SUPABASE_ANON_KEY;

const KEY = 'pidkhid:auth:v1';
const base = SUPABASE_URL.replace(/\/$/, '');

export type CloudUser = { id: string; email?: string };
export type Session = { access_token: string; refresh_token: string; expires_at: number; user: CloudUser };

export class CloudError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

let session: Session | null = null;
let loaded = false;
const listeners = new Set<(s: Session | null) => void>();

export function onAuthChange(f: (s: Session | null) => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

async function setSession(s: Session | null) {
  session = s;
  try {
    if (s) await AsyncStorage.setItem(KEY, JSON.stringify(s));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // нема куди зберегти: вхід діятиме до закриття
  }
  listeners.forEach((f) => f(s));
}

export async function loadSession(): Promise<Session | null> {
  if (!loaded) {
    loaded = true;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s?.access_token && s?.refresh_token && s?.user?.id) session = s;
      }
    } catch {
      session = null;
    }
  }
  return session;
}

async function authPost(path: string, body: unknown, token?: string) {
  const res = await fetch(`${base}/auth/v1/${path}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new CloudError(res.status, j.msg || j.error_description || j.message || j.error || 'auth', j.error_code || j.code);
  return j;
}

function toSession(j: any): Session {
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    user: { id: j.user.id, email: j.user.email },
  };
}

/** Куди вести з листа: на сайт, з якого відкрили (у програмі на комп'ютері — на адресу за замовчуванням) */
function redirectQ() {
  try {
    const l = (globalThis as any).location;
    if (l && /^https?:$/.test(l.protocol) && !/localhost|127\.0\.0\.1/.test(l.hostname)) return `?redirect_to=${encodeURIComponent(l.origin + l.pathname)}`;
  } catch {
    // нема адреси
  }
  return '';
}

function decodeJwt(t: string): any {
  try {
    const b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(b.padEnd(b.length + ((4 - (b.length % 4)) % 4), '='))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Після переходу з листа (підтвердження пошти чи новий пароль) Supabase кладе вхід в адресу після #.
 * Забираємо його, входимо і чистимо адресу.
 */
let redirectOnce: Promise<{ type: string | null; error: string | null }> | null = null;
/** Повторні виклики отримують той самий результат: адресу з листа читаємо лише раз */
export function consumeAuthRedirect(): Promise<{ type: string | null; error: string | null }> {
  if (!redirectOnce) redirectOnce = consumeAuthRedirectNow();
  return redirectOnce;
}

async function consumeAuthRedirectNow(): Promise<{ type: string | null; error: string | null }> {
  const l = (globalThis as any).location;
  if (!l || !l.hash || l.hash.length < 2) return { type: null, error: null };
  const q = new URLSearchParams(l.hash.slice(1));
  const clean = () => {
    try { (globalThis as any).history?.replaceState(null, '', l.pathname + l.search); } catch { /* не вийшло */ }
  };
  if (q.get('error') || q.get('error_code')) {
    clean();
    const code = q.get('error_code') ?? '';
    return { type: q.get('type'), error: code.includes('expired') ? tr("Посилання з листа вже недійсне. Попроси новий лист.") : tr("Посилання з листа не спрацювало. Спробуй ще раз.") };
  }
  const at = q.get('access_token');
  const rt = q.get('refresh_token');
  if (!at || !rt) return { type: null, error: null };
  const p = decodeJwt(at);
  if (!p?.sub) return { type: null, error: null };
  loaded = true;
  await setSession({
    access_token: at,
    refresh_token: rt,
    expires_at: Number(q.get('expires_at')) || Math.floor(Date.now() / 1000) + (Number(q.get('expires_in')) || 3600),
    user: { id: p.sub, email: p.email },
  });
  clean();
  return { type: q.get('type'), error: null };
}

/** Лист «Забув пароль» */
export async function recover(email: string) {
  await authPost(`recover${redirectQ()}`, { email: email.trim() });
}

/** Новий пароль (після переходу з листа) */
export async function updatePassword(password: string) {
  const s = await fresh();
  if (!s) throw new CloudError(401, 'not_signed_in');
  const res = await fetch(`${base}/auth/v1/user`, {
    method: 'PUT',
    headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}` },
    body: JSON.stringify({ password }),
  });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new CloudError(res.status, j.msg || j.message || j.error || 'auth', j.error_code || j.code);
}

export async function signIn(email: string, password: string) {
  const j = await authPost('token?grant_type=password', { email: email.trim(), password });
  await setSession(toSession(j));
}

/** Повертає needsConfirm, якщо Supabase вимагає підтвердити пошту листом */
export async function signUp(email: string, password: string, name: string, role: 'athlete' | 'coach' = 'athlete'): Promise<{ needsConfirm: boolean }> {
  const j = await authPost(`signup${redirectQ()}`, { email: email.trim(), password, data: { display_name: name.trim(), role } });
  if (j.access_token) {
    await setSession(toSession(j));
    return { needsConfirm: false };
  }
  return { needsConfirm: true };
}

export async function signOut() {
  const s = session;
  await setSession(null);
  if (s) authPost('logout', {}, s.access_token).catch(() => {});
}

let refreshing: Promise<Session | null> | null = null;

/** Чинна сесія; за хвилину до кінця строку оновлює її */
async function fresh(): Promise<Session | null> {
  await loadSession();
  const s = session;
  if (!s) return null;
  if (s.expires_at * 1000 - Date.now() > 60_000) return s;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const j = await authPost('token?grant_type=refresh_token', { refresh_token: s.refresh_token });
        await setSession(toSession(j));
        return session;
      } catch (e) {
        // сервер відкинув вхід: виходимо; немає мережі: лишаємо сесію і пробуємо пізніше
        if (e instanceof CloudError && e.status >= 400 && e.status < 500 && e.status !== 429 && e.status !== 408) { // «забагато запитів» — не привід виходити з акаунта
          await setSession(null);
          return null;
        }
        throw e;
      } finally {
        refreshing = null;
      }
    })();
  }
  return refreshing;
}

export async function rest<T = unknown>(path: string, opts: { method?: string; body?: unknown; prefer?: string } = {}): Promise<T> {
  const s = await fresh();
  if (!s) throw new CloudError(401, 'not_signed_in');
  const res = await fetch(`${base}/rest/v1/${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${s.access_token}`,
      'Content-Type': 'application/json',
      ...(opts.prefer ? { Prefer: opts.prefer } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let j: any = null;
  try {
    j = text ? JSON.parse(text) : null;
  } catch {
    j = null;
  }
  if (!res.ok) throw new CloudError(res.status, j?.message || `rest ${res.status}`, j?.code);
  return j as T;
}

/** Виклик функції бази без входу в акаунт (анонімна статистика) */
export async function anonRpc(fn: string, args: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new CloudError(res.status, `rpc ${res.status}`);
}

// ───────────── Файлове сховище: фото прогресу лежать тут, а не в базі ─────────────
const BUCKET = 'photos';
async function storageCall(method: string, path: string, body?: Blob | Uint8Array, extra: Record<string, string> = {}): Promise<Response> {
  const s = await fresh();
  if (!s) throw new CloudError(401, 'not_signed_in');
  const res = await fetch(`${base}/storage/v1/object/${path}`, {
    method,
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${s.access_token}`, ...extra },
    body: body as BodyInit | undefined,
  });
  if (!res.ok) throw new CloudError(res.status, `storage ${res.status}`);
  return res;
}
/** Кладе картинку (data:…) у сховище за шляхом «користувач/фото» */
export async function storagePut(path: string, dataUri: string): Promise<void> {
  // розбираємо data:… самі: так працює однаково в браузері й на телефоні
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUri);
  if (!m) throw new CloudError(400, 'bad_image');
  const bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  await storageCall('POST', `${BUCKET}/${path}`, bytes, { 'Content-Type': m[1] || 'image/jpeg', 'x-upsert': 'true' });
}
/** Забирає картинку зі сховища як data:… — так вона живе на пристрої без інтернету */
export async function storageGet(path: string): Promise<string> {
  const blob = await (await storageCall('GET', `authenticated/${BUCKET}/${path}`)).blob();
  return await new Promise<string>((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => bad(new Error('read'));
    r.readAsDataURL(blob);
  });
}
export async function storageDel(path: string): Promise<void> {
  await storageCall('DELETE', `${BUCKET}/${path}`);
}

export const rpc = <T = unknown>(fn: string, args: Record<string, unknown> = {}) => rest<T>(`rpc/${fn}`, { method: 'POST', body: args });

/** Зрозуміле пояснення помилки */
export function explainCloud(e: unknown): string {
  if (e instanceof CloudError) {
    const m = `${e.code ?? ''} ${e.message}`.toLowerCase();
    if (m.includes('invalid_credentials') || m.includes('invalid login')) return tr("Невірна пошта або пароль.");
    if (m.includes('email_not_confirmed') || m.includes('not confirmed')) return tr("Спершу підтверди пошту: ми надіслали лист.");
    if (m.includes('user_already_exists') || m.includes('already registered')) return tr("Акаунт з такою поштою вже є. Увійди.");
    if (m.includes('weak_password') || m.includes('password should be')) return tr("Пароль закороткий: мінімум 6 символів.");
    if (m.includes('email_address_invalid') || m.includes('invalid format')) return tr("Перевір адресу пошти.");
    if (m.includes('over_email_send_rate_limit') || e.status === 429) return tr("Забагато спроб. Зачекай хвилину.");
    if (m.includes('email_address_not_authorized') || m.includes('sending confirmation') || m.includes('sending recovery') || m.includes('error sending')) return tr("Не вдалося надіслати лист. Спробуй пізніше або напиши розробнику.");
    if (m.includes('same_password') || m.includes('should be different')) return tr("Новий пароль має відрізнятися від старого.");
    if (m.includes('signup_disabled')) return tr("Реєстрація зараз вимкнена.");
    if (m.includes('coach_not_found')) return tr("Тренера з таким кодом не знайдено.");
    if (m.includes('coach_is_self')) return tr("Це твій власний код тренера.");
    if (m.includes('not_signed_in') || e.status === 401) return tr("Увійди в акаунт ще раз.");
    return tr("Сервер відповів помилкою {0}.", e.status);
  }
  return tr("Немає зв’язку з сервером. Записи збережені на пристрої.");
}
