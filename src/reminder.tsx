import { askNotifications, isNative, notifyNow, planReminders } from './native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tap } from './components/ui';
import { Grad } from './components/Glow';
import { dayFull, dayMini, dayTag, dayTemplates, templateById } from './data/templates';
import { useStore, Workout } from './store';
import { alpha, colors, fonts } from './theme';
import { fromDateKey, toDateKey } from './utils';
import { pluralTr, tr } from './i18n';
import { kv } from './kv';

const DISMISS = 'forma-remind-dismiss';
const SENT = 'forma-remind-sent';

const ls = {
  get: (k: string) => kv.get(k),
  set: (k: string, v: string) => kv.set(k, v),
};

/** Скільки днів минуло від останнього тренування з записами (null, якщо тренувань ще не було) */
export function daysSinceLast(workouts: Workout[], trained: Set<string>, today = toDateKey()): number | null {
  const last = workouts.filter((w) => trained.has(w.date) && w.date < today).map((w) => w.date).sort().pop();
  if (!last) return null;
  return Math.round((fromDateKey(today).getTime() - fromDateKey(last).getTime()) / 86400000);
}

/** Який день програми наступний за колом */
export function nextTemplate(workouts: Workout[], today = toDateKey()) {
  const prevMain = workouts.filter((w) => w.date < today && w.typeId !== 'free').sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const order = dayTemplates.map((t) => t.id);
  const id = prevMain ? order[(order.indexOf(prevMain.typeId) + 1) % order.length] : order[0];
  return templateById(id);
}

export function reminderText(dayName: string, days: number) {
  return {
    title: tr("Сьогодні {0}", dayName),
    body: tr("Ти не тренувався {0} {1}. Почнемо?", days, pluralTr(days, 'день', 'дні', 'днів')),
  };
}

/** Чи треба нагадати сьогодні і що саме */
export function useReminder() {
  const { workouts, sessions, settings } = useStore();
  const today = toDateKey();
  const trained = new Set(sessions.map((s) => s.date));
  const days = daysSinceLast(workouts, trained, today);
  const t = nextTemplate(workouts, today);
  const due = days !== null && !trained.has(today) && days >= (settings.remindAfter ?? 2);
  return { due, days: days ?? 0, t, today };
}

/** Системне сповіщення: на комп'ютері й у браузері, поки Virtus відкритий або згорнута */
export async function notify(title: string, body: string): Promise<'ok' | 'denied' | 'unsupported'> {
  if (isNative) return notifyNow(title, body);
  const N = (globalThis as any).Notification;
  if (!N) return 'unsupported';
  let perm = N.permission;
  if (perm === 'default') perm = await N.requestPermission();
  if (perm !== 'granted') return 'denied';
  const opts = { body, icon: 'icon-192.png', tag: 'forma-remind' };
  try {
    const reg = await (navigator as any).serviceWorker?.getRegistration?.();
    if (reg?.showNotification) { await reg.showNotification(title, opts); return 'ok'; }
  } catch { /* спробуємо звичайним способом */ }
  try { new N(title, opts); return 'ok'; } catch { return 'unsupported'; }
}

/** Раз на хвилину перевіряє, чи настав час нагадати (якщо нагадування увімкнені) */
export function ReminderLoop() {
  const { settings, setSettings, workouts, sessions } = useStore();
  const r = useReminder();
  const lastDay = sessions.reduce((m, s) => (s.date > m ? s.date : m), '');
  // На телефоні нагадування ставимо в розклад системи: вони приходять, навіть коли Virtus закритий
  useEffect(() => {
    if (!isNative) return;
    if (!settings.remind) { void planReminders([]); return; }
    const hour = settings.remindHour ?? 18;
    const after = settings.remindAfter ?? 2;
    const at = (base: Date, plus: number) => { const d = new Date(base); d.setDate(d.getDate() + plus); d.setHours(hour, 0, 0, 0); return d; };
    const now = new Date();
    const list: { at: Date; title: string; body: string }[] = [];
    if (!lastDay) {
      // ще жодного тренування: два м'які запрошення почати
      const x = { title: tr("Перше тренування чекає"), body: tr("Відкрий Virtus і запиши перший підхід: це хвилина.") };
      list.push({ at: at(now, 1), ...x }, { at: at(now, 3), ...x });
    } else {
      const base = fromDateKey(lastDay);
      const name = dayFull(nextTemplate(workouts, '9999-12-31'));
      for (const k of [after, after + 2, after + 5]) {
        const d = at(base, k);
        if (d.getTime() > now.getTime()) list.push({ at: d, ...reminderText(name, k) });
      }
      if (!list.length) {
        // пауза вже довга: одне нагадування найближчим вечором і ще одне за три дні
        const gone = Math.max(1, Math.round((fromDateKey(toDateKey()).getTime() - base.getTime()) / 86400000));
        const first = at(now, 0).getTime() > now.getTime() ? 0 : 1;
        list.push({ at: at(now, first), ...reminderText(name, gone + first) }, { at: at(now, first + 3), ...reminderText(name, gone + first + 3) });
      }
    }
    void planReminders(list);
  }, [settings.remind, settings.remindHour, settings.remindAfter, lastDay, workouts.length]);
  // після першого записаного тренування один раз питаємо дозвіл на сповіщення
  useEffect(() => {
    if (!isNative || settings.remind || !lastDay || ls.get('virtus-notify-asked')) return;
    ls.set('virtus-notify-asked', '1');
    void askNotifications().then((a) => setSettings({ remind: a === 'ok' }));
  }, [lastDay, settings.remind]);
  useEffect(() => {
    if (isNative || !settings.remind) return;
    const tick = () => {
      const now = new Date();
      if (!r.due || now.getHours() < (settings.remindHour ?? 18) || ls.get(SENT) === r.today) return;
      ls.set(SENT, r.today);
      const x = reminderText(dayFull(r.t), r.days);
      void notify(x.title, x.body);
    };
    tick();
    const id = setInterval(tick, 60000);
    return () => clearInterval(id);
  }, [settings.remind, settings.remindHour, r.due, r.today, r.days, r.t.id]);
  return null;
}

/** Картка-нагадування на головній. example: показати навіть без причини (для налаштувань) */
export function ReminderCard({ onStart, example }: { onStart?: (typeId: string) => void; example?: boolean }) {
  const r = useReminder();
  const [hidden, setHidden] = useState(() => ls.get(DISMISS) === r.today);
  if (!example && (!r.due || hidden)) return null;
  const t = example ? dayTemplates[1] ?? r.t : r.t;
  const days = example ? 3 : r.days;
  return (
    <View style={[s.card, { borderColor: alpha(t.color, 0.35) }]}>
      <Grad colors={[alpha(t.color, 0.2), alpha(t.color, 0.02)]} angle="right" style={StyleSheet.absoluteFill} />
      {example ? <Text style={s.example}>{tr("Так виглядатиме нагадування")}</Text> : null}
      <Text style={[s.kicker, { color: t.color }]}>{tr("Сьогодні {0}", dayTag(t))}</Text>
      <Text style={s.title}>{t.name}</Text>
      <Text style={s.body}>{tr("Ти не тренувався {0} {1}. Почнемо?", days, pluralTr(days, 'день', 'дні', 'днів'))}</Text>
      {!example && onStart ? (
        <View style={s.row}>
          <Tap onPress={() => onStart(t.id)} style={[s.btn, { backgroundColor: t.color }]} accessibilityRole="button">
            <Text style={s.btnText}>{tr("Почати")}</Text>
          </Tap>
          <Tap onPress={() => { ls.set(DISMISS, r.today); setHidden(true); }} style={s.later} accessibilityRole="button">
            <Text style={s.laterText}>{tr("Пізніше")}</Text>
          </Tap>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 20, overflow: 'hidden', backgroundColor: colors.surface },
  example: { color: colors.faint, fontSize: 12, fontWeight: '700', marginBottom: 10 },
  kicker: { fontSize: 14, fontWeight: '800' },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, lineHeight: 28, letterSpacing: -0.7, marginTop: 4 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 21, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  btn: { height: 46, paddingHorizontal: 22, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#000', fontSize: 15, fontWeight: '800' },
  later: { height: 46, paddingHorizontal: 10, justifyContent: 'center' },
  laterText: { color: colors.muted, fontSize: 15, fontWeight: '700' },
});

