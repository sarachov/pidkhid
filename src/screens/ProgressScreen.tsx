import React, { useMemo, useRef, useState } from 'react';
import { takeProgressFocus } from '../focus';
import { Image, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Grad } from '../components/Glow';
import { DEMO, srcOf } from './PhotosScreen';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseRow, RowGroup } from '../components/ExerciseRow';
import { Icon } from '../components/Icon';
import { Heatmap } from '../components/Insights';
import { ProgressChart } from '../components/ProgressChart';
import { AchievementsCard, BalanceCard, DeloadCard, GoalsCard, YearCard } from '../components/ProgressPlus';
import { VolumeCard } from '../components/VolumeCard';
import { IndexHero, Verdicts } from '../components/ProgressHero';
import { buildVerdicts, fairRM, groupChanges, strengthIndex, trainingStatus } from '../progressIndex';
import { GroupDrivers, RecoveryCard } from '../components/ProgressExtras';
import { LevelsCard, MeasuresCard, WeekReport } from '../components/ProgressMore';
import { cardioMinutes } from '../components/Cardio';
import { openPro, ProLock, useProLocked } from '../pro';
import { Button, Card, Delta, Header, SectionTitle, Segmented, Tap } from '../components/ui';
import { ExerciseArt, ExerciseHowTo, ExerciseMuscles, ExerciseThumb } from '../components/ExerciseArt';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Session, useStore } from '../store';
import { equipOf } from '../data/exerciseInfo';
import { templateById } from '../data/templates';
import { alpha, colors, fonts, groupById, groups } from '../theme';
import {
  addDays, best1RM, bestReps, computePRs, weekStart, fmtInt, fmtNum, fmtSets, formatDay, formatDayShort, parseNum, relativeDay, toDateKey, topWeight,
  volume, workSets, solidPRs, suggestNext,
  topStats, countOf } from '../utils';
import { fmtW, fromW, isLb, locale, num, toT, toV, toW, toWd, tr, tUnit } from '../i18n';

type TabId = 'overview' | 'strength' | 'muscles' | 'body' | 'awards';
const TABS: { id: TabId; name: string }[] = [
  { id: 'overview', name: "Огляд" },
  { id: 'strength', name: "Сила" },
  { id: 'muscles', name: "М’язи" },
  { id: 'body', name: "Тіло" },
  { id: 'awards', name: "Нагороди" },
];

/** Прогрес простою мовою: як тренуєшся, що росте, що стоїть, рекорди, навантаження і всі вправи */
export function ProgressScreen({ onBack, onOpenExercise, onMonth, onPhotos, onStart }: { onBack?: () => void; onOpenExercise: (id: string) => void; onMonth?: () => void; onPhotos?: () => void; onStart?: () => void }) {
  const { sessions, workouts, exerciseById, settings, activities } = useStore();
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 1000;
  const [query, setQuery] = useState('');
  const scrollRef = useRef<any>(null);
  // з Качка на головному відкриваємо одразу нагороди
  const [tab, setTab] = useState<TabId>(() => (takeProgressFocus() === 'ach' ? 'awards' : 'overview'));
  const proLocked = useProLocked();
  const [gFilter, setGFilter] = useState<string>('all');
  const [period, setPeriod] = useState<'week' | '30' | '90' | '365'>('week');
  const [sort, setSort] = useState<'recent' | 'often' | 'up' | 'stall'>('recent');
  const [moreV, setMoreV] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const today = toDateKey();

  /** По кожній вправі: історія, рекорд, зміна за місяць, чи стоїть на місці */
  const items = useMemo(() => {
    const by = new Map<string, Session[]>();
    for (const s of sessions) if (workSets(s.sets).length) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
    const cut = toDateKey(addDays(new Date(), -28));
    const fresh = toDateKey(addDays(new Date(), -42));
    const span = (a: string, b: string) => (new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 864e5;
    return [...by.entries()]
      .map(([id, list]) => {
        const asc = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
        const last = asc[asc.length - 1];
        const usesWeight = asc.some((s) => topWeight(s.sets) > 0);
        const metric = (s: Session) => (usesWeight ? topWeight(s.sets) : bestReps(s.sets));
        const base = [...asc].reverse().find((s) => s.date <= cut && s !== last) ?? (asc.length > 1 ? asc[0] : undefined);
        const tail = asc.slice(-3);
        const stalled = tail.length === 3 && last.date >= fresh && span(tail[0].date, last.date) >= 14 && tail.every((s) => metric(s) === metric(last)) && tail.every((s) => topStats(s.sets).best <= topStats(last.sets).best);
        return {
          id,
          asc,
          last,
          base,
          usesWeight,
          count: asc.length,
          lastVal: metric(last),
          baseVal: base ? metric(base) : null,
          best: Math.max(...asc.map(metric)),
          change: base ? metric(last) - metric(base) : 0,
          stalled,
        };
      })
      .sort((a, b) => (a.last.date < b.last.date ? 1 : -1));
  }, [sessions]);

  /** Останні 30 днів проти попередніх 30 */
  const compare = useMemo(() => {
    const days = period === 'week' ? 7 : Number(period);
    const a = toDateKey(addDays(new Date(), -(days - 1)));
    const b = toDateKey(addDays(new Date(), -(days * 2 - 1)));
    const sum = (from: string, to: string) => {
      const ss = sessions.filter((s) => s.date >= from && s.date <= to);
      return {
        workouts: new Set(ss.filter((s) => workSets(s.sets).length).map((s) => s.date)).size,
        sets: ss.reduce((n, s) => n + workSets(s.sets).length, 0),
        tons: ss.reduce((n, s) => n + volume(s.sets), 0) / 1000,
        prs: solidPRs(sessions).filter((p) => p.date >= from && p.date <= to).length,
        cardio: cardioMinutes(activities, from, to),
      };
    };
    const prevTo = toDateKey(addDays(new Date(), -days));
    return { now: sum(a, today), prev: sum(b, prevTo), hasPrev: sessions.some((s) => s.date <= b) };
  }, [sessions, workouts, activities, today, period]);

  /** 8 тижнів: скільки тренувань і яких */
  const weeks = useMemo(() => {
    const start0 = weekStart(new Date());
    return Array.from({ length: 8 }, (_, i) => {
      const start = addDays(start0, -(7 - i) * 7);
      const from = toDateKey(start);
      const to = toDateKey(addDays(start, 6));
      const ws = workouts.filter((w) => w.date >= from && w.date <= to).sort((x, y) => (x.date < y.date ? -1 : 1));
      return { start, label: `${start.getDate()}.${String(start.getMonth() + 1).padStart(2, '0')}`, ws, current: i === 7 };
    });
  }, [workouts]);

  const growing = items.filter((x) => x.change > 0).sort((a, b) => b.change / Math.max(1, b.baseVal ?? 1) - a.change / Math.max(1, a.baseVal ?? 1)).slice(0, 5);
  const stuck = items.filter((x) => x.stalled).slice(0, 4);
  const timed = (id: string) => !!exerciseById(id)?.timed;
  const index = useMemo(() => strengthIndex(sessions, new Date(), timed), [sessions, exerciseById]);
  const verdicts = useMemo(
    () => buildVerdicts({
      items, sessions, workouts, weeklyGoal: settings.weeklyGoal, index,
      nameOf: (id) => exerciseById(id)?.name,
      groupOf: (id) => exerciseById(id)?.group,
    }),
    [items, sessions, workouts, settings.weeklyGoal, index, exerciseById],
  );
  const status = useMemo(() => trainingStatus({ index, sessions, workouts, weeklyGoal: settings.weeklyGoal }), [index, sessions, workouts, settings.weeklyGoal]);
  const drivers = useMemo(() => groupChanges(sessions, (id) => exerciseById(id)?.group, new Date(), timed), [sessions, exerciseById]);
  /** Свіжі рекорди за два тижні: по одному на вправу */
  const freshPrs = useMemo(() => {
    const from = toDateKey(addDays(new Date(), -13));
    const seen = new Set<string>();
    return computePRs(sessions).filter((x) => x.date >= from && (seen.has(x.exerciseId) ? false : (seen.add(x.exerciseId), true))).slice(0, 3);
  }, [sessions]);
  const prs = useMemo(() => {
    const seen = new Set<string>();
    return computePRs(sessions).filter((r) => (seen.has(r.exerciseId) ? false : (seen.add(r.exerciseId), true))).slice(0, 8);
  }, [sessions]);

  const q = query.trim().toLowerCase();
  const shown = items.filter((x) => !q || (exerciseById(x.id)?.name.toLowerCase().includes(q) ?? false));
  const byGroup = groups
    .map((g) => ({ g, list: shown.filter((x) => exerciseById(x.id)?.group === g.id) }))
    .filter((x) => x.list.length);

  const unitOf = (x: (typeof items)[number]) => {
    const ex = exerciseById(x.id);
    return x.usesWeight ? tr("кг") : ex?.timed ? tr("с") : tr("повт");
  };

  if (!items.length) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top }}>
        {onBack ? <Header onBack={onBack} title={tr("Прогрес")} /> : null}
        <View style={{ paddingHorizontal: 20, paddingTop: onBack ? 0 : 16 }}>
          <Text style={st.title}>{tr("Прогрес")}</Text>
          <Text style={st.lead}>{tr("Поки що порожньо. Запиши перше тренування, і тут з'явиться, що росте, твої рекорди й навантаження.")}</Text>
          {onStart ? <Button label={tr("Почати перше тренування")} onPress={onStart} style={{ marginTop: 16, alignSelf: 'flex-start', paddingHorizontal: 22 }} /> : null}
        </View>
        <BodyWeightCard />
      </View>
    );
  }

  const n = compare.now;
  const p = compare.prev;
  // новачок: менше блоків і жодних нулів, поки нема з чим порівнювати
  const dayKeys = [...new Set(sessions.filter((s) => workSets(s.sets).length).map((s) => s.date))].sort();
  const ageDays = dayKeys.length ? (new Date(`${today}T12:00:00`).getTime() - new Date(`${dayKeys[0]}T12:00:00`).getTime()) / 864e5 : 0;
  const young = ageDays < 7;
  const goalN = settings.weeklyGoal || 3;
  const perWk = new Map<string, number>();
  for (const d of dayKeys) { const k = toDateKey(weekStart(new Date(`${d}T12:00:00`))); perWk.set(k, (perWk.get(k) ?? 0) + 1); }
  const steps = [
    { text: tr("Перше тренування записано"), done: dayKeys.length >= 1 },
    { text: tr("Зроби {0} тренування за один тиждень (є {1})", goalN, Math.min(goalN, Math.max(0, ...perWk.values()))), done: [...perWk.values()].some((v) => v >= goalN) },
    { text: tr("Четвертий тиждень тренувань: з'явиться індекс сили"), done: ageDays >= 21 },
  ];
  const canGrow = items.some((x) => x.count >= 2);

  const overview = (
    <>
      <SectionTitle hint={period === 'week' ? tr("проти тижня перед ним") : compare.hasPrev ? tr("проти попередніх") : tr("ще нема з чим порівняти")} style={wide ? st.secWide : undefined}>{tr("Як тренуєшся")}</SectionTitle>
      <View style={[{ marginBottom: 10 }, !wide && { marginHorizontal: 16 }, young && { display: 'none' }]}>
        <Segmented
          options={[{ id: 'week', label: tr("Тиждень") }, { id: '30', label: tr("30 днів") }, { id: '90', label: tr("90 днів") }, { id: '365', label: tr("Рік") }]}
          value={period}
          onChange={(v) => (proLocked && (v === '90' || v === '365') ? openPro() : setPeriod(v))}
        />
      </View>
      {period === 'week' || young ? (
        <WeekReport style={wide ? { marginHorizontal: 0 } : undefined} />
      ) : (
        <View style={[st.cmpRow, st.panel, wide && st.flat]}>
          <Cmp label={tr("тренувань")} now={n.workouts} prev={p.workouts} show={compare.hasPrev} />
          <Cmp label={tr("підходів")} now={n.sets} prev={p.sets} show={compare.hasPrev} />
          {n.tons > 0 ? <Cmp label={isLb() ? tr("тисяч фунтів піднято") : tr("тонн піднято")} now={toT(Math.round(n.tons * 10) / 10)} prev={toT(Math.round(p.tons * 10) / 10)} show={compare.hasPrev} /> : null}
          <Cmp label={tr("нових рекордів")} now={n.prs} prev={p.prs} show={compare.hasPrev} gold />
          {n.cardio + p.cardio > 0 ? <Cmp label={tr("хвилин кардіо")} now={n.cardio} prev={p.cardio} show={compare.hasPrev} /> : null}
        </View>
      )}
    </>
  );

  const freshEl = freshPrs.length ? (
    <>
      <SectionTitle hint={tr("за два тижні")} style={wide ? st.secWide : undefined}>{tr("Нові рекорди")}</SectionTitle>
      <Card style={[st.listCard, wide && st.flat]}>
        {freshPrs.map((x, i) => (
          <Tap key={x.exerciseId} onPress={() => onOpenExercise(x.exerciseId)} style={[st.gRow, i < freshPrs.length - 1 && st.divider]} accessibilityRole="button">
            <Icon name="trophy" size={18} color={colors.gold} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={st.gName} numberOfLines={1}>{exerciseById(x.exerciseId)?.name ?? x.exerciseId}</Text>
              <Text style={st.gMeta}>{x.kind === '1rm' ? tr("розрахунковий максимум") : tr("найбільша вага")} · {relativeDay(x.date)}</Text>
            </View>
            <Text style={[st.gUp, { color: colors.gold }]}>{x.kind === '1rm' ? '≈ ' : ''}{fmtW(Math.round(x.value * 2) / 2)} {tr("кг")}</Text>
          </Tap>
        ))}
      </Card>
    </>
  ) : null;

  const shownV = moreV ? verdicts : verdicts.slice(0, 2);
  const nextEl = verdicts.length ? (
    <>
      <SectionTitle hint={tr("за твоїми записами")} style={wide ? st.secWide : undefined}>{tr("Що робити далі")}</SectionTitle>
      <Verdicts list={shownV} onOpenExercise={onOpenExercise} style={wide ? { marginHorizontal: 0 } : undefined} />
      {verdicts.length > 2 ? (
        <Tap onPress={() => setMoreV(!moreV)} style={st.moreBtn} accessibilityRole="button">
          <Text style={st.moreText}>{moreV ? tr("Згорнути") : tr("Показати ще {0}", verdicts.length - 2)}</Text>
        </Tap>
      ) : null}
    </>
  ) : null;

  const recoveryEl = (
    <>
      <SectionTitle hint={tr("зараз")} style={wide ? st.secWide : undefined}>{tr("Відновлення м’язів")}</SectionTitle>
      <RecoveryCard style={wide ? { marginHorizontal: 0 } : undefined} />
    </>
  );

  const weeksEl = (
    <>
      {/* 2. Тижні */}
      <SectionTitle hint={tr("ціль {0}/тиж", settings.weeklyGoal)} style={wide ? st.secWide : undefined}>{tr("Тренування по тижнях")}</SectionTitle>
      <Card style={[st.card, wide && st.flat]}>
        <View style={st.weeks}>
          {weeks.map((w) => {
            const hit = w.ws.length >= settings.weeklyGoal;
            return (
              <View key={w.label} style={st.week}>
                <Text style={[st.weekCount, hit && { color: colors.up }, !w.ws.length && { color: colors.faint }]}>{w.ws.length}</Text>
                <View style={st.weekStack}>
                  {Array.from({ length: Math.max(settings.weeklyGoal, w.ws.length) }, (_, i) => {
                    const wk = w.ws[i];
                    return (
                      <View
                        key={i}
                        style={[st.weekBlock, wk ? { backgroundColor: templateById(wk.typeId).color } : st.weekEmpty]}
                      />
                    );
                  }).reverse()}
                </View>
                <Text style={[st.weekLabel, w.current && { color: colors.accent }]}>{w.current ? tr("цей") : w.label}</Text>
              </View>
            );
          })}
        </View>
      </Card>
    </>
  );

  const recordsEl = prs.length ? (
    <>
      <SectionTitle hint={tr("найсвіжіші")} style={wide ? st.secWide : undefined}>{tr("Рекорди")}</SectionTitle>
      <View style={[st.recGrid, !wide && { marginHorizontal: 16 }]}>
        {prs.map((r) => {
          const ex = exerciseById(r.exerciseId);
          return (
            <Tap key={`${r.exerciseId}${r.date}`} onPress={() => onOpenExercise(r.exerciseId)} style={[st.recTile, wide && { flexBasis: '23%' }]} accessibilityRole="button">
              <Text style={st.recTileBig}>{fmtW(Math.round(r.value * 2) / 2)}<Text style={st.recUnit2}> {tr("кг")}</Text></Text>
              <Text style={st.recName} numberOfLines={2}>{ex?.name ?? r.exerciseId}</Text>
              <Text style={st.recMeta}>{r.kind === '1rm' ? tr("1ПМ") : tr("вага")} · {relativeDay(r.date)}</Text>
            </Tap>
          );
        })}
      </View>
    </>
  ) : null;

  const growth = (
    <>
      {/* 3. Що росте */}
      <SectionTitle hint={tr("за місяць")} style={wide ? st.secWide : undefined}>{tr("Що росте найбільше")}</SectionTitle>
      <Card style={[st.listCard, wide && st.flat]}>
        {growing.length === 0 ? (
          <Text style={[st.note, { padding: 16 }]}>{tr("Поки ніщо не виросло за місяць. Пробуй додавати 2,5 кг або 1 повтор, коли всі підходи даються легко.")}</Text>
        ) : (
          growing.map((x, i) => {
            const ex = exerciseById(x.id)!;
            const u = unitOf(x);
            return (
              <Tap key={x.id} onPress={() => onOpenExercise(x.id)} style={[st.gRow, i < growing.length - 1 && st.divider]} accessibilityRole="button">
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[st.gGroup, { color: groupById(ex.group).color }]}>{groupById(ex.group).name}</Text>
                  <Text style={st.gName} numberOfLines={1}>{ex.name}</Text>
                  <Text style={st.gMeta}>
                    
                    {tr("було")}{' '}{fv(x, x.baseVal ?? 0)} {u} ({formatDay(x.base!.date)}{tr(") → стало")}{' '}{fv(x, x.lastVal)} {u}
                  </Text>
                </View>
                <Text style={st.gUp}>+{fd(x, x.change)} {u}</Text>
              </Tap>
            );
          })
        )}
      </Card>

      {/* 4. Що стоїть */}
      {stuck.length > 0 && (
        <>
          <SectionTitle hint={tr("3 тренування без змін за 2+ тижні")} style={wide ? st.secWide : undefined}>{tr("Стоїть на місці")}</SectionTitle>
          <Card style={[st.listCard, wide && st.flat]}>
            {stuck.map((x, i) => {
              const ex = exerciseById(x.id)!;
              const u = unitOf(x);
              return (
                <Tap key={x.id} onPress={() => onOpenExercise(x.id)} style={[st.gRow, i < stuck.length - 1 && st.divider]} accessibilityRole="button">
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.gGroup, { color: groupById(ex.group).color }]}>{groupById(ex.group).name}</Text>
                    <Text style={st.gName} numberOfLines={1}>{ex.name}</Text>
                    <Text style={st.gMeta}>
                      {fv(x, x.lastVal)} {u}{' '}{tr("три рази поспіль.")}{' '}{tr("Зміни одне: повтори, паузу внизу або порядок вправ.")}
                    </Text>
                  </View>
                  <Icon name="right" size={16} color={colors.faint} />
                </Tap>
              );
            })}
          </Card>
        </>
      )}

    </>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      {onBack ? <Header onBack={onBack} title={tr("Прогрес")} /> : null}
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={wide ? { paddingBottom: insets.bottom + 40, paddingTop: onBack ? 0 : 30 } : { paddingBottom: insets.bottom + 40, paddingTop: onBack ? 0 : 16, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ paddingHorizontal: wide ? 28 : 20 }}>
          <Text style={st.title}>{tr("Прогрес")}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[st.gChips, { paddingHorizontal: wide ? 28 : 16, gap: 6, flexGrow: 1 }]}>
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <Tap key={t.id} onPress={() => { setTab(t.id); scrollRef.current?.scrollTo({ y: 0, animated: false }); }} style={[st.gChip, st.tabChip, on && st.gChipOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                <Text style={[st.gChipText, st.tabText, on && { color: colors.onAccent }]}>{tr(t.name)}</Text>
              </Tap>
            );
          })}
        </ScrollView>

        {tab === 'overview' ? (
          wide ? (
            <View style={{ paddingHorizontal: 28 }}>
              <View style={st.grid}>
                <View style={{ flex: 7, minWidth: 0 }}>
                  <IndexHero index={index} status={status} steps={steps} style={{ marginHorizontal: 0 }} />
                  {nextEl}
                  {young ? null : weeksEl}
                </View>
                <View style={{ flex: 5, minWidth: 0 }}>
                  {overview}
                  {freshEl}
                  {recoveryEl}
                </View>
              </View>
              <ProLock label={tr("Коли час на легкий тиждень")}><DeloadCard flat /></ProLock>
            </View>
          ) : (
            <View>
              <IndexHero index={index} status={status} steps={steps} />
              {overview}
              {freshEl}
              {nextEl}
              {recoveryEl}
              {young ? null : weeksEl}
              <ProLock label={tr("Коли час на легкий тиждень")}><DeloadCard /></ProLock>
            </View>
          )
        ) : null}

        {tab === 'strength' ? (
          <View style={wide ? { paddingHorizontal: 28 } : undefined}>
            <View style={wide ? st.grid : undefined}>
              <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>
                <LevelsCard titled onOpenExercise={onOpenExercise} onNeedWeight={() => setTab('body')} style={wide ? { marginHorizontal: 0 } : undefined} />
                {canGrow ? growth : null}
              </View>
              <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>
                {drivers.length > 1 ? (
                  <>
                    <SectionTitle hint={tr("за 4 тижні")} style={wide ? st.secWide : undefined}>{tr("Сила за групами м’язів")}</SectionTitle>
                    <GroupDrivers list={drivers} style={wide ? { marginHorizontal: 0 } : undefined} />
                  </>
                ) : null}
                <ProLock label={tr("Прогноз цілей: коли візьмеш вагу")}><GoalsCard flat={wide} /></ProLock>
              </View>
            </View>
            {recordsEl}
          </View>
        ) : null}

        {tab === 'muscles' ? (
          wide ? (
            <View style={st.row2}>
              <View style={st.colHalf}><VolumeCard flat /></View>
              <View style={st.colHalf}><ProLock label={tr("Баланс м’язів")}><BalanceCard flat /></ProLock></View>
            </View>
          ) : (
            <>
              <VolumeCard />
              <ProLock label={tr("Баланс м’язів")}><BalanceCard /></ProLock>
            </>
          )
        ) : null}

        {tab === 'body' ? (
          <>
            {onPhotos ? <View style={{ paddingHorizontal: wide ? 28 : 20 }}><ShareTiles onPhotos={onPhotos} /></View> : null}
            <View style={wide ? [st.grid, { paddingHorizontal: 28 }] : undefined}>
              <View style={wide ? { flex: 7, minWidth: 0 } : undefined}>
                <BodyWeightCard wide={wide} />
              </View>
              <View style={wide ? { flex: 5, minWidth: 0 } : undefined}>
                <SectionTitle hint={tr("талія, груди, біцепс")} style={wide ? st.secWide : undefined}>{tr("Заміри тіла")}</SectionTitle>
                <MeasuresCard style={wide ? { marginHorizontal: 0 } : undefined} />
              </View>
            </View>
          </>
        ) : null}

        {tab === 'awards' ? (
          <>
            {onMonth ? <View style={{ paddingHorizontal: wide ? 28 : 20 }}><ShareTiles onMonth={onMonth} /></View> : null}
            <View style={wide ? { paddingHorizontal: 28 } : undefined}>
              <AchievementsCard flat={wide} wide={wide} />
              <ProLock label={tr("Картка року")}><YearCard flat={wide} /></ProLock>
            </View>
          </>
        ) : null}

        {/* Усі вправи: у розділі «Сила» */}
        {tab === 'strength' ? (
        <View style={{ paddingHorizontal: wide ? 28 : 16 }}>
          <SectionTitle hint={`${items.length}`} style={st.secWide}>{tr("Усі вправи")}</SectionTitle>
          <View style={st.exTools}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tr("Знайти вправу")}
              placeholderTextColor={colors.faint}
              style={[st.search, { flex: 1, minWidth: 180 }]}
              accessibilityLabel={tr("Знайти вправу")}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.gChips}>
            {[{ id: 'all', name: tr("Усі"), n: items.length }, ...byGroup.map(({ g, list }) => ({ id: g.id as string, name: g.name, n: list.length }))].map((c) => {
              const on = gFilter === c.id;
              return (
                <Tap key={c.id} onPress={() => { setGFilter(c.id); setShowAll(false); }} style={[st.gChip, on && st.gChipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Text style={[st.gChipText, on && { color: colors.onAccent }]}>{c.name}</Text>
                  <Text style={[st.gChipN, on && { color: colors.onAccent }]}>{c.n}</Text>
                </Tap>
              );
            })}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.gChips, { paddingTop: 0 }]}>
            {([['recent', tr("Нещодавні")], ['often', tr("Найчастіші")], ['up', tr("Ростуть")], ['stall', tr("Стоять")]] as const).map(([id, name]) => {
              const on = sort === id;
              return (
                <Tap key={id} onPress={() => { setSort(id); setShowAll(false); }} style={[st.sChip, on && st.sChipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Text style={[st.sChipText, on && { color: colors.ink }]}>{name}</Text>
                </Tap>
              );
            })}
          </ScrollView>
          {(() => {
            const qq = query.trim().toLowerCase();
            const rate = (x: (typeof items)[number]) => x.change / Math.max(1, x.baseVal ?? 1);
            const sorted = sort === 'often' ? [...items].sort((a, b) => b.count - a.count)
              : sort === 'up' ? items.filter((x) => x.change > 0).sort((a, b) => rate(b) - rate(a))
              : sort === 'stall' ? items.filter((x) => x.stalled)
              : items;
            const pool = sorted.filter((x) => {
              const ex = exerciseById(x.id);
              if (!ex) return false;
              if (gFilter !== 'all' && ex.group !== gFilter) return false;
              return !qq || ex.name.toLowerCase().includes(qq);
            });
            const cap = wide ? 12 : 6;
            const list = showAll || qq ? pool : pool.slice(0, cap);
            if (!pool.length) return <Text style={[st.note, { paddingHorizontal: 0 }]}>{sort === 'stall' && !qq ? tr("Жодна вправа не стоїть на місці.") : sort === 'up' && !qq ? tr("За місяць ще нічого не виросло.") : tr("Нічого не знайдено.")}</Text>;
            return (
              <>
                <View style={st.exGrid}>
                  {list.map((x) => {
                    const ex = exerciseById(x.id)!;
                    const u = unitOf(x);
                    const metric = (s: Session) => (x.usesWeight ? topWeight(s.sets) : bestReps(s.sets));
                    const vals = x.asc.slice(-10).map(metric);
                    const lo = Math.min(...vals);
                    const hi = Math.max(...vals);
                    const pts = vals.map((v, i) => `${vals.length === 1 ? 50 : (i / (vals.length - 1)) * 100},${hi === lo ? 15 : 26 - ((v - lo) / (hi - lo)) * 22}`).join(' ');
                    const trend =
                      x.count < 2 ? { text: tr("нова"), color: colors.faint }
                      : x.change > 0 ? { text: `▲ ${fd(x, x.change)} ${u}`, color: colors.accent }
                      : x.change < 0 ? { text: `▼ ${fd(x, -x.change)} ${u}`, color: colors.down }
                      : { text: tr("без змін"), color: colors.faint };
                    return (
                      <Tap key={x.id} onPress={() => onOpenExercise(x.id)} style={[st.exCard, wide && { flexBasis: '31%' }]} accessibilityRole="button" accessibilityLabel={ex.name}>
                        <View style={st.exTop}>
                          <ExerciseThumb ex={ex} width={40} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={st.exName} numberOfLines={2}>{ex.name}</Text>
                            <Text style={st.exMeta} numberOfLines={1}>{relativeDay(x.last.date)} · {x.count} {x.count === 1 ? tr("раз") : x.count < 5 ? tr("рази") : tr("разів")}</Text>
                          </View>
                        </View>
                        <View style={st.exBottom}>
                          <View>
                            <Text style={st.exBest}>{fv(x, x.best)}<Text style={st.exUnit}> {u}</Text></Text>
                            <Text style={[st.exTrend, { color: trend.color }]}>{trend.text}</Text>
                          </View>
                          <Svg width={96} height={30} viewBox="0 0 100 30" preserveAspectRatio="none">
                            {vals.length > 1 ? (
                              <Polyline points={pts} fill="none" stroke={x.change > 0 ? colors.accent : 'rgba(255,255,255,0.45)'} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
                            ) : (
                              <Circle cx={50} cy={15} r={3} fill="rgba(255,255,255,0.45)" />
                            )}
                          </Svg>
                        </View>
                      </Tap>
                    );
                  })}
                </View>
                {pool.length > cap && !qq ? (
                  <Tap onPress={() => setShowAll(!showAll)} style={st.moreBtn} accessibilityRole="button">
                    <Text style={st.moreText}>{showAll ? tr("Згорнути") : tr("Показати ще {0}", pool.length - cap)}</Text>
                  </Tap>
                ) : null}
              </>
            );
          })()}
        </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Значення вправи: вага в одиницях користувача або повтори */
const fv = (x: { usesWeight: boolean }, v: number) => (x.usesWeight ? fmtW(v) : fmtNum(v));
const fd = (x: { usesWeight: boolean }, v: number) => (x.usesWeight ? num(toWd(v)) : fmtNum(v));

/** Показник за 30 днів і зміна проти попередніх 30 */
function Cmp({ label, now, prev, show, gold }: { label: string; now: number; prev: number; show: boolean; gold?: boolean }) {
  const d = Math.round((now - prev) * 10) / 10;
  return (
    <View style={st.cmp}>
      <Text style={[st.cmpNum, gold && { color: colors.gold }]}>{fmtNum(now)}</Text>
      <Text style={st.cmpLabel}>{label}</Text>
      {show && (now > 0 || prev > 0) && (
        <Text style={[st.cmpDelta, { color: d > 0 ? colors.up : d < 0 ? colors.down : colors.faint }]}>
          {d > 0 ? tr("▲ на {0} більше", fmtNum(d)) : d < 0 ? tr("▼ на {0} менше", fmtNum(-d)) : tr("без змін")}
        </Text>
      )}
    </View>
  );
}

function Total({ n, label, gold }: { n: string; label: string; gold?: boolean }) {
  return (
    <Card style={st.total}>
      <Text style={[st.totalNum, gold && { color: colors.gold }]}>{n}</Text>
      <Text style={st.totalLabel}>{label}</Text>
    </Card>
  );
}

/** Вага тіла: швидкий запис і графік */
function BodyWeightCard({ wide }: { wide?: boolean } = {}) {
  const { bodyweight, setBodyweight, removeBodyweight } = useStore();
  const today = toDateKey();
  const todayEntry = bodyweight.find((b) => b.date === today);
  const [text, setText] = useState('');
  const latest = bodyweight[0];
  const points = [...bodyweight].reverse().slice(-40).map((b) => ({ date: b.date, value: toW(b.kg) }));
  // згладжений тренд: щоденні стрибки від води й солі не показують, куди йде вага
  const trend = points.reduce<number[]>((acc, p2, i) => [...acc, i ? acc[i - 1] + 0.25 * (p2.value - acc[i - 1]) : p2.value], []);
  const daysSpan = points.length > 1 ? (new Date(`${points[points.length - 1].date}T12:00:00`).getTime() - new Date(`${points[0].date}T12:00:00`).getTime()) / 864e5 : 0;
  const rate = points.length >= 4 && daysSpan >= 10 ? ((trend[trend.length - 1] - trend[0]) / daysSpan) * 7 * (isLb() ? 0.4536 : 1) : null;

  const save = () => {
    const n = parseNum(text);
    const kg = n ? fromW(n) : 0;
    if (kg > 20 && kg < 400) {
      setBodyweight(today, Math.round(kg * 100) / 100);
      setText('');
    }
  };

  return (
    <>
      <SectionTitle hint={latest ? tr("востаннє {0}", relativeDay(latest.date)) : undefined} style={wide ? st.secWide : undefined}>{tr("Вага тіла")}</SectionTitle>
      <Card style={[st.card, wide && st.flat]}>
        {points.length >= 2 ? (
          <>
            <ProgressChart points={points} color={colors.gold} unit={tr("кг")} height={wide ? 220 : 150} trend={trend} neutral />
            {rate !== null ? <Text style={st.chartHint}>{Math.abs(rate) < 0.05 ? tr("Вага тримається. Жирна лінія — згладжений тренд без щоденних стрибків.") : tr("Тренд: {0} кг на тиждень. Жирна лінія — згладжена, без щоденних стрибків.", `${rate > 0 ? '+' : '−'}${num(Math.abs(Math.round(toWd(rate) * 10) / 10))}`)}</Text> : null}
          </>
        ) : latest ? (
          <Text style={st.bwBig}>{fmtW(latest.kg)} <Text style={st.bwUnit}>{tr("кг")}</Text></Text>
        ) : (
          <Text style={st.bwEmpty}>{tr("Записуй вагу раз на кілька днів, і тут з'явиться графік.")}</Text>
        )}
        <View style={st.bwRow}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={save}
            placeholder={todayEntry ? tr("Сьогодні {0} кг", fmtW(todayEntry.kg)) : tr("Вага сьогодні, кг")}
            placeholderTextColor={colors.faint}
            keyboardType="decimal-pad"
            style={st.bwInput}
            accessibilityLabel={tr("Вага тіла, кг")}
          />
          <Button label={todayEntry ? tr("Оновити") : tr("Записати")} onPress={save} style={{ height: 48, paddingHorizontal: 20 }} disabled={parseNum(text) === null} />
        </View>
        {todayEntry && (
          <Tap onPress={() => removeBodyweight(today)} hitSlop={8} style={{ marginTop: 10 }}>
            <Text style={st.bwRemove}>{tr("Прибрати запис за сьогодні")}</Text>
          </Tap>
        )}
      </Card>
    </>
  );
}

type Metric = 'weight' | '1rm' | 'volume';

/** Одна вправа: рекорди, графік і вся історія */
export function ExerciseScreen({ exerciseId, onBack, onOpenDay }: { exerciseId: string; onBack: () => void; onOpenDay: (date: string) => void }) {
  const { exerciseById, historyOf, notes } = useStore();
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 1000;
  const [metricId, setMetricId] = useState<Metric>('1rm');
  const [rangeRaw, setRange] = useState<'3' | '6' | '12' | 'all'>('all');
  const proLocked = useProLocked();
  // без Pro графік показує останні 3 місяці
  const range = proLocked ? '3' : rangeRaw;
  const [allHist, setAllHist] = useState(false);
  const ex = exerciseById(exerciseId);
  const hist = historyOf(exerciseId);
  const [about, setAbout] = useState(hist.length === 0);
  if (!ex) return null;
  const g = groupById(ex.group);
  const usesWeight = hist.some((s) => topWeight(s.sets) > 0);
  const unit = usesWeight ? tr("кг") : ex.timed ? tr("с") : tr("повт");
  const base = (s: Session) => (usesWeight ? topWeight(s.sets) : bestReps(s.sets));
  const bestS = hist.reduce<Session | undefined>((b, s) => (!b || base(s) > base(b) ? s : b), undefined);
  const volS = hist.reduce<Session | undefined>((b, s) => (!b || volume(s.sets) > volume(b.sets) ? s : b), undefined);
  const rmS = hist.reduce<Session | undefined>((b, s) => (!b || fairRM(s.sets) > fairRM(b.sets) ? s : b), undefined);

  const showMetrics = usesWeight && !ex.timed;
  // найбільша вага, з якою зроблено щонайменше стільки повторів
  const repBests = [1, 3, 5, 8, 10, 12, 15]
    .map((n) => {
      let w = 0;
      let date = '';
      for (const h of hist) for (const x of workSets(h.sets)) if (x.reps >= n && x.weight > w) { w = x.weight; date = h.date; }
      return { n, w, date };
    })
    .filter((b, i, all) => b.w > 0 && (i === all.length - 1 || all[i + 1].w < b.w || all[i + 1].w === 0) );
  const mode: Metric = showMetrics ? metricId : 'weight';
  const metric = (s: Session) =>
    mode === '1rm' ? Math.round(toW(fairRM(s.sets)) * 2) / 2 : mode === 'volume' ? Math.round(toV(volume(s.sets))) : usesWeight ? toW(base(s)) : base(s);
  const chartUnit = mode === 'weight' ? unit : tr("кг");
  const prDates = new Set(computePRs(hist).map((x) => x.date));
  const asc = [...hist].reverse();
  const spanDays = asc.length > 1 ? (new Date(`${asc[asc.length - 1].date}T12:00:00`).getTime() - new Date(`${asc[0].date}T12:00:00`).getTime()) / 864e5 : 0;
  const from = range === 'all' ? '' : toDateKey(addDays(new Date(), -Number(range) * 30.5));
  const inRange = asc.filter((s) => s.date >= from);
  const points = (inRange.length >= 2 ? inRange : asc).slice(-60).map((s) => {
    const top = topStats(s.sets);
    return { date: s.date, value: metric(s), mark: prDates.has(s.date), note: usesWeight ? `${fmtW(topWeight(s.sets))} ${tr("кг")} × ${top.best}` : undefined };
  });
  const allBest = asc.length ? Math.max(...asc.map(metric)) : undefined;

  // один рядок зверху: що відбувається з цією вправою
  const last = hist[0];
  const tail = hist.slice(0, 3);
  const gap = (a: string, b: string) => (new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 864e5;
  const stalled = tail.length === 3 && gap(tail[2].date, last.date) >= 14 && tail.every((s) => base(s) === base(last)) && tail.every((s) => topStats(s.sets).best <= topStats(last.sets).best);
  const next = last && !ex.timed ? suggestNext(last.sets, ex.timed, equipOf(ex.id) === 'dumbbell') : null;
  const say =
    !last ? null
    : stalled ? { tone: '#FFB020', icon: 'timer' as const, text: tr("Три тренування на {0} {1} без змін. Зміни одне: повтори, паузу внизу або порядок вправ.", usesWeight ? fmtW(base(last)) : fmtNum(base(last)), unit) }
    : prDates.has(last.date) ? { tone: colors.gold, icon: 'trophy' as const, text: tr("Останнього разу був рекорд. Тримай цю вагу, поки всі підходи не стануть рівними.") }
    : hist.length === 1 ? { tone: colors.muted, icon: 'zap' as const, text: tr("Перший запис. Після другого тренування тут з'явиться графік.") }
    : null;

  const aboutEl = (
    <View style={{ gap: 12 }}>
      <ExerciseArt ex={ex} />
      <ExerciseHowTo ex={ex} />
      <Card style={{ padding: 16, gap: 14 }}>
        <Text style={st.musclesTitle}>{tr("Задіяні м’язи")}</Text>
        <ExerciseMuscles ex={ex} />
      </Card>
    </View>
  );

  const shownHist = allHist ? hist : hist.slice(0, 10);
  const dataEl = (
    <>
      {say ? (
        <View style={[st.say, { borderColor: alpha(say.tone, 0.45) }]}>
          <Icon name={say.icon} size={16} color={say.tone} />
          <Text style={st.sayText}>{say.text}</Text>
        </View>
      ) : null}
      {next && usesWeight ? (
        <View style={st.say}>
          <Icon name="right" size={16} color={colors.accent} />
          <Text style={st.sayText}><Text style={{ color: colors.ink, fontWeight: '700' }}>{tr("Наступного разу:")} {fmtW(next.weight)} {tr("кг")} × {next.reps}.</Text> {next.reason}</Text>
        </View>
      ) : null}

      {points.length >= 2 && (
        <>
          {showMetrics && (
            <View style={{ marginTop: 14 }}>
              <Segmented
                options={[
                  { id: '1rm' as Metric, label: tr("Сила (≈1ПМ)") },
                  { id: 'weight' as Metric, label: tr("Вага") },
                  { id: 'volume' as Metric, label: tr("Об'єм") },
                ]}
                value={metricId}
                onChange={setMetricId}
              />
            </View>
          )}
          <Card style={{ padding: 16, marginTop: 10 }}>
            <ProgressChart points={points} color={g.color} unit={chartUnit} height={wide ? 300 : 170} best={allBest} />
            {spanDays > 90 ? (
              <View style={st.ranges}>
                {([['3', tr("3 міс")], ['6', tr("6 міс")], ['12', tr("Рік")], ['all', tr("Усе")]] as const).map(([id, name]) => (
                  <Tap key={id} onPress={() => (proLocked && id !== '3' ? openPro() : setRange(id))} style={[st.sChip, range === id && st.sChipOn]} accessibilityRole="button" accessibilityState={{ selected: range === id }}>
                    <Text style={[st.sChipText, range === id && { color: colors.ink }]}>{name}</Text>
                  </Tap>
                ))}
              </View>
            ) : null}
            {mode === '1rm' ? <Text style={st.chartHint}>{tr("Розрахунковий максимум на 1 повтор за найкращим підходом дня. Золоті точки — рекорди.")}</Text> : null}
          </Card>
        </>
      )}

      {bestS && (
        <View style={st.recs3}>
          <View style={st.rec3}>
            <Text style={st.recLabel}>{usesWeight ? tr("Найбільша вага") : tr("Найкращий підхід")}</Text>
            <Text style={st.rec3Big}>{usesWeight ? fmtW(base(bestS)) : fmtNum(base(bestS))}<Text style={st.recUnit}> {unit}</Text></Text>
            <Text style={st.recDate}>{formatDayShort(bestS.date)}</Text>
          </View>
          {showMetrics && rmS ? (
            <View style={st.rec3}>
              <Text style={st.recLabel}>{tr("Максимум ≈")}</Text>
              <Text style={st.rec3Big}>{fmtW(Math.round(fairRM(rmS.sets) * 2) / 2)}<Text style={st.recUnit}> {tr("кг")}</Text></Text>
              <Text style={st.recDate}>{formatDayShort(rmS.date)}</Text>
            </View>
          ) : null}
          {usesWeight && volS ? (
            <View style={st.rec3}>
              <Text style={st.recLabel}>{tr("Найбільший об'єм")}</Text>
              <Text style={st.rec3Big}>{fmtInt(toV(volume(volS.sets)))}<Text style={st.recUnit}> {tr("кг")}</Text></Text>
              <Text style={st.recDate}>{formatDayShort(volS.date)}</Text>
            </View>
          ) : null}
        </View>
      )}

      {showMetrics && repBests.length > 1 ? (
        <View style={{ marginTop: 18 }}>
          <Text style={st.musclesTitle}>{tr("Кращі підходи за повторами")}</Text>
          <View style={st.repRow}>
            {repBests.map((b) => (
              <View key={b.n} style={st.repTile}>
                <Text style={st.repN}>{b.n === 1 ? tr("1 повтор") : tr("{0}+ повт.", b.n)}</Text>
                <Text style={st.repW}>{fmtW(b.w)}<Text style={st.recUnit}> {tr("кг")}</Text></Text>
                <Text style={st.repD}>{formatDayShort(b.date)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {notes[exerciseId] ? (
        <Card style={{ padding: 16, marginTop: 12, flexDirection: 'row', gap: 10 }}>
          <Icon name="note" size={18} color={colors.muted} />
          <Text style={st.noteText}>{notes[exerciseId]}</Text>
        </Card>
      ) : null}

      {hist.length ? (
        <>
          <Text style={[st.musclesTitle, { marginTop: 22, marginBottom: 10 }]}>{tr("Історія")}</Text>
          <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
            {shownHist.map((s, i) => (
              <View key={s.id} style={[st.histRow, i < shownHist.length - 1 && st.histDivider]}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={st.histDate} onPress={() => onOpenDay(s.date)}>{formatDayShort(s.date)}</Text>
                    {prDates.has(s.date) ? <View style={st.prBadge}><Icon name="trophy" size={11} color={colors.gold} /><Text style={st.prText}>{tr("рекорд")}</Text></View> : null}
                  </View>
                  <Text style={st.histSets}>{fmtSets(s.sets, ex.timed)}</Text>
                </View>
                {hist[i + 1] && <Delta value={usesWeight ? toWd(base(s) - base(hist[i + 1])) : base(s) - base(hist[i + 1])} unit={unit} />}
              </View>
            ))}
          </Card>
          {hist.length > 10 ? (
            <Tap onPress={() => setAllHist(!allHist)} style={st.moreBtn} accessibilityRole="button">
              <Text style={st.moreText}>{allHist ? tr("Згорнути") : tr("Показати всі {0}", hist.length)}</Text>
            </Tap>
          ) : null}
        </>
      ) : null}
    </>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={tr("Вправа")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View style={{ paddingHorizontal: wide ? 28 : 20 }}>
          <View style={st.groupRow}>
            <Text style={[st.groupName, { color: g.color }]}>{g.name}</Text>
          </View>
          <Text style={st.exTitle}>{ex.name}</Text>
          <Text style={st.lead}>{hist.length ? `${countOf(hist.length, 'запис', 'записи', 'записів')} · ${tr("востаннє {0}", relativeDay(hist[0].date))}` : tr("Ще не робив цю вправу.")}</Text>
        </View>
        {wide ? (
          <View style={[st.grid, { paddingHorizontal: 28, marginTop: 18 }]}>
            <View style={{ flex: 5, minWidth: 0 }}>{aboutEl}</View>
            <View style={{ flex: 7, minWidth: 0 }}>{dataEl}</View>
          </View>
        ) : (
          <View style={{ paddingHorizontal: 16, marginTop: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
            {dataEl}
            <Tap onPress={() => setAbout(!about)} style={st.aboutBtn} accessibilityRole="button" accessibilityState={{ expanded: about }}>
              <Text style={st.musclesTitle}>{tr("Про вправу")}</Text>
              <Text style={st.aboutHint}>{tr("як виконувати, які м’язи")}</Text>
              <Icon name={about ? 'down' : 'right'} size={18} color={colors.muted} />
            </Tap>
            {about ? aboutEl : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  say: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, marginTop: 8 },
  sayText: { flex: 1, color: colors.muted, fontSize: 14, lineHeight: 20 },
  ranges: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  chartHint: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: 10 },
  recs3: { flexDirection: 'row', gap: 8, marginTop: 12 },
  rec3: { flex: 1, minWidth: 0, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, gap: 2 },
  rec3Big: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, letterSpacing: -0.4 },
  prBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, height: 18, borderRadius: 9, backgroundColor: alpha(colors.gold, 0.14) },
  prText: { color: colors.gold, fontSize: 11, fontWeight: '700' },
  aboutBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, marginBottom: 12, paddingVertical: 8 },
  aboutHint: { flex: 1, color: colors.faint, fontSize: 13 },
  grid: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  sChip: { paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  sChipOn: { backgroundColor: colors.surfaceHi, borderColor: colors.faint },
  sChipText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  musclesTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 18 },
  cols: { flexDirection: 'row', alignItems: 'flex-start', gap: 20, paddingHorizontal: 28 },
  secWide: { paddingHorizontal: 0 },
  flat: { marginHorizontal: 0 },
  note: { color: colors.faint, fontSize: 13, lineHeight: 19, paddingHorizontal: 20, marginTop: 10 },
  cmpRow: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, columnGap: 10, marginHorizontal: 16 },
  panel: { padding: 18, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  gGroup: { fontSize: 11, fontWeight: '800', marginBottom: 1 },
  cmp: { flexBasis: 0, flexGrow: 1, minWidth: 140 },
  kpiWide: {},
  exTools: { flexDirection: 'row', gap: 10 },
  gChips: { gap: 8, paddingVertical: 12 },
  gChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  gChipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  repRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  repTile: { flexGrow: 1, flexBasis: 96, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  repN: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  repW: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, marginTop: 2 },
  repD: { color: colors.faint, fontSize: 11, marginTop: 2 },
  tabChip: { height: 38, paddingHorizontal: 9, borderRadius: 19, flexGrow: 1, justifyContent: 'center' },
  tabText: { fontSize: 14 },
  gChipText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  gChipN: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  exGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  exCard: { flexBasis: '100%', flexGrow: 1, minWidth: 0, padding: 12, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, gap: 10 },
  exTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exName: { color: colors.ink, fontSize: 14, fontWeight: '700', lineHeight: 18 },
  exMeta: { color: colors.faint, fontSize: 12, marginTop: 2 },
  exBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
  exBest: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  exUnit: { color: colors.muted, fontSize: 12 },
  exTrend: { fontSize: 12, fontWeight: '700', marginTop: 1 },
  recGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  recTile: { flexBasis: '47%', flexGrow: 1, minWidth: 0, padding: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, gap: 4 },
  recTileBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  recUnit2: { color: colors.muted, fontSize: 13 },
  recName: { color: colors.ink, fontSize: 13, fontWeight: '700', lineHeight: 17, minHeight: 34 },
  recMeta: { color: colors.faint, fontSize: 12, fontWeight: '600' },
  row2: { flexDirection: 'row', alignItems: 'stretch', gap: 20, paddingHorizontal: 28 },
  colHalf: { flex: 1, minWidth: 0 },
  shareRow: { flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  shareText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  cmpNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 30, letterSpacing: -1, lineHeight: 33 },
  cmpLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: 2 },
  cmpDelta: { fontSize: 12, fontWeight: '800', marginTop: 8 },
  weeks: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  week: { flex: 1, alignItems: 'center', gap: 6 },
  weekCount: { color: colors.ink, fontFamily: fonts.display, fontSize: 13 },
  weekStack: { width: '100%', maxWidth: 46, gap: 4 },
  weekBlock: { height: 18, borderRadius: 5 },
  weekEmpty: { borderWidth: 1.5, borderColor: colors.line, borderStyle: 'dashed' },
  weekLabel: { color: colors.faint, fontSize: 11, fontWeight: '700' },
  legend: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: 14 },
  listCard: { marginHorizontal: 16, overflow: 'hidden' },
  gRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  gDot: { width: 10, height: 10, borderRadius: 5 },
  gName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  gMeta: { color: colors.muted, fontSize: 13, marginTop: 3, lineHeight: 18 },
  gUp: { color: colors.up, fontFamily: fonts.display, fontSize: 14 },
  prIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: alpha(colors.gold, 0.12), alignItems: 'center', justifyContent: 'center' },
  prVal: { color: colors.ink, fontFamily: fonts.display, fontSize: 17 },
  prUnit: { color: colors.muted, fontSize: 9, fontFamily: fonts.displaySemi },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, marginBottom: 8 },
  groupHeadText: { color: colors.muted, fontFamily: fonts.display, fontSize: 15 },
  groupCount: { color: colors.faint, fontSize: 13, fontWeight: '700' },
  moreBtn: { alignSelf: 'center', marginTop: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  moreText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  best: { color: colors.ink, fontFamily: fonts.display, fontSize: 16 },
  bestLabel: { color: colors.faint, fontSize: 11, fontWeight: '700', marginTop: -2 },
  trend: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  title: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 32, letterSpacing: 0.3, lineHeight: 36 },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 21, marginTop: 4, maxWidth: 560 },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 16, marginTop: 18 },
  total: { flexGrow: 1, flexBasis: '45%', minWidth: 120, paddingVertical: 12, paddingHorizontal: 14 },
  totalNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 19, lineHeight: 22 },
  totalLabel: { color: colors.muted, fontSize: 12, marginTop: 1 },
  search: { height: 46, borderRadius: 12, backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: 16, fontSize: 16 },
  empty: { color: colors.muted, fontSize: 15, lineHeight: 22, paddingHorizontal: 20, marginTop: 24 },
  once: { color: colors.muted, fontSize: 13 },
  bwBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.6 },
  bwUnit: { fontSize: 13, color: colors.muted, fontFamily: fonts.displayMedium },
  bwEmpty: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  bwRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  bwInput: { flex: 1, minWidth: 0, height: 48, borderRadius: 12, backgroundColor: colors.surfaceHi, color: colors.ink, paddingHorizontal: 14, fontSize: 16 },
  bwRemove: { color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
  groupRow: { flexDirection: 'row', alignItems: 'center' },
  groupDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  groupName: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  exTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 27, letterSpacing: 0.3, lineHeight: 30, marginTop: 6 },
  records: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginTop: 18, flexWrap: 'wrap' },
  rec: { flex: 1, minWidth: 150, padding: 16 },
  recHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  recLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  recBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.6, lineHeight: 29, marginTop: 4 },
  recUnit: { fontSize: 13, color: colors.muted, fontFamily: fonts.displayMedium },
  recDate: { color: colors.muted, fontSize: 13 },
  card: { marginHorizontal: 16, padding: 16 },
  noteText: { color: colors.ink, fontSize: 14, lineHeight: 20, flex: 1 },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  histDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  histDate: { color: colors.muted, fontSize: 13 },
  histSets: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 14, marginTop: 2 },
});

/** Дві плитки: підсумок місяця картинкою і фото прогресу */
function ShareTiles({ onMonth, onPhotos }: { onMonth?: () => void; onPhotos?: () => void }) {
  return (
    <View style={st.shareRow}>
      {onMonth ? (
        <Tap onPress={onMonth} style={st.shareBtn} accessibilityRole="button">
          <Icon name="upload" size={16} color={colors.accent} />
          <Text style={st.shareText}>{tr("Підсумок місяця для сторіс")}</Text>
        </Tap>
      ) : null}
      {onPhotos ? (
        <Tap onPress={onPhotos} style={st.shareBtn} accessibilityRole="button">
          <Icon name="user" size={16} color={colors.accent} />
          <Text style={st.shareText}>{tr("Фото прогресу")}</Text>
        </Tap>
      ) : null}
    </View>
  );
}

const sh = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 16 },
  tile: { flex: 1, minWidth: 0, height: 150, borderRadius: 22, overflow: 'hidden', padding: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, justifyContent: 'space-between' },
  cap: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  big: { color: colors.ink, fontFamily: fonts.display, fontSize: 34, letterSpacing: -1.2, lineHeight: 38 },
  unit: { fontSize: 18, color: colors.muted },
  meta: { color: colors.muted, fontSize: 12, fontWeight: '600' },
});
