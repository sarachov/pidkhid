import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { DayTemplate, isProgram } from '../data/templates';
import { Data, migrate, useStore } from '../store';
import { mergeData } from '../sync';
import { toDateKey, addDays } from '../utils';
import {
  CloudError, CloudUser, cloudConfigured, consumeAuthRedirect, explainCloud, loadSession, onAuthChange, recover, rest, rpc,
  signIn as apiSignIn, signOut as apiSignOut, signUp as apiSignUp, storageDel, storageGet, storagePut, updatePassword,
} from './api';
import { setProUntil } from '../pro';
import { tr } from '../i18n';

/**
 * Акаунт і хмара: вхід, синхронізація записів із Supabase, тренер і учні, програма та коментарі.
 * Без входу застосунок працює як раніше, лише на пристрої.
 */

export type Profile = { id: string; email: string | null; display_name: string; is_coach: boolean; coach_code: string | null; avatar?: string | null };
/** Учень без акаунта: тренер сам веде його записи */
export type Client = { id: string; name: string; avatar: string | null; note: string | null; data: Data | null; updated_at: string; invite_code: string | null; claimed_by: string | null };
export type Comment = { id: string; athlete_id: string; author_id: string; day: string; exercise_id: string | null; body: string; created_at: string };
export type AthleteInfo = { profile: Profile; data: Data | null; updatedAt: number };

export type CloudStatus =
  | { state: 'off' }
  | { state: 'syncing'; at?: number }
  | { state: 'ok'; at: number }
  | { state: 'error'; message: string };

type Api = {
  configured: boolean;
  /** Сесію вже прочитано з пристрою */
  ready: boolean;
  user: CloudUser | null;
  profile: Profile | null;
  /** Мій тренер, якщо підключений */
  coach: Profile | null;
  status: CloudStatus;
  /** Свіжі коментарі тренера мені (14 днів) */
  coachNotes: Comment[];
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string, name: string, role?: 'athlete' | 'coach') => Promise<{ error: string | null; needsConfirm: boolean }>;
  signOut: () => Promise<void>;
  /** Видалити акаунт і все на сервері; wipeDevice — ще й стерти записи з цього пристрою */
  deleteAccount: (wipeDevice: boolean) => Promise<string | null>;
  /** Лист для нового пароля */
  resetPassword: (email: string) => Promise<string | null>;
  /** Прийшов з листа «новий пароль»: треба його задати */
  recovery: boolean;
  setNewPassword: (password: string) => Promise<string | null>;
  /** Повідомлення після переходу з листа */
  authNotice: { text: string; ok: boolean } | null;
  clearNotice: () => void;
  setName: (name: string) => Promise<string | null>;
  /** Фото профілю (data:image/jpeg…); null прибирає */
  setAvatar: (img: string | null) => Promise<string | null>;
  // учні без акаунта
  listClients: () => Promise<Client[]>;
  addClient: (name: string, avatar?: string | null) => Promise<{ error: string | null; client?: Client }>;
  updateClient: (id: string, patch: { name?: string; avatar?: string | null; note?: string | null; data?: Data }) => Promise<string | null>;
  deleteClient: (id: string) => Promise<string | null>;
  syncNow: () => Promise<void>;
  becomeCoach: () => Promise<string | null>;
  stopCoach: () => Promise<string | null>;
  joinCoach: (code: string) => Promise<string | null>;
  leaveCoach: () => Promise<string | null>;
  // тренер
  listAthletes: () => Promise<AthleteInfo[]>;
  getAthlete: (id: string) => Promise<AthleteInfo | null>;
  removeAthlete: (id: string) => Promise<string | null>;
  getProgram: (athleteId: string) => Promise<DayTemplate[] | null>;
  saveProgram: (athleteId: string, days: DayTemplate[] | null) => Promise<string | null>;
  // коментарі
  listComments: (athleteId: string, day?: string) => Promise<Comment[]>;
  addComment: (athleteId: string, day: string, body: string) => Promise<string | null>;
  deleteComment: (id: string) => Promise<string | null>;
  /** Ім'я автора коментаря для показу */
  nameOf: (userId: string) => string;
};

const Ctx = createContext<Api | null>(null);
const syncedKey = (uid: string) => `pidkhid:cloud:synced:${uid}`;
const hasContent = (d: Data) => d.sessions.length + d.workouts.length + d.bodyweight.length + d.customExercises.length + (d.activities?.length ?? 0) > 0;
const PROFILE_COLS = 'id,email,display_name,is_coach,coach_code,avatar';
/** Так у базі позначено фото, що лежить файлом у сховищі: далі йде шлях */
const STORED = 'storage:';
const inList = (ids: string[]) => `(${ids.map((x) => encodeURIComponent(x)).join(',')})`;

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const { ready: storeReady, getData, applyRemote, updatedAt, program, setProgram, resetAll } = useStore();
  const [ready, setReady] = useState(!cloudConfigured);
  const [user, setUser] = useState<CloudUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [coach, setCoach] = useState<Profile | null>(null);
  const [status, setStatus] = useState<CloudStatus>({ state: 'off' });
  const [coachNotes, setCoachNotes] = useState<Comment[]>([]);
  const [recovery, setRecovery] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const names = useRef(new Map<string, string>());
  const syncedAt = useRef(0);
  const busy = useRef(false);
  const again = useRef(false);
  const userRef = useRef<CloudUser | null>(null);
  userRef.current = user;
  const programRef = useRef(program);
  programRef.current = program;

  const remember = (p: Profile) => names.current.set(p.id, p.display_name || p.email || tr("Без імені"));

  useEffect(() => {
    if (!cloudConfigured) return;
    let alive = true;
    consumeAuthRedirect()
      .catch(() => ({ type: null, error: null }))
      .then((r) => {
        if (r.error) setAuthNotice({ text: r.error, ok: false });
        else if (r.type === 'recovery') setRecovery(true);
        else if (r.type === 'signup' || r.type === 'email' || r.type === 'magiclink') setAuthNotice({ text: tr("Пошту підтверджено. Ти в акаунті."), ok: true });
        return loadSession();
      })
      .then(async (s) => {
      if (!alive) return;
      if (s) {
        try {
          syncedAt.current = Number(await AsyncStorage.getItem(syncedKey(s.user.id))) || 0;
        } catch {
          syncedAt.current = 0;
        }
        setUser(s.user);
      }
      setReady(true);
    });
    const off = onAuthChange((s) => {
      if (!s) {
        setUser(null);
        setProfile(null);
        setCoach(null);
        setCoachNotes([]);
        setStatus({ state: 'off' });
      } else if (s.user.id !== userRef.current?.id) {
        setUser(s.user);
      }
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const loadProfile = useCallback(async (uid: string) => {
    const [me] = await rest<Profile[]>(`profiles?id=eq.${uid}&select=${PROFILE_COLS}`);
    if (me) {
      setProfile(me);
      remember(me);
    }
    const links = await rest<{ coach_id: string }[]>(`coach_links?athlete_id=eq.${uid}&select=coach_id`);
    if (links[0]) {
      const [c] = await rest<Profile[]>(`profiles?id=eq.${links[0].coach_id}&select=${PROFILE_COLS}`);
      setCoach(c ?? null);
      if (c) remember(c);
    } else {
      setCoach(null);
    }
    // Pro: до коли оплачено. Таблиці може ще не бути — тоді нічого не міняємо
    rest<{ valid_until: string }[]>(`entitlements?user_id=eq.${uid}&select=valid_until`)
      .then((e) => setProUntil(e[0] ? Date.parse(e[0].valid_until) || 0 : 0))
      .catch(() => {});
    return { me, hasCoach: !!links[0] };
  }, []);

  /** Фото прогресу: докачуємо лише нові, вивантажуємо лише свої нові, видалені прибираємо */
  const syncPhotos = useCallback(async (uid: string) => {
    let remote: { id: string; day: string }[];
    try {
      remote = await rest<{ id: string; day: string }[]>(`photos?user_id=eq.${uid}&select=id,day`);
    } catch (e) {
      if (e instanceof CloudError && (e.status === 404 || e.code === 'PGRST205' || e.code === '42P01')) return; // таблиці ще нема
      throw e;
    }
    const d = getData();
    const local = d.photos ?? [];
    const deleted = new Set(d.photosDeleted ?? []);
    const rIds = new Set(remote.map((r) => r.id));
    const lIds = new Set(local.map((p) => p.id));
    const del = remote.filter((r) => deleted.has(r.id)).map((r) => r.id);
    if (del.length) {
      await rest(`photos?id=in.${inList(del)}`, { method: 'DELETE' });
      for (const id of del) storageDel(`${uid}/${id}`).catch(() => {}); // файла може й не бути: старі фото лежали в базі
    }
    const row = (p: { id: string; date: string }, uri: string) =>
      rest('photos', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=minimal', body: { id: p.id, user_id: uid, day: p.date, uri } });
    // нове фото йде файлом у сховище, у базі лишається тільки адреса; нема сховища — як раніше, картинкою в базу
    let store = true;
    const put = async (p: { id: string; date: string; uri: string }): Promise<boolean> => {
      if (!store || !p.uri.startsWith('data:')) return false;
      try {
        await storagePut(`${uid}/${p.id}`, p.uri);
        return true;
      } catch {
        store = false;
        return false;
      }
    };
    for (const p of local) {
      if (!rIds.has(p.id)) await row(p, (await put(p)) ? `${STORED}${uid}/${p.id}` : p.uri);
    }
    // старі фото, що лежать картинкою в базі, потроху переносимо у сховище (по три за раз)
    if (store) {
      try {
        const old = await rest<{ id: string }[]>(`photos?user_id=eq.${uid}&uri=like.data:*&select=id&limit=3`);
        for (const o of old) {
          const p = local.find((x) => x.id === o.id);
          if (!p || deleted.has(o.id) || !(await put(p))) continue;
          await rest(`photos?id=eq.${o.id}`, { method: 'DELETE' });
          await row(p, `${STORED}${uid}/${p.id}`);
        }
      } catch {}
    }
    const need = remote.filter((r) => !lIds.has(r.id) && !deleted.has(r.id)).map((r) => r.id);
    if (need.length) {
      const rows = await rest<{ id: string; day: string; uri: string }[]>(`photos?id=in.${inList(need)}&select=id,day,uri`);
      const got: { id: string; date: string; uri: string }[] = [];
      for (const r of rows) {
        try {
          got.push({ id: r.id, date: r.day, uri: r.uri.startsWith(STORED) ? await storageGet(r.uri.slice(STORED.length)) : r.uri });
        } catch {} // не скачалось зараз: спробуємо наступного разу
      }
      const cur = getData();
      const have = new Set((cur.photos ?? []).map((p) => p.id));
      const add = got.filter((r) => !have.has(r.id));
      if (add.length) applyRemote({ ...cur, photos: [...(cur.photos ?? []), ...add] });
    }
  }, [getData, applyRemote]);

  /** Записи: та сама логіка, що з GitHub (нічого не губимо, при конфлікті зливаємо) */
  const run = useCallback(async (): Promise<void> => {
    const u = userRef.current;
    if (!u) return;
    if (busy.current) {
      again.current = true;
      return;
    }
    busy.current = true;
    setStatus((s) => ({ state: 'syncing', at: s.state === 'ok' ? s.at : undefined }));
    try {
      const { hasCoach } = await loadProfile(u.id);
      const local = getData();
      // спершу лише час останньої зміни: самі записи тягнемо, тільки коли на сервері є щось нове
      const meta = await rest<{ updated_at: number }[]>(`athlete_data?user_id=eq.${u.id}&select=updated_at`);
      const exists = !!meta[0];
      const lu = local.updatedAt ?? 0;
      const localChanged = lu > syncedAt.current;
      const remoteNewer = exists && (meta[0].updated_at ?? 0) > syncedAt.current;
      let remote: Data | null = null;
      if (exists && (remoteNewer || !hasContent(local))) {
        const rows = await rest<{ data: any; updated_at: number }[]>(`athlete_data?user_id=eq.${u.id}&select=data,updated_at`);
        remote = rows[0] ? migrate(rows[0].data) : null;
      } else if (exists) {
        remote = local; // на сервері те саме, що вже маємо
      }
      if (remote && remote !== local) remote = { ...remote, photos: mergeData(local, remote).photos };
      const ru = remote?.updatedAt ?? 0;
      const remoteChanged = !!remote && remote !== local && ru > syncedAt.current;
      let result: Data = local;
      let push = false;
      if (!remote) push = hasContent(local) || localChanged;
      else if (!localChanged && !hasContent(local) && hasContent(remote)) result = remote;
      else if (!remoteChanged && hasContent(local) && !hasContent(remote)) push = true;
      else if (remoteChanged && !localChanged) result = remote;
      else if (remoteChanged && localChanged) {
        result = mergeData(local, remote);
        push = true;
      } else if (localChanged) push = true;

      if (result !== local) applyRemote(result);
      if (push) {
        // фото йдуть окремою таблицею, у загальних записах їх не тримаємо
        const { photos: _p, ...lean } = result;
        await rest('athlete_data', {
          method: 'POST',
          prefer: 'resolution=merge-duplicates,return=minimal',
          body: { user_id: u.id, data: lean, updated_at: result.updatedAt ?? Date.now() },
        });
      }
      await syncPhotos(u.id).catch(() => {});
      syncedAt.current = result.updatedAt ?? Date.now();
      AsyncStorage.setItem(syncedKey(u.id), String(syncedAt.current)).catch(() => {});

      // програма від тренера
      const prog = await rest<{ days: unknown }[]>(`programs?athlete_id=eq.${u.id}&select=days`);
      // Програма діє, лише поки є тренер: після розриву зв'язку рядок на сервері може лишитись
      const days = hasCoach && prog[0] && isProgram(prog[0].days) ? (prog[0].days as DayTemplate[]) : null;
      const cur = programRef.current ?? null;
      // Власну програму не чіпаємо: прибираємо лише ту, що колись прийшла від тренера
      const coachKey = `nextset:coachProgram:${u.id}`;
      const given = await AsyncStorage.getItem(coachKey).catch(() => null);
      if (days) {
        // Ставимо тільки нову версію від тренера; свої правки поверх тієї самої версії лишаються
        const fresh = JSON.stringify(days);
        if (fresh !== given) {
          if (fresh !== JSON.stringify(cur)) setProgram(days);
          AsyncStorage.setItem(coachKey, fresh).catch(() => {});
        }
      } else if (given) {
        if (cur && JSON.stringify(cur) === given) setProgram(null);
        AsyncStorage.removeItem(coachKey).catch(() => {});
      }

      // свіжі коментарі тренера
      if (hasCoach) {
        const since = toDateKey(addDays(new Date(), -14));
        const notes = await rest<Comment[]>(
          `comments?athlete_id=eq.${u.id}&author_id=neq.${u.id}&day=gte.${since}&select=*&order=created_at.desc&limit=3`,
        );
        setCoachNotes(notes);
      } else {
        setCoachNotes([]);
      }
      setStatus({ state: 'ok', at: Date.now() });
    } catch (e) {
      setStatus({ state: 'error', message: explainCloud(e) });
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        setTimeout(() => void run(), 300);
      }
    }
  }, [getData, applyRemote, loadProfile, setProgram, syncPhotos]);

  // після входу й при запуску
  useEffect(() => {
    if (storeReady && user) void run();
  }, [storeReady, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // коли повертаєшся в програму
  useEffect(() => {
    if (Platform.OS !== 'web') {
      if (!user) return;
      // на телефоні: щойно застосунок знову на екрані
      const sub = AppState.addEventListener('change', (st) => { if (st === 'active') void run(); });
      return () => sub.remove();
    }
    if (typeof document === 'undefined' || !user) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [run, user]);

  // після змін, з паузою
  useEffect(() => {
    if (!storeReady || !user || updatedAt <= syncedAt.current) return;
    const t = setTimeout(() => void run(), 3000);
    return () => clearTimeout(t);
  }, [updatedAt, storeReady, user, run]);

  const attempt = async (f: () => Promise<unknown>): Promise<string | null> => {
    try {
      await f();
      return null;
    } catch (e) {
      return explainCloud(e);
    }
  };

  const signIn = useCallback(async (email: string, password: string) => {
    syncedAt.current = 0;
    return attempt(() => apiSignIn(email, password));
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string, role: 'athlete' | 'coach' = 'athlete') => {
    syncedAt.current = 0;
    try {
      const r = await apiSignUp(email, password, name, role);
      return { error: null, needsConfirm: r.needsConfirm };
    } catch (e) {
      return { error: explainCloud(e), needsConfirm: false };
    }
  }, []);

  const signOut = useCallback(async () => {
    setRecovery(false);
    await apiSignOut();
  }, []);

  const value = useMemo<Api>(() => {
    const me = () => {
      const u = userRef.current;
      if (!u) throw new CloudError(401, 'not_signed_in');
      return u.id;
    };
    return {
      configured: cloudConfigured,
      ready,
      user,
      profile,
      coach,
      status,
      coachNotes,
      signIn,
      signUp,
      signOut,
      recovery,
      authNotice,
      clearNotice: () => setAuthNotice(null),
      resetPassword: (email) => attempt(() => recover(email)),
      deleteAccount: (wipeDevice) =>
        attempt(async () => {
          const uid = me();
          // файли фото не зникають разом з акаунтом самі: прибираємо їх першими
          try {
            const files = await rest<{ uri: string }[]>(`photos?user_id=eq.${uid}&uri=like.${STORED}*&select=uri`);
            for (const f of files) await storageDel(f.uri.slice(STORED.length)).catch(() => {});
          } catch {}
          await rpc('delete_my_account');
          AsyncStorage.removeItem(syncedKey(uid)).catch(() => {});
          syncedAt.current = 0;
          await apiSignOut();
          if (wipeDevice) resetAll();
        }),
      setNewPassword: (password) =>
        attempt(async () => {
          await updatePassword(password);
          setRecovery(false);
          setAuthNotice({ text: tr("Пароль змінено."), ok: true });
        }),
      syncNow: run,
      setName: (name) =>
        attempt(async () => {
          await rpc('set_display_name', { name });
          await loadProfile(me());
        }),
      setAvatar: (img) =>
        attempt(async () => {
          await rpc('set_avatar', { img });
          await loadProfile(me());
        }),
      listClients: async () => {
        const rows = await rest<Client[]>(`clients?coach_id=eq.${me()}&claimed_by=is.null&select=*&order=created_at.asc`);
        return rows.map((r) => ({ ...r, data: r.data ? migrate(r.data) : null }));
      },
      addClient: async (name, avatar) => {
        try {
          const rows = await rest<Client[]>('clients', { method: 'POST', prefer: 'return=representation', body: { name: name.trim(), avatar: avatar ?? null } });
          return { error: null, client: rows[0] };
        } catch (e) {
          return { error: explainCloud(e) };
        }
      },
      updateClient: (id, patch) =>
        attempt(() => rest(`clients?id=eq.${id}`, { method: 'PATCH', prefer: 'return=minimal', body: { ...patch, updated_at: new Date().toISOString() } })),
      deleteClient: (id) => attempt(() => rest(`clients?id=eq.${id}`, { method: 'DELETE' })),
      becomeCoach: () =>
        attempt(async () => {
          await rpc('become_coach');
          await loadProfile(me());
        }),
      stopCoach: () =>
        attempt(async () => {
          await rpc('stop_coach');
          await loadProfile(me());
        }),
      joinCoach: (code) =>
        attempt(async () => {
          // код учня, якого тренер вів сам: його записи переходять у мій застосунок
          const claimed = await rpc<{ name: string; data: unknown } | null>('claim_client', { code });
          if (claimed) {
            if (claimed.data) {
              const theirs = migrate(claimed.data);
              applyRemote({ ...mergeData(getData(), { ...theirs, program: null }), updatedAt: Date.now() });
            }
          } else {
            await rpc('join_coach', { code });
          }
          await loadProfile(me());
          await run();
        }),
      leaveCoach: () =>
        attempt(async () => {
          await rest(`coach_links?athlete_id=eq.${me()}`, { method: 'DELETE' });
          await run();
        }),
      listAthletes: async () => {
        const links = await rest<{ athlete_id: string }[]>(`coach_links?coach_id=eq.${me()}&select=athlete_id&order=created_at.asc`);
        const ids = links.map((l) => l.athlete_id);
        if (!ids.length) return [];
        const [profiles, datas] = await Promise.all([
          rest<Profile[]>(`profiles?id=in.${inList(ids)}&select=${PROFILE_COLS}`),
          rest<{ user_id: string; data: any; updated_at: number }[]>(`athlete_data?user_id=in.${inList(ids)}&select=user_id,data,updated_at`),
        ]);
        profiles.forEach(remember);
        return ids
          .map((id) => {
            const p = profiles.find((x) => x.id === id);
            const d = datas.find((x) => x.user_id === id);
            return p ? { profile: p, data: d ? migrate(d.data) : null, updatedAt: d?.updated_at ?? 0 } : null;
          })
          .filter((x): x is AthleteInfo => !!x);
      },
      getAthlete: async (id) => {
        const [[p], rows] = await Promise.all([
          rest<Profile[]>(`profiles?id=eq.${id}&select=${PROFILE_COLS}`),
          rest<{ data: any; updated_at: number }[]>(`athlete_data?user_id=eq.${id}&select=data,updated_at`),
        ]);
        if (!p) return null;
        remember(p);
        return { profile: p, data: rows[0] ? migrate(rows[0].data) : null, updatedAt: rows[0]?.updated_at ?? 0 };
      },
      removeAthlete: (id) => attempt(() => rest(`coach_links?coach_id=eq.${me()}&athlete_id=eq.${id}`, { method: 'DELETE' })),
      getProgram: async (athleteId) => {
        const rows = await rest<{ days: unknown }[]>(`programs?athlete_id=eq.${athleteId}&select=days`);
        return rows[0] && isProgram(rows[0].days) ? (rows[0].days as DayTemplate[]) : null;
      },
      saveProgram: (athleteId, days) =>
        attempt(() =>
          days
            ? rest('programs', {
                method: 'POST',
                prefer: 'resolution=merge-duplicates,return=minimal',
                body: { athlete_id: athleteId, coach_id: me(), days, updated_at: new Date().toISOString() },
              })
            : rest(`programs?athlete_id=eq.${athleteId}`, { method: 'DELETE' }),
        ),
      listComments: (athleteId, day) =>
        rest<Comment[]>(`comments?athlete_id=eq.${athleteId}${day ? `&day=eq.${day}` : ''}&select=*&order=created_at.asc`),
      addComment: (athleteId, day, body) =>
        attempt(() => rest('comments', { method: 'POST', prefer: 'return=minimal', body: { athlete_id: athleteId, author_id: me(), day, body: body.trim() } })),
      deleteComment: (id) => attempt(() => rest(`comments?id=eq.${id}`, { method: 'DELETE' })),
      nameOf: (id) => (id === userRef.current?.id ? tr("Ти") : names.current.get(id) ?? tr("Тренер")),
    };
  }, [ready, user, profile, coach, status, coachNotes, signIn, signUp, signOut, run, loadProfile, recovery, authNotice]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccount(): Api {
  const a = useContext(Ctx);
  if (!a) throw new Error(tr("useAccount поза AccountProvider"));
  return a;
}
