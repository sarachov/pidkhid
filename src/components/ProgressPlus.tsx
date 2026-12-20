// Розумні блоки «Прогресу»: цілі з прогнозом, рівень сили, підходи на м'яз проти норми,
// баланс м'язів, сигнал на розвантаження і рік тренувань квадратиками.
import { isReturning } from '../progressIndex';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { musclesOf } from './ExerciseArt';
import { regionsOf } from '../data/muscleRegions';
import { Muscle } from './MuscleMap';
import { Button, Card, SectionTitle, Tap } from './ui';
import { Icon, IconName } from './Icon';
import { levelOf, Mascot, UNLOCKS } from './Mascot';
import { equipOf } from '../data/exerciseInfo';
import { dayTemplates } from '../data/templates';
import { useService } from '../service';
import { kv } from '../kv';
import { Session, useStore } from '../store';
import { alpha, colors, fonts } from '../theme';
import { addDays, best1RM, computePRs, toDateKey, volume, weekStart, workSets } from '../utils';
import { fmtW, fromW, locale, num, tr, tUnit, wUnit } from '../i18n';

const DAY = 864e5;
const dms = (k: string) => new Date(`${k}T12:00:00`).getTime();
const r05 = (x: number) => Math.round(x * 2) / 2;

/** Найкращий розрахунковий 1ПМ по кожному тренуванню вправи (від старих до нових) */
function rmSeries(sessions: Session[], id: string) {
  return sessions
    .filter((s) => s.exerciseId === id)
    .map((s) => ({ date: s.date, rm: best1RM(s.sets) }))
    .filter((x) => x.rm > 0)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Нахил лінійної регресії, кг на день */
function slope(pts: { t: number; y: number }[]) {
  if (pts.length < 3) return 0;
  const n = pts.length;
  const mt = pts.reduce((s, p) => s + p.t, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  let a = 0;
  let b = 0;
  for (const p of pts) {
    a += (p.t - mt) * (p.y - my);
    b += (p.t - mt) ** 2;
  }
  return b ? a / b : 0;
}

// ───────────── Цілі ─────────────
type Goal = { id: string; kg: number };
const GKEY = 'forma-goals';
const loadGoals = (): Goal[] => {
  try {
    const v = JSON.parse(kv.get(GKEY) ?? '[]');
    return Array.isArray(v) ? v.filter((g) => g && typeof g.id === 'string' && g.kg > 0) : [];
  } catch {
    return [];
  }
};
const saveGoals = (g: Goal[]) => {
  kv.set(GKEY, JSON.stringify(g));
};

export function GoalsCard({ flat }: { flat?: boolean }) {
  const { sessions, exerciseById } = useStore();
  const [goals, setGoals] = useState<Goal[]>(loadGoals);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<string | null>(null);
  const [kgText, setKgText] = useState('');
  useEffect(() => saveGoals(goals), [goals]);

  const withWeight = useMemo(() => {
    const ids = new Set<string>();
    for (const s of sessions) if (best1RM(s.sets) > 0) ids.add(s.exerciseId);
    return [...ids].map((id) => exerciseById(id)).filter((e): e is NonNullable<typeof e> => !!e);
  }, [sessions, exerciseById]);
  const qq = q.trim().toLowerCase();
  const found = withWeight.filter((e) => !goals.some((g) => g.id === e.id) && (!qq || e.name.toLowerCase().includes(qq))).slice(0, 6);

  const add = () => {
    const n = Number(kgText.replace(',', '.'));
    if (!pick || !(n > 0)) return;
    setGoals([...goals, { id: pick, kg: Math.round(fromW(n) * 100) / 100 }]);
    setAdding(false);
    setPick(null);
    setQ('');
    setKgText('');
  };

  const rows = goals.map((g) => {
    const ex = exerciseById(g.id);
    const ser = rmSeries(sessions, g.id);
    const cut = toDateKey(addDays(new Date(), -42));
    const cur = Math.max(0, ...ser.filter((x) => x.date >= cut).map((x) => x.rm), ser.length ? ser[ser.length - 1].rm : 0);
    const first = ser.length ? ser[0].rm : cur;
    const recent = ser.filter((x) => x.date >= toDateKey(addDays(new Date(), -90)));
    const sl = slope(recent.map((x) => ({ t: dms(x.date) / DAY, y: x.rm })));
    const done = cur >= g.kg;
    const pct = Math.max(0, Math.min(1, first < g.kg ? (cur - Math.min(first, cur)) / (g.kg - Math.min(first, cur)) : 1));
    let eta: string;
    if (done) eta = tr("Ціль досягнута!");
    else if (recent.length < 4 || dms(recent[recent.length - 1].date) - dms(recent[0].date) < 21 * DAY) eta = tr("Прогноз буде після 4 тренувань за три тижні");
    else if (sl <= 0.005) eta = tr("Зараз результат не росте — прогнозу нема");
    else {
      const days = (g.kg - cur) / sl;
      const wks = Math.max(1, Math.round(days / 7));
      const when = new Date(Date.now() + days * DAY).toLocaleDateString(locale(), { day: 'numeric', month: 'long' });
      eta = wks > 104 ? tr("Більше ніж 2 роки при такому темпі") : wks < 4 ? tr("≈ через {0} тиж. (до {1}), якщо темп збережеться", wks, when) : tr("≈ через {0}–{1} тиж. при такому темпі", Math.max(1, Math.round(wks * 0.7)), Math.round(wks * 1.3));
      void when;
    }
    return { g, ex, cur, pct, eta, done, perMonth: sl * 30 };
  });

  return (
    <>
      <SectionTitle hint={tr("за розрахунковим 1ПМ")} style={flat ? { paddingHorizontal: 0 } : undefined}>{tr("Мої цілі")}</SectionTitle>
      <Card style={[st.card, flat && st.flat]}>
        {rows.length === 0 && !adding && (
          <Text style={st.muted}>{tr("Постав ціль, наприклад «Жим лежачи 100 кг», і побачиш, коли до неї дійдеш при теперішньому темпі.")}</Text>
        )}
        {rows.map((r) => (
          <View key={r.g.id} style={st.goal}>
            <View style={st.goalTop}>
              <Text style={st.goalName} numberOfLines={1}>{r.ex?.name ?? r.g.id}</Text>
              <Text style={st.goalVal}>{fmtW(r05(r.cur))} / {fmtW(r.g.kg)} {wUnit()}</Text>
              <Tap onPress={() => setGoals(goals.filter((x) => x.id !== r.g.id))} hitSlop={8} accessibilityLabel={tr("Прибрати ціль")}>
                <Icon name="x" size={16} color={colors.faint} />
              </Tap>
            </View>
            <View style={st.track}><View style={[st.fill, { width: `${Math.max(3, r.pct * 100)}%`, backgroundColor: r.done ? colors.up : colors.accent }]} /></View>
            <Text style={[st.goalEta, r.done && { color: colors.up }]}>{r.eta}</Text>
            {!r.done && r.perMonth > 0.05 ? <Text style={st.small}>{tr("Темп: +{0} {1} на місяць", num(Math.round(r.perMonth * 10) / 10), wUnit())}</Text> : null}
          </View>
        ))}
        {adding ? (
          <View style={{ gap: 10, marginTop: rows.length ? 12 : 0 }}>
            {!pick ? (
              <>
                <TextInput value={q} onChangeText={setQ} placeholder={tr("Яка вправа?")} placeholderTextColor={colors.faint} style={st.input} autoFocus />
                {found.length === 0 ? <Text style={st.small}>{tr("Ціль можна поставити на вправу з вагою, яку ти вже робив.")}</Text> : null}
                {found.map((e) => (
                  <Tap key={e.id} onPress={() => setPick(e.id)} style={st.opt}><Text style={st.optText}>{e.name}</Text></Tap>
                ))}
              </>
            ) : (
              <>
                <Text style={st.goalName}>{exerciseById(pick)?.name}</Text>
                <TextInput value={kgText} onChangeText={setKgText} placeholder={tr("Ціль, {0} на 1 повтор", wUnit())} placeholderTextColor={colors.faint} style={st.input} keyboardType="decimal-pad" autoFocus onSubmitEditing={add} />
                <Button label={tr("Поставити ціль")} onPress={add} disabled={!(Number(kgText.replace(',', '.')) > 0)} style={{ height: 46 }} />
              </>
            )}
            <Tap onPress={() => { setAdding(false); setPick(null); setQ(''); }} style={{ alignSelf: 'center' }}><Text style={st.link}>{tr("Скасувати")}</Text></Tap>
          </View>
        ) : (
          <Tap onPress={() => setAdding(true)} style={[st.addRow, rows.length > 0 && { marginTop: 12 }]} accessibilityRole="button">
            <Icon name="plus" size={16} color={colors.accent} />
            <Text style={st.addText}>{tr("Додати ціль")}</Text>
          </Tap>
        )}
      </Card>
    </>
  );
}

// ───────────── Підходи на м'яз + баланс ─────────────
const ZONES: { name: string; ms: Muscle[] }[] = [
  { name: 'Груди', ms: ['chest'] },
  { name: 'Спина', ms: ['lats', 'midBack'] },
  { name: 'Плечі', ms: ['delts'] },
  { name: 'Біцепс', ms: ['biceps'] },
  { name: 'Трицепс', ms: ['triceps'] },
  { name: 'Квадрицепс', ms: ['quads'] },
  { name: 'Задня стегна', ms: ['hamstrings'] },
  { name: 'Сідниці', ms: ['glutes'] },
  { name: 'Литки', ms: ['calves'] },
  { name: 'Прес', ms: ['abs'] },
];

function useMuscleSets() {
  const { sessions, exerciseById } = useStore();
  return useMemo(() => {
    const cut = toDateKey(addDays(new Date(), -27));
    const inWin = sessions.filter((s) => s.date >= cut);
    const firstAll = sessions.reduce((m, s) => (s.date < m ? s.date : m), '9999');
    const days = Math.min(28, Math.max(7, Math.round((Date.now() - dms(firstAll)) / DAY) + 1));
    const weeks = days / 7;
    const prim = new Map<Muscle, number>();
    const any = new Map<Muscle, number>();
    for (const s of inWin) {
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      const n = workSets(s.sets).length;
      const mu = musclesOf(ex);
      for (const m of mu.p) { prim.set(m, (prim.get(m) ?? 0) + n); any.set(m, (any.get(m) ?? 0) + n); }
      for (const m of mu.s) any.set(m, (any.get(m) ?? 0) + n * 0.5);
    }
    return { prim, any, weeks, has: inWin.length > 0 };
  }, [sessions, exerciseById]);
}

const HPUSH = (id: string, ex: { group: string }) => ex.group === 'chest' && !/pullover/.test(id);
const VPUSH = /ohp|press|arnold|hspu|pike|push-press|bradford|scott|kb-press|clean-press|snatch|thruster|behind-neck/;
const VPULL = /pulldown|pullup|chinup|chin-up|muscle-up|pullover|straight-pulldown|lat-/;
const HPULL = /row|face-pull|reverse-pec|rear/;

export function BalanceCard({ flat }: { flat?: boolean }) {
  const { sessions, exerciseById } = useStore();
  const c = useMemo(() => {
    const cut = toDateKey(addDays(new Date(), -27));
    const t = { push: 0, pull: 0, hPush: 0, hPull: 0, vPush: 0, vPull: 0, front: 0, rear: 0, bi: 0, tri: 0, upper: 0, lower: 0 };
    for (const s of sessions) {
      if (s.date < cut) continue;
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      const n = workSets(s.sets).length;
      if (!n) continue;
      const id = ex.id;
      const mu = musclesOf(ex);
      const r = regionsOf(ex);
      const pushy = mu.p.includes('chest') || (mu.p.includes('delts') && VPUSH.test(id) && ex.group === 'shoulders');
      const pully = mu.p.includes('lats') || mu.p.includes('midBack');
      if (pushy) t.push += n;
      if (pully) t.pull += n;
      if (HPUSH(id, ex) && pushy) t.hPush += n;
      if (ex.group === 'shoulders' && VPUSH.test(id)) t.vPush += n;
      if (pully && VPULL.test(id)) t.vPull += n;
      else if (pully && HPULL.test(id)) t.hPull += n;
      if ((r.deltFront ?? 0) >= 1) t.front += n;
      if ((r.deltRear ?? 0) >= 1) t.rear += n;
      if (mu.p.includes('biceps')) t.bi += n;
      if (mu.p.includes('triceps')) t.tri += n;
      if (ex.group === 'legs') t.lower += n;
      else if (ex.group !== 'core' && ex.group !== 'neck') t.upper += n;
    }
    return t;
  }, [sessions, exerciseById]);

  const pairs = [
    { a: tr("Жими"), b: tr("Тяги"), x: c.push, y: c.pull, ideal: [0.7, 1.3] as const,
      fixA: tr("Жимів помітно більше — додай тяг (тяга в нахилі, тяга блоку, підтягування), щоб берегти плечі й поставу."),
      fixB: tr("Тяг помітно більше, ніж жимів — груди й плечі можуть відставати.") },
  ].filter((p) => p.x + p.y >= 4);
  if (!pairs.length) return null;
  const ratio = (x: number, y: number) => num(Math.round((x / y) * 10) / 10);
  return (
    <>
      <SectionTitle hint={tr("за 4 тижні")} style={flat ? { paddingHorizontal: 0 } : undefined}>{tr("Баланс м’язів")}</SectionTitle>
      <Card style={[st.card, flat && st.flat]}>
        <View style={{ gap: 18 }}>
          {pairs.map((p) => {
            const r = p.y ? p.x / p.y : 9;
            const ok = r >= p.ideal[0] && r <= p.ideal[1];
            const share = p.x / (p.x + p.y);
            return (
              <View key={p.a} style={{ gap: 6 }}>
                <View style={st.goalTop}>
                  <Text style={st.balL}>{p.a} <Text style={st.balN}>{num(Math.round(p.x))}</Text></Text>
                  <Text style={[st.balTag, { color: ok ? colors.accent : '#FF8A3D' }]}>{!p.y ? tr("тяг ще не було") : !p.x ? tr("жимів ще не було") : `${ratio(p.x, p.y)} : 1`}</Text>
                  <Text style={[st.balL, { textAlign: 'right' }]}><Text style={st.balN}>{num(Math.round(p.y))}</Text> {p.b}</Text>
                </View>
                <View style={st.split}>
                  <View style={{ flex: share, backgroundColor: ok ? alpha(colors.accent, 0.8) : alpha('#FF8A3D', 0.85) }} />
                  <View style={{ flex: 1 - share, backgroundColor: colors.surfaceHi }} />
                </View>
                <Text style={st.balSay}>{ok ? tr("Рівно: жими й тяги в балансі.") : r > p.ideal[1] ? p.fixA : p.fixB}</Text>
              </View>
            );
          })}
          <Text style={st.hint}>{tr("Робочі підходи за 4 тижні: жими на груди й плечі проти тяг на спину.")}</Text>
        </View>
      </Card>
    </>
  );
}

// ───────────── Розвантаження ─────────────
export function DeloadCard({ flat, onOpenExercise }: { flat?: boolean; onOpenExercise?: (id: string) => void }) {
  const { sessions, exerciseById } = useStore();
  const drops = useMemo(() => {
    const now = Date.now();
    const c14 = toDateKey(new Date(now - 14 * DAY));
    const c56 = toDateKey(new Date(now - 56 * DAY));
    const ids = new Set(sessions.filter((s) => s.date >= c14).map((s) => s.exerciseId));
    const out: { id: string; pct: number }[] = [];
    for (const id of ids) {
      const ser = rmSeries(sessions, id);
      const rec = ser.filter((x) => x.date >= c14);
      const old = ser.filter((x) => x.date < c14 && x.date >= c56);
      if (rec.length < 2 || old.length < 2) continue;
      // середнє проти середнього: проти найкращого дня будь-який звичайний день виглядав спадом
      const a = rec.reduce((n, x) => n + x.rm, 0) / rec.length;
      const b = old.reduce((n, x) => n + x.rm, 0) / old.length;
      if (b > 0 && a < b * 0.95) out.push({ id, pct: Math.round((1 - a / b) * 100) });
    }
    return out.sort((x, y) => y.pct - x.pct);
  }, [sessions]);
  if (drops.length < 2 || isReturning(sessions)) return null;
  return (
    <View style={[st.deload, flat && st.flat]}>
      <Text style={st.deloadTitle}>{tr("Схоже, пора на легкий тиждень")}</Text>
      <Text style={st.deloadText}>{tr("Останні 2 тижні сила падає в кількох вправах:")} {drops.slice(0, 4).map((d) => `${exerciseById(d.id)?.name ?? d.id} −${d.pct}%`).join(', ')}.</Text>
      <Text style={st.deloadText}>{tr("Зроби 1 тиждень із вагою ~60% і вдвічі меншою кількістю підходів, виспись — після цього результати зазвичай повертаються і ростуть.")}</Text>
    </View>
  );
}

// ───────────── Рік квадратиками ─────────────
export function YearCard({ flat }: { flat?: boolean }) {
  const { sessions, settings } = useStore();
  const sv = useService();
  const reg = useMemo(() => {
    const days = [...new Set(sessions.filter((x) => workSets(x.sets).length).map((x) => x.date))];
    const perWeek = new Map<string, number>();
    for (const d of days) {
      const k = toDateKey(weekStart(new Date(`${d}T12:00:00`)));
      perWeek.set(k, (perWeek.get(k) ?? 0) + 1);
    }
    const streak = sv.streak;
    const last8 = Array.from({ length: 8 }, (_, i) => perWeek.get(toDateKey(addDays(weekStart(new Date()), -(i + 1) * 7))) ?? 0);
    const goal = settings.weeklyGoal || 3;
    // новачкові ділимо на стільки повних тижнів, скільки він справді тренується
    const firstDay = days.reduce((m, d) => (d < m ? d : m), '9999');
    const had = firstDay === '9999' ? 0 : Math.floor((weekStart(new Date()).getTime() - weekStart(new Date(`${firstDay}T12:00:00`)).getTime()) / (7 * 864e5) + 0.5);
    const n = Math.max(1, Math.min(8, had));
    const part = last8.slice(0, n);
    const hit = part.filter((x) => x >= goal).length;
    const avg = part.reduce((a, b) => a + b, 0) / n;
    return { streak, hit, avg, goal, n };
  }, [sessions, settings.weeklyGoal, sv.streak]);
  const { byDay, days, total, max } = useMemo(() => {
    const m = new Map<string, number>();
    // +1 за кожен робочий підхід, щоб день із самою власною вагою не виглядав пропущеним
    for (const s of sessions) m.set(s.date, (m.get(s.date) ?? 0) + volume(s.sets) + workSets(s.sets).length);
    const vals = [...m.values()].filter((v) => v > 0).sort((a, b) => a - b);
    const mx = vals.length ? vals[Math.floor(vals.length * 0.9)] || vals[vals.length - 1] : 1;
    const yearAgo = toDateKey(addDays(new Date(), -364));
    const ds = [...m.keys()].filter((k) => k >= yearAgo);
    return { byDay: m, days: ds.length, total: ds.reduce((n, k) => n + (m.get(k) ?? 0), 0), max: mx };
  }, [sessions]);
  const today = toDateKey();
  const start = addDays(weekStart(new Date()), -52 * 7);
  const cols = Array.from({ length: 53 }, (_, w) => w);
  const months: { w: number; label: string }[] = [];
  cols.forEach((w) => {
    const d = addDays(start, w * 7);
    if (d.getDate() <= 7) months.push({ w, label: d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '') });
  });
  const [boxW, setBoxW] = useState(0);
  const G = 3;
  const C = boxW ? Math.max(9, Math.min(20, Math.floor((boxW - 52 * G) / 53))) : 11;
  return (
    <>
      <SectionTitle hint={tr("за рік: {0} трен. · {1} т", days, num(Math.round(total / 100) / 10))} style={flat ? { paddingHorizontal: 0 } : undefined}>{tr("Регулярність")}</SectionTitle>
      <Card style={[st.card, flat && st.flat]}>
        <View style={st.regRow}>
          <View style={st.regItem}><Text style={st.regNum}>{reg.streak}</Text><Text style={st.regLbl}>{tr("тижнів поспіль")}</Text></View>
          <View style={st.regItem}><Text style={st.regNum}>{reg.hit}<Text style={st.regOf}>/{reg.n}</Text></Text><Text style={st.regLbl}>{tr("тижнів з ціллю {0}+", reg.goal)}</Text></View>
          <View style={st.regItem}><Text style={st.regNum}>{num(Math.round(reg.avg * 10) / 10)}</Text><Text style={st.regLbl}>{tr("трен. на тиждень")}</Text></View>
        </View>
        <View onLayout={(e) => setBoxW(e.nativeEvent.layout.width)} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 4 }} ref={(r) => { setTimeout(() => (r as any)?.scrollToEnd?.({ animated: false }), 0); }}>
          <View>
            <View style={{ height: 14, flexDirection: 'row' }}>
              {months.map((m) => (
                <Text key={m.w} style={[st.mon, { position: 'absolute', left: m.w * (C + G) }]}>{m.label}</Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: G }}>
              {cols.map((w) => (
                <View key={w} style={{ gap: G }}>
                  {Array.from({ length: 7 }, (_, d) => {
                    const k = toDateKey(addDays(start, w * 7 + d));
                    const v = byDay.get(k) ?? 0;
                    const f = k > today;
                    const a = v > 0 ? 0.3 + 0.7 * Math.min(1, v / max) : 0;
                    return <View key={d} style={{ width: C, height: C, borderRadius: 3, backgroundColor: f ? 'transparent' : v > 0 ? alpha(colors.accent, a) : colors.surfaceHi }} />;
                  })}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
        <View style={st.legendRow}>
          <Text style={st.hint}>{tr("менше")}</Text>
          {[0.3, 0.55, 0.8, 1].map((a) => <View key={a} style={{ width: C, height: C, borderRadius: 3, backgroundColor: alpha(colors.accent, a) }} />)}
          <Text style={st.hint}>{tr("більше тоннажу")}</Text>
        </View>
      </Card>
    </>
  );
}

export { AchievementsCard, MascotBadge, RankStrip, useAchievements } from './Achievements';

const st = StyleSheet.create({
  balSay: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  card: { marginHorizontal: 16, padding: 16 },
  flat: { marginHorizontal: 0 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  small: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  hint: { color: colors.faint, fontSize: 12, lineHeight: 17 },
  goal: { gap: 6, paddingVertical: 6 },
  goalTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalName: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '700' },
  goalVal: { color: colors.ink, fontFamily: fonts.display, fontSize: 15 },
  goalEta: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
  input: { height: 46, borderRadius: 12, backgroundColor: colors.surfaceHi, color: colors.ink, paddingHorizontal: 14, fontSize: 15 },
  opt: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.04)' },
  optText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  link: { color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 4 },
  addText: { color: colors.accent, fontSize: 14, fontWeight: '800' },
  lvl: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  steps: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, height: 8, borderRadius: 4 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barName: { width: 96, color: colors.ink, fontSize: 13, fontWeight: '600' },
  barTrack: { flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  zone: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.10)' },
  barFill: { height: '100%', borderRadius: 6 },
  barVal: { width: 24, textAlign: 'right', fontSize: 13, fontWeight: '800' },
  barWord: { width: 48, fontSize: 12, fontWeight: '700' },
  balL: { flex: 1, color: colors.muted, fontSize: 13, fontWeight: '600' },
  balN: { color: colors.ink, fontFamily: fonts.display, fontSize: 15 },
  balTag: { fontSize: 12, fontWeight: '800' },
  split: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', gap: 2 },
  deload: { marginHorizontal: 16, marginTop: 20, padding: 16, borderRadius: 18, backgroundColor: alpha('#FF8A3D', 0.1), borderWidth: 1, borderColor: alpha('#FF8A3D', 0.4), gap: 6 },
  deloadTitle: { color: '#FF8A3D', fontSize: 15, fontWeight: '800' },
  deloadText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  mon: { color: colors.faint, fontSize: 10 },
  regRow: { flexDirection: 'row', gap: 12, marginBottom: 16, flexWrap: 'wrap' },
  regItem: { flexGrow: 1, flexBasis: 0, minWidth: 90 },
  regNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  regOf: { color: colors.faint, fontSize: 15 },
  regLbl: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 },
  catBlock: { marginTop: 14 },
  catHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  catName: { color: colors.ink, fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  catN: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 22, padding: 14, borderRadius: 20, backgroundColor: alpha(colors.accent, 0.06), borderWidth: 1, borderColor: alpha(colors.accent, 0.45), shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
  badgeArt: { width: 150, alignItems: 'center' },
  badgeKg: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, lineHeight: 24, textTransform: 'uppercase' },
  mBadge: { alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(colors.accent, 0.08), borderWidth: 1, borderColor: alpha(colors.accent, 0.4), shadowColor: colors.accent, shadowOpacity: 0.55, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } },
  mLvl: { position: 'absolute', bottom: -6, alignSelf: 'center', minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.bg },
  mLvlText: { color: '#000', fontSize: 11, fontWeight: '900' },
  mDot: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF4D3D', borderWidth: 2, borderColor: colors.bg },
  stageAt: { color: colors.faint, fontSize: 9, fontWeight: '700' },
  hero: { gap: 16, alignItems: 'center', paddingBottom: 16, marginBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  mascotBox: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  lvlCap: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },
  lvlName: { color: colors.ink, fontFamily: fonts.display, fontSize: 30, lineHeight: 34, textTransform: 'uppercase' },
  stages: { gap: 8, paddingTop: 8 },
  stage: { width: 74, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.03)' },
  stageOn: { backgroundColor: alpha(colors.accent, 0.08) },
  stageTxt: { color: colors.faint, fontSize: 10, fontWeight: '700', textAlign: 'center', paddingHorizontal: 4 },
  medals: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, columnGap: 8 },
  medal: { flexBasis: '22%', flexGrow: 1, minWidth: 70, alignItems: 'center', gap: 6 },
  medalCircle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  medalOn: { backgroundColor: colors.accent, borderColor: alpha(colors.accent, 0.4) },
  medalOff: { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: colors.hair, borderStyle: 'dashed' },
  newDot: { position: 'absolute', top: 0, right: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FF4D3D', borderWidth: 2, borderColor: '#111' },
  medalSub: { color: colors.faint, fontSize: 10, textAlign: 'center', lineHeight: 13 },
  medalTitle: { color: colors.ink, fontSize: 11, fontWeight: '700', textAlign: 'center', lineHeight: 14 },
  medalTrack: { width: 44, height: 3, borderRadius: 2, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  medalFill: { height: '100%', backgroundColor: colors.accent },
  achGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ach: { flexBasis: '30%', flexGrow: 1, minWidth: 96, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: colors.hair, gap: 6 },
  achSel: { borderColor: colors.accent },
  achDetail: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)', gap: 8 },
  achDTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  achOn: { borderColor: alpha(colors.gold, 0.35), backgroundColor: alpha(colors.gold, 0.06) },
  achIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  achTitle: { color: colors.ink, fontSize: 13, fontWeight: '800', lineHeight: 17 },
  achMeta: { color: colors.faint, fontSize: 11 },
  achTrack: { height: 5, borderRadius: 3, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  achFill: { height: '100%', backgroundColor: colors.gold, opacity: 0.7 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 10 },
});
