// «Прогрес»: рівень сили в головних вправах відносно ваги тіла і звіт тижня з архівом
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from './Icon';
import { Button, Chip, SectionTitle, Segmented, Tap } from './ui';
import { cardioMinutes } from './Cardio';
import { useStore } from '../store';
import { colors, fonts } from '../theme';
import { addDays, best1RM, bestReps, computePRs, solidPRs, formatDay, parseNum, relativeDay, toDateKey, volume, weekStart, workSets } from '../utils';
import { fmtW, isIn, isLb, num, toT, tr, wUnit } from '../i18n';

// титули арени: сила відносно ваги тіла, гладіаторська драбина
const LEVELS = ["Тирон", "Ветеран", "Секундус палус", "Примус палус", "Рудіарій"];

/**
 * Пороги рівнів: розрахунковий максимум, поділений на вагу тіла (для підтягувань: повтори в підході).
 * Це загальновідомі орієнтири для людей, які тренуються, а не точна статистика.
 */
const STANDARDS: { id: string; reps?: boolean; m: number[]; f: number[] }[] = [
  { id: 'bench', m: [0.5, 0.75, 1.0, 1.5, 2.0], f: [0.25, 0.5, 0.75, 1.0, 1.5] },
  { id: 'squat', m: [0.75, 1.25, 1.5, 2.25, 2.75], f: [0.5, 0.75, 1.25, 1.5, 2.0] },
  { id: 'deadlift', m: [1.0, 1.5, 2.0, 2.5, 3.0], f: [0.5, 1.0, 1.25, 1.75, 2.5] },
  { id: 'ohp', m: [0.35, 0.55, 0.8, 1.1, 1.4], f: [0.2, 0.35, 0.5, 0.75, 1.0] },
  { id: 'bb-row', m: [0.5, 0.75, 1.0, 1.5, 1.75], f: [0.25, 0.4, 0.65, 0.9, 1.2] },
  { id: 'pullup', reps: true, m: [1, 5, 10, 17, 25], f: [1, 3, 6, 11, 17] },
];

export function LevelsCard({ onOpenExercise, onNeedWeight, style, titled }: { onOpenExercise: (id: string) => void; onNeedWeight?: () => void; style?: any; titled?: boolean }) {
  const { sessions, bodyweight, settings, setSettings, exerciseById } = useStore();
  const sex = settings.sex ?? 'm';
  const bw = bodyweight[0]?.kg ?? null;

  const rows = useMemo(() => {
    const from = toDateKey(addDays(new Date(), -84));
    return STANDARDS.map((st0) => {
      const list = sessions.filter((s) => s.exerciseId === st0.id && s.date >= from);
      if (!list.length) return null;
      const value = st0.reps ? Math.max(...list.map((s) => bestReps(s.sets))) : Math.max(...list.map((s) => best1RM(s.sets)));
      if (!value) return null;
      const marks = st0[sex].map((r) => (st0.reps ? r : r * (bw ?? 0)));
      let lvl = -1;
      marks.forEach((m, i) => { if (value >= m) lvl = i; });
      const lo = lvl < 0 ? 0 : marks[lvl];
      const hi = lvl < marks.length - 1 ? marks[lvl + 1] : null;
      const part = hi === null ? 1 : Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
      return { id: st0.id, reps: !!st0.reps, value, lvl, hi, part, score: lvl + part };
    }).filter((x): x is NonNullable<typeof x> => !!x);
  }, [sessions, sex, bw]);

  if (!rows.length) return null;
  const needBw = bw === null && rows.some((r) => !r.reps);
  const shown = needBw ? rows.filter((r) => r.reps) : rows;
  const weakest = shown.length > 1 ? [...shown].sort((a, b) => a.score - b.score)[0] : null;

  return (
    <>
    {titled ? <SectionTitle hint={tr("відносно ваги тіла")} style={style ? { paddingHorizontal: 0 } : undefined}>{tr("Рівень сили")}</SectionTitle> : null}
    <View style={[st.card, style]}>
      <View style={{ maxWidth: 220 }}>
        <Segmented options={[{ id: 'm', label: tr("Чоловік") }, { id: 'f', label: tr("Жінка") }]} value={sex} onChange={(v) => setSettings({ sex: v })} />
      </View>
      {needBw ? (
        <Tap onPress={onNeedWeight} style={st.need} accessibilityRole="button">
          <Icon name="scale" size={18} color={colors.accent} />
          <Text style={st.needText}>{tr("Запиши вагу тіла в розділі «Тіло»: рівень рахується відносно неї.")}</Text>
        </Tap>
      ) : null}
      {shown.map((r) => {
        const name = exerciseById(r.id)?.name ?? r.id;
        const level = r.lvl < 0 ? tr("Новіцій") : tr(LEVELS[r.lvl]);
        const next = r.hi === null ? null : tr(LEVELS[r.lvl + 1]);
        const left = r.hi === null ? 0 : r.hi - r.value;
        return (
          <Tap key={r.id} onPress={() => onOpenExercise(r.id)} style={st.row} accessibilityRole="button">
            <View style={st.rowTop}>
              <Text style={st.name} numberOfLines={1}>{name}</Text>
              <Text style={[st.level, r.lvl >= 2 && { color: colors.accent }]}>{level}</Text>
            </View>
            <View style={st.track}>
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} style={st.seg}>
                  <View style={[st.segFill, { width: `${i <= r.lvl ? 100 : i === r.lvl + 1 ? r.part * 100 : 0}%` }]} />
                </View>
              ))}
            </View>
            <Text style={st.meta}>
              {r.reps ? tr("{0} повт. у підході", num(r.value)) : tr("максимум ≈ {0} {1}, це {2}× ваги тіла", fmtW(Math.round(r.value * 2) / 2), wUnit(), num(Math.round((r.value / bw!) * 100) / 100))}
              {next ? (r.reps ? tr(" · ще {0} повт. до рівня «{1}»", num(Math.ceil(left)), next) : tr(" · ще {0} {1} до рівня «{2}»", fmtW(Math.ceil(left / 2.5) * 2.5), wUnit(), next)) : ''}
            </Text>
          </Tap>
        );
      })}
      {weakest ? (
        <Text style={st.weak}>
          <Text style={{ color: colors.ink, fontWeight: '800' }}>{tr("Найслабша ланка:")}</Text> {exerciseById(weakest.id)?.name}. {tr("Постав її першою в тренуванні, поки є сили.")}
        </Text>
      ) : null}
      <Text style={st.hint}>{tr("Рівні — загальні орієнтири за вагою тіла для людей, які тренуються. Беремо твій найкращий результат за 12 тижнів.")}</Text>
    </View>
    </>
  );
}

/** Звіт тижня: усе порівняно з попереднім тижнем; стрілками можна гортати назад */
export function WeekReport({ style }: { style?: any }) {
  const { sessions, workouts, activities, settings } = useStore();
  const first = sessions.reduce((m, s) => (s.date < m ? s.date : m), '9999');
  const thisFrom = toDateKey(weekStart(new Date()));
  // відкриваємо цей тиждень, якщо в ньому вже є тренування або минулого тижня людина ще не тренувалась
  const [back, setBack] = useState(() => (sessions.some((s) => s.date >= thisFrom) || first >= thisFrom ? 0 : 1));
  const data = useMemo(() => {
    const prs = solidPRs(sessions);
    const of = (n: number) => {
      const start = addDays(weekStart(new Date()), -7 * n);
      const from = toDateKey(start);
      const to = toDateKey(addDays(start, 6));
      const ss = sessions.filter((s) => s.date >= from && s.date <= to);
      return {
        from, to,
        workouts: workouts.filter((w) => w.date >= from && w.date <= to && ss.some((s) => s.date === w.date)).length,
        sets: ss.reduce((a, s) => a + workSets(s.sets).length, 0),
        tons: ss.reduce((a, s) => a + volume(s.sets), 0) / 1000,
        prs: prs.filter((p) => p.date >= from && p.date <= to).length,
        cardio: cardioMinutes(activities, from, to),
      };
    };
    return { cur: of(back), prev: of(back + 1) };
  }, [sessions, workouts, activities, back]);
  const { cur, prev } = data;
  if (first === '9999') return null;
  const canBack = prev.to >= first;
  const goal = settings.weeklyGoal;
  const left = Math.max(0, goal - cur.workouts);
  const tonsPct = prev.tons > 0 ? Math.round((cur.tons / prev.tons - 1) * 100) : null;
  const verdict =
    back === 0
      ? (cur.workouts >= goal ? tr("Ціль тижня вже виконано.") : cur.workouts === 0 ? tr("Цього тижня тренувань ще не було.") : tr("До цілі тижня лишилось тренувань: {0}.", left))
    : cur.workouts === 0 ? tr("Тиждень без тренувань. Буває: головне повернутися цього тижня.")
    : cur.workouts >= goal
      ? (tonsPct !== null && tonsPct > 3 ? tr("Ціль тижня виконано, а обсяг виріс на {0} %.", tonsPct) : cur.prs > 0 ? tr("Ціль тижня виконано і є нові рекорди: {0}.", cur.prs) : tr("Ціль тижня виконано. Рівний, добрий тиждень."))
      : tr("До цілі не вистачило тренувань: {0}. Обсяг роботи при цьому {1}.", goal - cur.workouts, tonsPct === null ? tr("порівняти нема з чим") : tonsPct >= 0 ? tr("не впав") : tr("менший на {0} %", -tonsPct));
  const tile = (label: string, now: number, was: number, fmt: (n: number) => string = (n) => num(n)) => {
    const d = Math.round((now - was) * 10) / 10;
    return (
      <View style={st.tile}>
        <Text style={st.tileNum}>{fmt(now)}</Text>
        <Text style={st.tileLabel}>{label}</Text>
        <Text style={[st.tileDelta, { color: d > 0 ? colors.accent : d < 0 ? colors.down : colors.faint }]}>{!canBack || back === 0 ? ' ' : d > 0 ? `▲ ${fmt(d)}` : d < 0 ? `▼ ${fmt(-d)}` : tr("без змін")}</Text>
      </View>
    );
  };
  return (
    <View style={[st.card, style]}>
      <View style={st.head}>
        <Tap onPress={() => canBack && setBack(back + 1)} style={[st.arrow, !canBack && { opacity: 0.25 }]} accessibilityRole="button" accessibilityLabel={tr("Попередній тиждень")}>
          <Icon name="left" size={18} color={colors.ink} />
        </Tap>
        <Text style={st.range}>{back === 0 ? tr("Цей тиждень") : back === 1 ? tr("Минулий тиждень") : `${formatDay(cur.from)} – ${formatDay(cur.to)}`}</Text>
        <Tap onPress={() => back > 0 && setBack(back - 1)} style={[st.arrow, back <= 0 && { opacity: 0.25 }]} accessibilityRole="button" accessibilityLabel={tr("Наступний тиждень")}>
          <Icon name="right" size={18} color={colors.ink} />
        </Tap>
      </View>
      <Text style={st.verdict}>{verdict}</Text>
      <View style={st.tiles}>
        {tile(tr("тренувань із {0}", goal), cur.workouts, prev.workouts)}
        {tile(tr("підходів"), cur.sets, prev.sets)}
        {tile(isLb() ? tr("тис. фунтів") : tr("тонн"), toT(Math.round(cur.tons * 10) / 10), toT(Math.round(prev.tons * 10) / 10))}
        {tile(tr("рекордів"), cur.prs, prev.prs)}
        {cur.cardio + prev.cardio > 0 ? tile(tr("хв кардіо"), cur.cardio, prev.cardio) : null}
      </View>
    </View>
  );
}

const PARTS: { id: string; name: string }[] = [
  { id: 'waist', name: "Талія" },
  { id: 'chest', name: "Груди" },
  { id: 'arm', name: "Біцепс" },
  { id: 'shoulders', name: "Плечі" },
  { id: 'hips', name: "Сідниці" },
  { id: 'thigh', name: "Стегно" },
  { id: 'calf', name: "Литка" },
  { id: 'neck', name: "Шия" },
];
const IN = 2.54;

/** Заміри тіла: вибираєш частину, вписуєш сьогоднішнє число, бачиш зміну від першого заміру */
export function MeasuresCard({ style }: { style?: any }) {
  const { measures, setMeasure } = useStore();
  const [part, setPart] = useState('waist');
  const [text, setText] = useState('');
  const today = toDateKey();
  const unit = isIn() ? 'in' : tr("см");
  const show = (cm: number) => num(Math.round((isIn() ? cm / IN : cm) * 10) / 10);
  const list = measures.filter((m) => m.part === part).sort((a, b) => (a.date < b.date ? 1 : -1));
  const latest = list[0];
  const first = list[list.length - 1];
  const d = latest && first && latest !== first ? latest.cm - first.cm : null;
  const save = () => {
    const n = parseNum(text);
    const cm = n ? (isIn() ? n * IN : n) : 0;
    if (cm > 10 && cm < 250) {
      setMeasure(today, part, Math.round(cm * 10) / 10);
      setText('');
    }
  };
  return (
    <View style={[st.card, style]}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PARTS.map((p) => {
          const has = measures.some((m) => m.part === p.id);
          return <Chip key={p.id} label={tr(p.name)} icon={has ? 'check' : undefined} on={p.id === part} onPress={() => { setPart(p.id); setText(''); }} color={colors.accent} />;
        })}
      </View>
      {latest ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <Text style={st.mBig}>{show(latest.cm)}<Text style={st.mUnit}> {unit}</Text></Text>
          <View style={{ flex: 1, paddingBottom: 6 }}>
            <Text style={st.meta}>{relativeDay(latest.date)}</Text>
            {d !== null ? (
              <Text style={[st.meta, { color: colors.ink, fontWeight: '700' }]}>
                {d === 0 ? tr("без змін") : `${d > 0 ? '+' : '−'}${show(Math.abs(d))} ${unit}`} {tr("від {0}", formatDay(first.date))}
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={st.meta}>{tr("Міряй раз на 2–4 тижні, зранку, в одному й тому ж місці. Тут буде видно, що змінюється.")}</Text>
      )}
      {list.length > 1 ? (
        <View style={{ gap: 4 }}>
          {list.slice(0, 5).map((m) => (
            <View key={m.date} style={st.mRow}>
              <Text style={st.meta}>{formatDay(m.date)}</Text>
              <Text style={[st.meta, { color: colors.ink }]}>{show(m.cm)} {unit}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={save}
          keyboardType="decimal-pad"
          placeholder={tr("Сьогодні, {0}", unit)}
          placeholderTextColor={colors.faint}
          style={st.mInput}
          accessibilityLabel={tr("Замір сьогодні")}
        />
        <Button label={tr("Записати")} onPress={save} disabled={!parseNum(text)} style={{ height: 48, paddingHorizontal: 18 }} />
      </View>
      {latest && latest.date === today ? (
        <Tap onPress={() => setMeasure(today, part, null)} hitSlop={6}><Text style={st.hint}>{tr("Прибрати сьогоднішній замір")}</Text></Tap>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 16, padding: 16, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, gap: 14 },
  need: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: colors.surfaceHi },
  needText: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 19 },
  row: { gap: 7 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  name: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '800' },
  level: { color: colors.muted, fontSize: 14, fontWeight: '800' },
  track: { flexDirection: 'row', gap: 4 },
  seg: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  segFill: { height: 8, backgroundColor: colors.accent },
  meta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  weak: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  hint: { color: colors.faint, fontSize: 12, lineHeight: 17 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi },
  range: { color: colors.ink, fontFamily: fonts.display, fontSize: 18, textTransform: 'uppercase' },
  verdict: { color: colors.ink, fontSize: 15, lineHeight: 21 },
  mBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 44, letterSpacing: -1.5 },
  mUnit: { fontSize: 18, color: colors.muted },
  mRow: { flexDirection: 'row', justifyContent: 'space-between' },
  mInput: { flex: 1, minWidth: 0, height: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.surfaceHi, color: colors.ink, fontSize: 16 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, columnGap: 8 },
  tile: { flexBasis: 90, flexGrow: 1 },
  tileNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.6 },
  tileLabel: { color: colors.muted, fontSize: 12, marginTop: 1 },
  tileDelta: { fontSize: 12, fontWeight: '800', marginTop: 3 },
});
