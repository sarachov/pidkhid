import React, { useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform } from 'react-native';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Ring } from '../components/Ring';
import { Button, Card, SectionTitle, Tap } from '../components/ui';
import { CardioCard } from '../components/Cardio';
import { useDayStats, useSuggestedType, WorkoutCard, workoutSummary } from '../components/WorkoutParts';
import { dayFull, dayMini, dayTag, dayTemplates, freeDay, templateById, isCatalogDay } from '../data/templates';
import { Session, useStore } from '../store';
import { suggest } from './ProgramScreen';
import { equipOf } from '../data/exerciseInfo';
import { topWeight } from '../utils';
import { useAccount } from '../cloud/account';
import { alpha, colors, fonts, mix, textOn } from '../theme';
import { BRAND, Grad, gradOf, SoftGlow } from '../components/Glow';
import { Avatar } from '../components/Avatar';
import { addDays, computePRs, fmtSets, countOf, fmtInt, fmtNum, formatDayLong, relativeDay, toDateKey, volume, weekStart } from '../utils';
import { ReminderCard } from '../reminder';
import { fmtW, toT, tr } from '../i18n';
import { Muscle, muscleName } from '../components/MuscleMap';
import { MuscleWeek } from '../components/MuscleWeek';
import { musclesOf } from '../components/ExerciseArt';
import { RankStrip } from '../components/ProgressPlus';
import { NearAwards } from '../components/Achievements';
import { useService } from '../service';
import { setProgressFocus } from '../focus';

export type Section = 'calendar' | 'progress' | 'program' | 'settings';

const monthsNom = [tr("січні"), tr("лютому"), tr("березні"), tr("квітні"), tr("травні"), tr("червні"), tr("липні"), tr("серпні"), tr("вересні"), tr("жовтні"), tr("листопаді"), tr("грудні")];
const weekLetters = [tr("Пн"), tr("Вт"), tr("Ср"), tr("Чт"), tr("Пт"), tr("Сб"), tr("Нд")];

/** Головна: що сьогодні, ціль тижня, коротка статистика і свіжі рекорди */
export function MainScreen({
  onOpenDay,
  onSummary,
  onSection,
  onOpenExercise,
  onCreateProgram,
  onCatalog,
}: {
  onCreateProgram?: () => void;
  onCatalog?: () => void;
  onOpenDay: (date: string) => void;
  onSummary: (date: string) => void;
  onSection: (s: Section) => void;
  onOpenExercise: (id: string) => void;
}) {
  const { workouts, sessions, startWorkout, resetAll, settings, exerciseById, planFor, program } = useStore();
  const { coachNotes, coach, nameOf, profile } = useAccount();
  const insets = useSafeAreaInsets();
  const winW = useWindowDimensions().width;
  const wide = winW >= 1000;
  const phone = winW < 700;
  const flat = wide ? { marginHorizontal: 0 } : null;
  const stats = useDayStats();
  const today = toDateKey();
  const todayW = workouts.find((w) => w.date === today);
  const suggestedId = useSuggestedType(today);
  const suggested = templateById(suggestedId);
  const demo = process.env.EXPO_PUBLIC_DEMO === '1';

  const now = new Date();
  const ws = weekStart(now);
  const weekDates = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(ws, i)));
  // смужка тижня вгорі гортається назад (стрілками або свайпом), статистика лишається за цей тиждень
  const [weekOff, setWeekOff] = useState(0);
  const offRef = useRef(0);
  offRef.current = weekOff;
  const stripDates = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(ws, weekOff * 7 + i)));
  // анімація: тиждень їде за пальцем, старий відлітає вбік, новий заїжджає з іншого боку
  const tx = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const busy = useRef(false);
  const nd = Platform.OS !== 'web';
  const SLIDE = 240;
  const goWeek = (dir: -1 | 1) => {
    if (busy.current) return;
    if (dir > 0 && offRef.current >= 0) {
      Animated.spring(tx, { toValue: 0, useNativeDriver: nd, bounciness: 10 }).start();
      return;
    }
    busy.current = true;
    Animated.parallel([
      Animated.timing(tx, { toValue: dir < 0 ? SLIDE : -SLIDE, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: nd }),
      Animated.timing(fade, { toValue: 0, duration: 150, useNativeDriver: nd }),
    ]).start(() => {
      setWeekOff((o) => Math.min(0, o + dir));
      tx.setValue(dir < 0 ? -SLIDE * 0.7 : SLIDE * 0.7);
      Animated.parallel([
        Animated.spring(tx, { toValue: 0, useNativeDriver: nd, speed: 16, bounciness: 6 }),
        Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: nd }),
      ]).start(() => (busy.current = false));
    });
  };
  const goRef = useRef(goWeek);
  goRef.current = goWeek;
  const shiftWeek = (dir: -1 | 1) => goWeek(dir);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_, g) => {
          if (busy.current) return;
          // уперед за поточний тиждень не пускаємо: тягнеться туго
          const dx = g.dx < 0 && offRef.current >= 0 ? g.dx * 0.25 : g.dx;
          tx.setValue(dx);
          fade.setValue(1 - Math.min(0.5, Math.abs(dx) / 500));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx > 50 || g.vx > 0.5) goRef.current(-1);
          else if (g.dx < -50 || g.vx < -0.5) goRef.current(1);
          else {
            Animated.spring(tx, { toValue: 0, useNativeDriver: nd, bounciness: 8 }).start();
            Animated.timing(fade, { toValue: 1, duration: 150, useNativeDriver: nd }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(tx, { toValue: 0, useNativeDriver: nd }).start();
          fade.setValue(1);
        },
      }),
    [],
  );
  // рахуємо лише дні, де щось реально записано (почате й порожнє тренування не враховуємо)
  const trainedDates = useMemo(() => {
    const set = new Set(sessions.map((x) => x.date));
    for (const w of workouts) if (w.extras?.length) set.add(w.date);
    return set;
  }, [sessions, workouts]);
  const done = useMemo(() => workouts.filter((w) => trainedDates.has(w.date)), [workouts, trainedDates]);
  const byDate = new Map(done.map((w) => [w.date, w]));
  const thisWeek = weekDates.filter((d) => byDate.has(d)).length;
  const goal = settings.weeklyGoal;

  const service = useService();
  const numbers = useMemo(() => {
    const monthKey = today.slice(0, 7);
    const month = done.filter((w) => w.date.startsWith(monthKey)).length;
    // тижні поспіль, коли було хоч одне тренування (поточний тиждень рахуємо, якщо вже був)
    const streak = service.streak;
    const a = toDateKey(weekStart(new Date()));
    const lastA = toDateKey(addDays(weekStart(new Date()), -7));
    const vol = sessions.filter((s) => s.date >= a).reduce((n, s) => n + volume(s.sets), 0);
    const prevVol = sessions.filter((s) => s.date >= lastA && s.date < a).reduce((n, s) => n + volume(s.sets), 0);
    return { month, streak, vol, prevVol };
  }, [done, sessions, today, service.streak]);

  const recentPRs = useMemo(() => {
    const cut = toDateKey(addDays(new Date(), -30));
    const seen = new Set<string>();
    return computePRs(sessions)
      .filter((p) => p.date >= cut)
      .filter((p) => (seen.has(p.exerciseId) ? false : (seen.add(p.exerciseId), true)))
      .slice(0, 4);
  }, [sessions]);

  const last = workouts.find((w) => w.date < today);

  const begin = (typeId: string) => {
    startWorkout(today, typeId);
    onOpenDay(today);
  };

  const heroT = todayW ? templateById(todayW.typeId) : suggested;
  // головна вправа дня: перша з програми дня, яку вже робив з вагою
  const mainLift = useMemo(() => {
    for (const id of heroT.blocks.flatMap((b) => b.ids)) {
      const last = sessions.filter((x) => x.exerciseId === id && x.date < today && topWeight(x.sets) > 0).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      const ex = exerciseById(id);
      if (last && ex) return { ex, last, top: topWeight(last.sets), sg: suggest(last, ex.timed, equipOf(ex.id) === 'dumbbell') };
    }
    return null;
  }, [heroT, sessions, today, exerciseById]);
  const left = Math.max(0, goal - thisWeek);
  const [pick, setPick] = useState<string | null>(null);
  // скільки робочих підходів отримала кожна група м'язів цього тижня (допоміжні — за половину)
  const weekMuscles = useMemo(() => {
    const sc = new Map<Muscle, number>();
    for (const x of sessions) {
      if (x.date < weekDates[0] || x.date > weekDates[6]) continue;
      const ex = exerciseById(x.exerciseId);
      if (!ex) continue;
      const mu = musclesOf(ex);
      const n = x.sets.filter((z) => !(z as { warm?: boolean }).warm).length;
      for (const mm of mu.p) sc.set(mm, (sc.get(mm) ?? 0) + n);
      for (const mm of mu.s) sc.set(mm, (sc.get(mm) ?? 0) + n * 0.5);
    }
    return sc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, weekDates[0], exerciseById]);
  // коли востаннє працювала кожна група м'язів (основні м'язи вправи)
  const lastHit = useMemo(() => {
    const mp = new Map<Muscle, string>();
    for (const x of sessions) {
      const ex = exerciseById(x.exerciseId);
      if (!ex) continue;
      for (const mm of musclesOf(ex).p) if ((mp.get(mm) ?? '') < x.date) mp.set(mm, x.date);
    }
    return mp;
  }, [sessions, exerciseById]);

  {
    const hour = now.getHours();
    const hello = hour < 5 ? tr("Доброї ночі") : hour < 12 ? tr("Доброго ранку") : hour < 18 ? tr("Добрий день") : tr("Добрий вечір");
    const myName = (profile?.display_name || '').trim().split(/\s+/)[0];
    const pt = pick ? templateById(pick) : heroT;
    const showToday = !!todayW && (!pick || pick === todayW.typeId);
    const prev = workouts.find((x) => x.typeId === pt.id && x.date < today);
    // сьогодні: увесь план дня, зроблене з підходами, решта — «далі»
    const rows: { key: string; id: string; ex: ReturnType<typeof exerciseById>; sets: Session['sets'] | null; sg: ReturnType<typeof suggest> | null }[] = showToday
      ? planFor(today).map((id) => {
          const done = sessions.filter((x) => x.date === today && x.exerciseId === id);
          return { key: id, id, ex: exerciseById(id), sets: done.length ? done.flatMap((d) => d.sets) : null, sg: null };
        })
      : (prev ? sessions.filter((x) => x.date === prev.date) : []).map((x) => ({ key: x.id, id: x.exerciseId, ex: exerciseById(x.exerciseId), sets: x.sets, sg: suggest(x, exerciseById(x.exerciseId)?.timed, equipOf(x.exerciseId) === 'dumbbell') }));
    const tabs = [...dayTemplates, freeDay];
    const first = sessions.length === 0;
    const ti = todayW ? dayTemplates.findIndex((x) => x.id === todayW.typeId) : -1;
    const nextT = ti >= 0 && dayTemplates.length > 1 ? dayTemplates[(ti + 1) % dayTemplates.length] : null;
    const cta = showToday ? (todayW?.finishedAt ? tr("Підсумок тренування") : tr("Продовжити тренування")) : first && pt.id !== 'free' ? tr("Почати перше тренування") : tr("Почати: {0}", pt.id === 'free' ? tr("вільне тренування") : dayTag(pt));
    const ctaFg = textOn(gradOf(pt.color)[0]);
    const weekVols = Array.from({ length: 8 }, (_, i) => {
      const a = toDateKey(addDays(ws, -7 * (7 - i)));
      const b = toDateKey(addDays(ws, -7 * (6 - i)));
      return sessions.filter((x) => x.date >= a && x.date < b).reduce((n, x) => n + volume(x.sets), 0) / 1000;
    });
    const maxVol = Math.max(1, ...weekVols);
    const doneWeeks = weekVols.slice(0, 7).filter((v) => v > 0);
    const volAvg = doneWeeks.length ? doneWeeks.reduce((a, b) => a + b, 0) / doneWeeks.length : 0;
    const volBest = Math.max(0, ...weekVols);
    const weekLabels = weekVols.map((_, i) => {
      const d = addDays(ws, -7 * (7 - i));
      return `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    const monthNames = [tr("Січень"), tr("Лютий"), tr("Березень"), tr("Квітень"), tr("Травень"), tr("Червень"), tr("Липень"), tr("Серпень"), tr("Вересень"), tr("Жовтень"), tr("Листопад"), tr("Грудень")];
    const yr = now.getFullYear();
    const mo = now.getMonth();
    const lead = (new Date(yr, mo, 1).getDay() + 6) % 7;
    const daysIn = new Date(yr, mo + 1, 0).getDate();
    const monthCells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`)];
    const typeCount = new Map<string, number>();
    workouts.filter((x) => x.date.startsWith(today.slice(0, 7))).forEach((x) => typeCount.set(x.typeId, (typeCount.get(x.typeId) ?? 0) + 1));
    const monthTypes = [...typeCount.entries()].map(([id, n]) => [templateById(id), n] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const brandEl = (
      <>
        <View style={m.top}>
          <View style={m.brand}>
            <Image source={require('../../assets/logo-mark.png')} style={m.logo} />
            <Image source={require('../../assets/wordmark.png')} style={m.wordmark} accessibilityLabel="Virtus" />
          </View>
          <Tap onPress={() => onSection('settings')} accessibilityLabel={tr("Налаштування й акаунт")}>
            <Avatar name={profile?.display_name || tr("Я")} uri={profile?.avatar ?? settings.avatar} seed={profile?.id ?? 'me'} size={36} />
          </Tap>
        </View>

      </>
    );
    const helloEl = (
      <View>
        <Text style={m.date}>{formatDayLong(today)}</Text>
        <Text style={m.hello}>{myName ? `${hello}, ${myName}` : hello}</Text>
        {sessions.length ? <RankStrip onPress={() => { setProgressFocus('ach'); onSection('progress'); }} /> : null}
      </View>
    );
    const weekEl = (
      <>
        <View style={m.week} {...swipe.panHandlers}>
          <Tap onPress={() => shiftWeek(-1)} hitSlop={8} style={m.wArrow} accessibilityLabel={tr("Попередній тиждень")}>
            <Icon name="left" size={16} color={colors.muted} />
          </Tap>
          <View style={m.wClip}>
          <Animated.View style={[m.wDays, { opacity: fade, transform: [{ translateX: tx }] }]}>
          {stripDates.map((d, i) => {
            const wk = byDate.get(d);
            const t = wk ? templateById(wk.typeId) : null;
            return (
              <Tap key={d} onPress={() => (wk ? onOpenDay(d) : onSection('calendar'))} style={m.wd}>
                <Text style={[m.wdL, d === today && { color: colors.ink }]}>{weekLetters[i]}</Text>
                <View style={[m.wdDot, t && { backgroundColor: t.color }, d === today && !t && m.wdToday]}>
                  <Text style={[m.wdN, t && { color: textOn(t.color) }, d > today && !t && { color: colors.faint }]}>{Number(d.slice(8))}</Text>
                </View>
              </Tap>
            );
          })}
          </Animated.View>
          </View>
          <Tap onPress={() => shiftWeek(1)} disabled={weekOff === 0} hitSlop={8} style={[m.wArrow, weekOff === 0 && { opacity: 0.2 }]} accessibilityLabel={tr("Наступний тиждень")}>
            <Icon name="right" size={16} color={colors.muted} />
          </Tap>
        </View>
        {weekOff < 0 && (
          <Tap onPress={() => { setWeekOff(0); tx.setValue(SLIDE * 0.7); fade.setValue(0); Animated.parallel([Animated.spring(tx, { toValue: 0, useNativeDriver: nd, speed: 16, bounciness: 6 }), Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: nd })]).start(); }} style={m.wBack} accessibilityRole="button">
            <Text style={m.wBackT}>
              {`${Number(stripDates[0].slice(8))}.${stripDates[0].slice(5, 7)} – ${Number(stripDates[6].slice(8))}.${stripDates[6].slice(5, 7)}`}
              <Text style={{ color: colors.accent }}>{'  ·  '}{tr("до цього тижня")}</Text>
            </Text>
          </Tap>
        )}
      </>
    );
    // новачок: ще нічого не записав і програму не вибирав — одразу пропонуємо скласти свою
    const novice = !program && !workouts.some((w) => w.typeId !== 'free') && !!onCreateProgram;
    const startEl = novice ? (
      <Card style={m.start}>
        <SoftGlow color={colors.accent} cx="100%" cy="0%" r="90%" opacity={0.3} />
        <Text style={m.startCap}>{tr("З чого почати")}</Text>
        <Text style={m.startTitle}>{tr("Склади свою програму тренувань")}</Text>
        <Text style={m.startText}>{tr("Програма — це твої тренувальні дні з вправами. Далі все просто:")}</Text>
        <View style={{ gap: 6, marginTop: 2 }}>
          {[tr("Назви свої дні, наприклад «Груди + спина» і «Ноги», і додай у них вправи."), tr("У день тренування натисни «Почати» — вправи вже будуть у списку."), tr("Після кожного підходу запиши вагу й повтори. Прогрес порахуємо самі.")].map((x, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
              <Text style={m.startNum}>{i + 1}</Text>
              <Text style={[m.startText, { flex: 1 }]}>{x}</Text>
            </View>
          ))}
        </View>
        <View style={m.startBtns}>
          <Button kind="primary" icon="plus" label={tr("Скласти свою програму")} onPress={onCreateProgram!} style={{ flexGrow: 1 }} />
          <Button kind="ghost" label={tr("Взяти готову")} onPress={() => (onCatalog ? onCatalog() : onSection('program'))} style={{ flexGrow: 1 }} />
        </View>
      </Card>
    ) : null;
    const ALLM: Muscle[] = ['chest', 'delts', 'triceps', 'biceps', 'forearms', 'abs', 'lats', 'midBack', 'traps', 'lowerBack', 'glutes', 'quads', 'hamstrings', 'calves'];
    const hardM = ALLM.filter((mm) => (weekMuscles.get(mm) ?? 0) >= 6);
    const someM = ALLM.filter((mm) => { const v = weekMuscles.get(mm) ?? 0; return v > 0 && v < 6; });
    const noneM = ALLM.filter((mm) => !(weekMuscles.get(mm) ?? 0));
    const ZONES: { name: string; ms: Muscle[] }[] = [
      { name: tr("ноги"), ms: ['quads', 'hamstrings', 'glutes'] },
      { name: tr("спина"), ms: ['lats', 'midBack'] },
      { name: tr("груди"), ms: ['chest'] },
      { name: tr("плечі"), ms: ['delts'] },
      { name: tr("руки"), ms: ['biceps', 'triceps'] },
      { name: tr("прес"), ms: ['abs'] },
    ];
    const dayMs = (k: string) => new Date(`${k}T12:00:00`).getTime();
    const stale = ZONES
      .map((z) => {
        const last = z.ms.map((mm) => lastHit.get(mm) ?? '').filter(Boolean).sort().pop();
        return last ? { name: z.name, d: Math.round((dayMs(today) - dayMs(last)) / 864e5) } : null;
      })
      .filter((x): x is { name: string; d: number } => !!x && x.d >= 7)
      .sort((a, b) => b.d - a.d);
    const musclesEl = sessions.length ? (
      <Card style={m.musc}>
        <Text style={m.muscTitle}>{tr("М’язи цього тижня")}</Text>
        <Text style={m.muscSub}>{tr("Яскраво — 6+ робочих підходів, блідо — менше.")}</Text>
        <MuscleWeek hard={hardM} some={someM} weekFrom={weekDates[0]} weekTo={weekDates[6]} onOpenExercise={onOpenExercise} />
        {stale.length > 0 && (
          <View style={m.stale}>
            <Text style={m.staleTitle}>{tr("Давно не тренував")}</Text>
            <Text style={m.staleText}>{stale.map((x) => tr("{0} — {1}\u00A0дн.", x.name, x.d)).join(' · ')}</Text>
          </View>
        )}
        <Text style={m.muscNone}>{noneM.length ? tr("Цього тижня ще не тренував: {0}.", noneM.map(muscleName).join(', ')) : tr("Цього тижня в роботі всі групи м’язів.")}</Text>
      </Card>
    ) : null;
    const statsEl = (
      <>
        <View style={m.stats}>
          <View style={m.stat}>
            <Text style={[m.statN, thisWeek >= goal && { color: colors.up }]}>{thisWeek}<Text style={m.statOf}>/{goal}</Text></Text>
            <Text style={m.statL}>{tr("тренувань цього тижня")}</Text>
          </View>
          <View style={m.stat}>
            <Text style={m.statN}>{numbers.streak}</Text>
            <Text style={m.statL}>{countOf(numbers.streak, 'тиждень', 'тижні', 'тижнів').replace(/^\d+\s/, '')}{' '}{tr("поспіль")}</Text>
          </View>
          <Tap onPress={() => onSection('progress')} style={m.stat}>
            <Text style={m.statN}>{fmtNum(toT(Math.round(numbers.vol / 100) / 10))}<Text style={m.statOf}>{' '}{tr("т")}</Text></Text>
            <Text style={m.statL}>{tr("піднято за тиждень")}</Text>
          </Tap>
        </View>

      </>
    );
    const todayEl = (
      <>
        <Text style={m.h2}>{showToday ? tr("Сьогодні") : first ? tr("Твоє перше тренування") : tr("Наступне тренування")}</Text>
        {first && !showToday ? <Text style={[m.dayMeta, { marginBottom: 10 }]}>{tr("Дні йдуть по колу: прийшов у зал — роби наступний за чергою. Пропустив день — нічого не зсувається.")}</Text> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={m.tabs}>
          {tabs.map((t) => {
            const on = t.id === pt.id;
            return (
              <Tap key={t.id} onPress={() => setPick(t.id)} style={[m.tab, on && { backgroundColor: alpha(t.color, 0.16), borderColor: alpha(t.color, 0.5) }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={[m.tabText, on && { color: t.id === 'free' ? colors.ink : t.color }]}>{t.id === 'free' ? tr("Вільне") : dayTag(t)}</Text>
              </Tap>
            );
          })}
        </ScrollView>

        <Text style={m.dayName}>{pt.id === 'free' ? tr("Вільне тренування") : pt.name}</Text>
        <Text style={m.dayMeta}>
          {showToday
            ? todayW?.finishedAt ? (nextT ? tr("Сьогодні вже зроблено. Далі за чергою: {0}.", nextT.name) : tr("Сьогодні вже зроблено")) : tr("Тренування триває")
            : first ? (pt.id === 'free' ? tr("Без плану: вправи додаєш під час тренування") : tr("Вправи вже в списку. Залишилось записувати вагу й повтори.")) : pt.id === suggestedId ? tr("Наступний за чергою. {0}", prev ? tr("Минулого разу {0}", relativeDay(prev.date)) : tr("Ще не робив")) : prev ? tr("Минулого разу {0}", relativeDay(prev.date)) : tr("Ще не робив")}
        </Text>

        <Tap
          onPress={() => (showToday ? (todayW?.finishedAt ? onSummary(today) : onOpenDay(today)) : begin(pt.id))}
          style={m.cta}
          accessibilityRole="button"
        >
          <Grad colors={pt.id === 'free' ? BRAND : gradOf(pt.color)} angle="right" style={StyleSheet.absoluteFill} />
          <Text style={[m.ctaText, { color: pt.id === 'free' ? '#000' : ctaFg }]}>{cta}</Text>
        </Tap>

        <View style={m.list}>
          {rows.length ? rows.map(({ key, id, ex, sets, sg }, i) => (
            <Tap key={key} onPress={() => (showToday ? onOpenDay(today) : onOpenExercise(id))} style={[m.row, i > 0 && m.rowLine]} accessibilityRole="button">
              <Text style={[m.rowN, showToday && sets && { color: colors.up }]}>{i + 1}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={m.rowName} numberOfLines={2}>{ex?.name ?? id}</Text>
                <Text style={m.rowPrev} numberOfLines={1}>{sets ? (sg ? tr("було {0}", fmtSets(sets, ex?.timed)) : fmtSets(sets, ex?.timed)) : tr("ще попереду")}</Text>
              </View>
              {sg ? (
                <View style={{ alignItems: 'flex-end', maxWidth: '45%' }}>
                  <Text style={[m.rowGoal, { color: pt.id === 'free' ? colors.ink : pt.color }]} numberOfLines={1}>{sg.text.split(':')[0]}</Text>
                  <Text style={[m.rowHow, sg.up && { color: colors.up }]} numberOfLines={1}>{sg.up ? tr("+2,5 кг") : tr("+1 повтор")}</Text>
                </View>
              ) : null}
            </Tap>
          )) : (
            <Text style={m.empty}>
              {pt.id === 'free' ? tr("Вправи вибираєш сам під час тренування.") : tr(first ? "У програмі: {0}." : "Цей день ще не робив. У програмі: {0}.", pt.id.startsWith('u') && !isCatalogDay(pt.id) ? pt.blocks.flatMap((b) => b.ids).slice(0, 6).map((id) => exerciseById(id)?.name ?? id).join(', ') : pt.blocks.map((b) => exerciseById(b.ids[0])?.name ?? b.title).slice(0, 6).join(', '))}
            </Text>
          )}
        </View>


      </>
    );
    const coachEl = (
      <>
        {coach && coachNotes.length > 0 && (
          <>
            <Text style={m.h2}>{tr("Від тренера")}</Text>
            <View style={m.list}>
              {coachNotes.map((c, i) => (
                <Tap key={c.id} onPress={() => onOpenDay(c.day)} style={[m.row, i > 0 && m.rowLine]} accessibilityRole="button">
                  <Avatar name={coach.display_name || tr("Т")} uri={coach.avatar} seed={coach.id} size={32} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={m.rowName} numberOfLines={3}>{c.body}</Text>
                    <Text style={m.rowPrev}>{nameOf(c.author_id)}{tr(", до тренування")}{' '}{relativeDay(c.day)}</Text>
                  </View>
                </Tap>
              ))}
            </View>
          </>
        )}

      </>
    );
    const prsEl = (
      <>
        {recentPRs.length > 0 && (
          <>
            <Text style={m.h2}>{tr("Рекорди за місяць")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {recentPRs.map((r) => {
                const ex = exerciseById(r.exerciseId);
                if (!ex) return null;
                return (
                  <Tap key={r.exerciseId} onPress={() => onOpenExercise(r.exerciseId)} style={m.pr}>
                    <Text style={m.prKg}>{fmtW(Math.round(r.value * 2) / 2)}<Text style={m.statOf}>{' '}{tr("кг")}</Text></Text>
                    <Text style={m.prName} numberOfLines={2}>{ex.name}</Text>
                    <Text style={m.statL}>{relativeDay(r.date)}</Text>
                  </Tap>
                );
              })}
            </ScrollView>
          </>
        )}
      </>
    );
    if (!wide) {
      return (
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: 28, paddingHorizontal: 18, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          {brandEl}
          {helloEl}
          {weekEl}
          {startEl ? <View style={{ marginTop: 18 }}>{startEl}</View> : null}
          {novice ? null : todayEl}
          {novice || first ? null : statsEl}
          {sessions.length ? <NearAwards onPress={() => { setProgressFocus('ach'); onSection('progress'); }} /> : null}
          <CardioCard date={today} style={{ marginHorizontal: 0, marginTop: 18 }} />
          {musclesEl}
          {coachEl}
          {prsEl}
        </ScrollView>
      );
    }
    return (
      <ScrollView contentContainerStyle={{ paddingTop: 26, paddingBottom: 56, paddingHorizontal: 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 32 }}>
          <View style={{ flex: 1, minWidth: 0 }}>{helloEl}</View>
          <View style={{ width: 420 }}>{weekEl}</View>
        </View>
        {startEl ? <View style={{ marginTop: 20, maxWidth: 640 }}>{startEl}</View> : null}
        {novice || first ? null : statsEl}
        {first ? null : <CardioCard date={today} style={{ marginHorizontal: 0, marginTop: 12, maxWidth: 640 }} />}
        <View style={{ flexDirection: 'row', gap: 28, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.3, minWidth: 0 }}>
            {novice ? null : todayEl}
            {first ? <CardioCard date={today} style={{ marginHorizontal: 0, marginTop: 18 }} /> : null}
            {sessions.length ? <NearAwards onPress={() => { setProgressFocus('ach'); onSection('progress'); }} /> : null}
            {musclesEl}
            {coachEl}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 16, marginTop: 28 }}>
          <Tap onPress={() => onSection('progress')} style={[w.tile, first && { display: 'none' }]} accessibilityRole="button" accessibilityLabel={tr("Тоннаж по тижнях, відкрити прогрес")}>
            <View style={w.tileHead}>
              <Text style={w.tileCap}>{tr("Тоннаж по тижнях")}</Text>
              <Icon name="right" size={18} color={colors.faint} />
            </View>
            <View style={w.kpis}>
              <View style={{ flex: 1 }}>
                <Text style={w.kpiBig}>{fmtNum(toT(Math.round(numbers.vol / 100) / 10))}<Text style={w.bigUnit}>{' '}{tr("т")}</Text></Text>
                <Text style={w.kpiLabel}>{tr("цей тиждень")}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={w.kpiMid}>{fmtNum(toT(Math.round(volAvg * 10) / 10))}{' '}{tr("т")}</Text>
                <Text style={w.kpiLabel}>{tr("в середньому")}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={w.kpiMid}>{fmtNum(toT(Math.round(volBest * 10) / 10))}{' '}{tr("т")}</Text>
                <Text style={w.kpiLabel}>{tr("найкращий тиждень")}</Text>
              </View>
            </View>
            <View style={[w.bars, { height: 120 }]}>
              {weekVols.map((v, i) => {
                const h = `${Math.max(3, (v / maxVol) * 100)}%` as const;
                return (
                  <View key={i} style={w.barSlot}>
                    <Text style={[w.barVal, i === 7 && { color: colors.ink }]}>{v ? fmtNum(toT(Math.round(v * 10) / 10)) : ''}</Text>
                    <View style={w.barTrack}>
                      {i === 7 ? (
                        <Grad colors={BRAND} angle="down" style={[w.bar, { height: h }]} />
                      ) : (
                        <View style={[w.bar, { height: h, backgroundColor: v >= volBest && v > 0 ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.14)' }]} />
                      )}
                    </View>
                    <Text style={[w.barDate, i === 7 && { color: colors.ink }]}>{i === 7 ? tr("цей") : weekLabels[i]}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={w.note}>
              {numbers.vol === 0 && numbers.prevVol > 0
                ? tr("Цього тижня ще не тренувався. Минулого піднято {0} т.", fmtNum(toT(Math.round(numbers.prevVol / 100) / 10)))
                : numbers.prevVol > 0
                  ? tr("{0} за минулий тиждень на {1} т.", numbers.vol >= numbers.prevVol ? tr("Більше") : tr("Менше"), fmtNum(toT(Math.round(Math.abs(numbers.vol - numbers.prevVol) / 100) / 10)))
                  : tr("Сума ваги × повторів у всіх робочих підходах за тиждень.")}
            </Text>
          </Tap>

          <View style={w.tile}>
            <Tap onPress={() => onSection('calendar')} style={w.tileHead} accessibilityRole="button">
              <Text style={w.tileCap}>{monthNames[mo]}</Text>
              <Icon name="right" size={18} color={colors.faint} />
            </Tap>
            <View style={w.kpis}>
              <View style={{ flex: 1 }}>
                <Text style={w.kpiBig}>{numbers.month}</Text>
                <Text style={w.kpiLabel}>{countOf(numbers.month, 'тренування', 'тренування', 'тренувань').replace(/^\d+\s/, '')}</Text>
              </View>
              <View style={{ flex: 1.6, gap: 6, justifyContent: 'center' }}>
                {monthTypes.map(([t, n]) => (
                  <View key={t.id} style={w.typeRow}>
                    <Text style={[w.typeName, { color: t.id === 'free' ? colors.muted : t.color }]} numberOfLines={1}>{t.id === 'free' ? tr("Без плану") : dayTag(t)}</Text>
                    <Text style={w.typeN}>{n}</Text>
                  </View>
                ))}
              </View>
            </View>
            <View style={w.calHead}>
              {weekLetters.map((l) => <Text key={l} style={w.calL}>{l}</Text>)}
            </View>
            <View style={w.month}>
              {monthCells.map((d, i) => {
                if (!d) return <View key={`e${i}`} style={w.mCell} />;
                const wk = byDate.get(d);
                const t = wk ? templateById(wk.typeId) : null;
                return (
                  <Tap key={d} onPress={() => (wk ? onOpenDay(d) : onSection('calendar'))} style={w.mCell} accessibilityLabel={`${Number(d.slice(8))}${t ? `: ${dayTag(t)}` : ''}`}>
                    <View style={[w.mDay, t && { backgroundColor: t.color }, d === today && !t && w.mToday]}>
                      <Text style={[w.mNum, t && { color: textOn(t.color), fontWeight: '800' }, d > today && { color: colors.faint }]}>{Number(d.slice(8))}</Text>
                    </View>
                  </Tap>
                );
              })}
            </View>
          </View>

            {prsEl}
          </View>
        </View>
      </ScrollView>
    );
  }

}

const st = StyleSheet.create({
  top: { paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 },
  greet: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 22, letterSpacing: 0.3, lineHeight: 23 },
  date: { color: colors.muted, fontSize: 16 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52 },
  streakText: { color: colors.ink, fontFamily: fonts.display, fontSize: 16, lineHeight: 17 },
  streakLabel: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  demo: { color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },

  hero: {
    marginHorizontal: 16, marginTop: 18, padding: 28, borderRadius: 28,
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
  },
  heroShine: {
    position: 'absolute', top: -120, right: -80, width: 320, height: 320, borderRadius: 160,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kickDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  heroKicker: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' },
  heroTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 40, letterSpacing: 0.3, lineHeight: 44, marginTop: 10, maxWidth: 640 },
  heroMeta: { color: 'rgba(255,255,255,0.8)', fontSize: 15, lineHeight: 21, marginTop: 10 },
  lift: { width: 240, paddingLeft: 28, justifyContent: 'space-between', gap: 18 },
  liftHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' },
  liftName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  liftPrev: { color: 'rgba(255,255,255,0.7)', fontSize: 13 },
  liftKg: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 56, letterSpacing: 0.3, lineHeight: 62, marginTop: 4 },
  liftUnit: { fontSize: 22, letterSpacing: -0.4, fontFamily: fonts.displaySemi, color: 'rgba(255,255,255,0.75)' },
  liftNext: { fontSize: 17, lineHeight: 22, fontWeight: '800', marginTop: 4 },
  heroBtn: {
    marginTop: 22, height: 56, borderRadius: 28, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.ink, alignSelf: 'flex-start', paddingHorizontal: 30,
  },
  heroBtnText: { color: '#0B0B10', fontFamily: fonts.displaySemi, fontSize: 16, letterSpacing: -0.2 },
  otherRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 18 },
  otherLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: '600', marginRight: 4 },
  otherChip: {
    flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 14, borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  otherText: { fontSize: 14, fontWeight: '800' },
  dot: { width: 8, height: 8, borderRadius: 4 },

  week: { marginHorizontal: 16, marginTop: 14, padding: 22, borderRadius: 24 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  ringNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 19 },
  ringOf: { color: colors.muted, fontSize: 11, fontFamily: fonts.displayMedium },
  goalTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.4 },
  goalSub: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  weekDays: { flexDirection: 'row', marginTop: 18 },
  weekDay: { flex: 1, alignItems: 'center', gap: 8 },
  weekLetter: { color: colors.faint, fontSize: 12, fontWeight: '800' },
  weekDot: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: colors.line,
    alignItems: 'center', justifyContent: 'center',
  },
  weekNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 13 },

  numbers: { flexDirection: 'row', gap: 12, marginHorizontal: 16, marginTop: 12, flexWrap: 'wrap' },
  num: {
    flex: 1, minWidth: 150, padding: 20, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair,
  },
  numBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 40, letterSpacing: -1.6, lineHeight: 44 },
  numUnit: { color: colors.muted, fontSize: 20, fontFamily: fonts.displaySemi },
  numLabel: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2, fontWeight: '600' },
  numDelta: { fontSize: 12, fontWeight: '800', marginTop: 8 },

  prRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 18 },
  prDivider: { borderBottomWidth: 1, borderBottomColor: colors.hair },
  prIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,214,10,0.12)' },
  prName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  prMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  prVal: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, letterSpacing: -0.5 },
  prUnit: { color: colors.muted, fontSize: 10, fontFamily: fonts.displayMedium },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: 24, paddingHorizontal: 28 },
  colMain: { flex: 1, minWidth: 0 },
  colSide: { width: 380 },
  first: { color: colors.muted, fontSize: 15, lineHeight: 22, paddingHorizontal: 20, marginTop: 24 },
});

const w = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: 24, marginBottom: 10 },
  date: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  hello: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 40, lineHeight: 46, letterSpacing: 0.3, marginTop: 4 },
  strip: { flexDirection: 'row', gap: 8 },
  stripDay: { width: 46, height: 62, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
  stripToday: { backgroundColor: colors.surfaceHi },
  stripL: { color: colors.faint, fontSize: 11, fontWeight: '700' },
  stripN: { color: colors.ink, fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.4 },

  row: { flexDirection: 'row', gap: 16, alignItems: 'stretch' },
  hero: {
    flex: 1.75, minHeight: 360, borderRadius: 32, padding: 32, flexDirection: 'row', gap: 28, overflow: 'hidden',
    backgroundColor: '#121218', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
    shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
  },
  badge: { alignSelf: 'flex-start' },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 15, fontWeight: '800' },
  heroTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 44, lineHeight: 50, letterSpacing: 0.3, marginTop: 20, maxWidth: 520 },
  heroMeta: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 12, maxWidth: 440 },
  heroBtn: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, height: 56, paddingHorizontal: 30, borderRadius: 28,
    overflow: 'hidden', marginTop: 28,
  },
  heroBtnText: { color: colors.ink, fontFamily: fonts.displaySemi, fontSize: 16, letterSpacing: -0.2 },
  others: { flexDirection: 'row', alignItems: 'baseline', gap: 14, marginTop: 18, flexWrap: 'wrap' },
  othersLabel: { color: colors.faint, fontSize: 14, fontWeight: '600' },
  other: { paddingVertical: 4 },
  otherDot: { width: 7, height: 7, borderRadius: 4 },
  otherText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  lift: {
    width: 250, borderRadius: 24, padding: 22, justifyContent: 'space-between', gap: 16,
    backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)',
  },
  liftCap: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  liftName: { color: colors.ink, fontSize: 16, lineHeight: 21, fontWeight: '700', marginTop: 6 },
  liftKg: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 68, lineHeight: 72, letterSpacing: 0.3 },
  liftKgUnit: { color: colors.muted, fontFamily: fonts.displaySemi, fontSize: 22, letterSpacing: -0.4 },
  liftUnit: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  liftGoal: { borderRadius: 16, padding: 14, borderWidth: 1 },
  liftNext: { color: colors.ink, fontSize: 15, lineHeight: 20, fontWeight: '700', marginTop: 4 },

  sideCol: { flex: 1, gap: 16 },
  tile: {
    flex: 1, padding: 24, borderRadius: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair,
  },
  tileCap: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  tileText: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  ringNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 30, letterSpacing: -1 },
  ringOf: { color: colors.muted, fontSize: 16, fontFamily: fonts.displaySemi },
  flame: { width: 44, alignItems: 'center', justifyContent: 'center' },
  big: { color: colors.ink, fontFamily: fonts.display, fontSize: 44, lineHeight: 50, letterSpacing: -1.8, marginTop: 6 },
  bigUnit: { color: colors.muted, fontFamily: fonts.displaySemi, fontSize: 18, letterSpacing: -0.3 },
  delta: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  tileHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  more: { display: 'none' },
  moreText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  kpis: { flexDirection: 'row', gap: 12, marginTop: 14, alignItems: 'flex-end' },
  kpiBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 40, lineHeight: 44, letterSpacing: -1.6 },
  kpiMid: { color: colors.ink, fontFamily: fonts.displaySemi, fontSize: 20, lineHeight: 26, letterSpacing: -0.5 },
  kpiLabel: { color: colors.muted, fontSize: 13, fontWeight: '500', marginTop: 2 },
  bars: { flexDirection: 'row', gap: 8, height: 150, marginTop: 22 },
  barSlot: { flex: 1, alignItems: 'center' },
  barVal: { color: colors.faint, fontSize: 11, fontWeight: '700', height: 16 },
  barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end', marginTop: 4 },
  bar: { width: '100%', borderRadius: 8 },
  barDate: { color: colors.faint, fontSize: 11, fontWeight: '600', marginTop: 8 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 14 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typeName: { fontSize: 14, fontWeight: '700', flex: 1 },
  typeN: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  calHead: { flexDirection: 'row', marginTop: 18 },
  calL: { width: `${100 / 7}%`, textAlign: 'center', color: colors.faint, fontSize: 11, fontWeight: '700' },
  month: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 },
  mCell: { width: `${100 / 7}%`, height: 34, alignItems: 'center', justifyContent: 'center' },
  mDay: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  mNum: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  mToday: { borderWidth: 1.5, borderColor: colors.ink },
  lastRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  lastDot: { width: 10, height: 10, borderRadius: 5 },
  lastWhen: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  lastName: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 24, lineHeight: 29, letterSpacing: 0.3, marginTop: 8 },
  lastLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 16 },
  lastLinkText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  secHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 20 },
  secTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 26, letterSpacing: 0.3 },
  secHint: { color: colors.faint, fontSize: 13, fontWeight: '600' },
  pr: { minHeight: 180 },
  trophy: { display: 'none' },
  prKg: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 40, lineHeight: 46, letterSpacing: 0.3, marginTop: 18 },
  prName: { color: colors.ink, fontSize: 14, lineHeight: 19, fontWeight: '700', marginTop: 4 },
  prWhen: { color: colors.faint, fontSize: 12, fontWeight: '600', marginTop: 4 },
});

/** Поправки для телефона: усе в одну колонку, менші відступи */
const ph = StyleSheet.create({
  head: { flexDirection: 'column', alignItems: 'stretch', gap: 14, marginBottom: 2 },
  hello: { fontSize: 30, lineHeight: 36, letterSpacing: -1.1 },
  strip: { gap: 5 },
  stripDay: { flex: 1, width: undefined, height: 58, borderRadius: 14 },
  col: { flexDirection: 'column', gap: 12 },
  full: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  hero: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', flexDirection: 'column', minHeight: 0, padding: 22, borderRadius: 26, gap: 0 },
  heroTitle: { fontSize: 32, lineHeight: 37, letterSpacing: -1.2, marginTop: 12 },
  heroBtn: { alignSelf: 'stretch', justifyContent: 'center', marginTop: 22 },
  lift: { width: 'auto', padding: 0, paddingTop: 18, marginTop: 22, gap: 10, borderRadius: 0, borderWidth: 0, borderTopWidth: 1, borderTopColor: colors.hair, backgroundColor: 'transparent' },
  liftKg: { fontSize: 54, lineHeight: 58 },
  sideRow: { flexDirection: 'row', gap: 12, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  tileCol: { flexDirection: 'column', alignItems: 'flex-start', gap: 12, padding: 18 },
  wrap: { flexWrap: 'wrap', gap: 12 },
  pr: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '47.8%', minHeight: 150, padding: 18 },
});

/** Головна на телефоні */
const m = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 30, height: 30, borderRadius: 9 },
  wordmark: { height: 26, width: 114, resizeMode: 'contain' },
  brandText: { color: colors.ink, fontFamily: fonts.display, fontSize: 23, letterSpacing: -0.9, lineHeight: 28 },
  date: { color: colors.muted, fontSize: 14, fontWeight: '600', marginTop: 18 },
  hello: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 28, lineHeight: 34, letterSpacing: 0.3, marginTop: 2 },
  week: { flexDirection: 'row', marginTop: 18 },
  wd: { flex: 1, alignItems: 'center', gap: 6 },
  wClip: { flex: 1, overflow: 'hidden' },
  wDays: { flexDirection: 'row' },
  wArrow: { width: 22, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 10 },
  wBack: { alignSelf: 'center', marginTop: 10, paddingVertical: 4, paddingHorizontal: 8 },
  wBackT: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  wdL: { color: colors.faint, fontSize: 11, fontWeight: '700' },
  wdDot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  wdToday: { borderWidth: 1.5, borderColor: colors.ink },
  wdN: { color: colors.ink, fontFamily: fonts.displaySemi, fontSize: 15 },
  stats: { flexDirection: 'row', marginTop: 22, paddingVertical: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.hair },
  stat: { flex: 1 },
  statN: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.8 },
  statOf: { color: colors.muted, fontSize: 14, fontFamily: fonts.displaySemi, letterSpacing: 0 },
  statL: { color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: 3 },
  h2: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 22, letterSpacing: 0.3, marginTop: 28, marginBottom: 12 },
  start: { padding: 22, gap: 8, overflow: 'hidden' },
  musc: { padding: 20, gap: 4, marginTop: 24 },
  muscTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 20, letterSpacing: 0.3 },
  muscSub: { color: colors.faint, fontSize: 13 },
  stale: { marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surfaceHi, borderLeftWidth: 3, borderLeftColor: colors.down, gap: 2 },
  staleTitle: { color: colors.down, fontSize: 13, fontWeight: '800' },
  staleText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  muscNone: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8 },
  startCap: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  startTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 24, lineHeight: 28, letterSpacing: 0.3 },
  startText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  startNum: { color: colors.accent, fontSize: 14, fontWeight: '800', width: 14 },
  startBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  tabs: { gap: 8, paddingRight: 8 },
  tab: { height: 38, paddingHorizontal: 16, borderRadius: 19, justifyContent: 'center', borderWidth: 1, borderColor: colors.hair, backgroundColor: colors.surface },
  tabText: { color: colors.muted, fontSize: 14, fontWeight: '800' },
  dayName: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 23, lineHeight: 28, letterSpacing: 0.2, marginTop: 18 },
  dayMeta: { color: colors.muted, fontSize: 14, marginTop: 4 },
  list: { marginTop: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.hair },
  rowN: { color: colors.faint, fontFamily: fonts.displaySemi, fontSize: 15, width: 16 },
  rowName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  rowPrev: { color: colors.faint, fontSize: 12, marginTop: 3 },
  rowGoal: { fontFamily: fonts.display, fontSize: 16, letterSpacing: -0.3 },
  rowHow: { color: colors.muted, fontSize: 11, fontWeight: '700', marginTop: 2 },
  empty: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingVertical: 16 },
  cta: { height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  ctaText: { fontFamily: fonts.displaySemi, fontSize: 16, letterSpacing: -0.2 },
  pr: { width: 150, padding: 16, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, gap: 4 },
  prKg: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 26, letterSpacing: 0.3 },
  prName: { color: colors.ink, fontSize: 13, fontWeight: '700', lineHeight: 17 },
});
