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
import { buildVerdicts, groupChanges, strengthIndex, trainingStatus } from '../progressIndex';
import { GroupDrivers, RecoveryCard } from '../components/ProgressExtras';
import { LevelsCard, MeasuresCard, WeekReport } from '../components/ProgressMore';
import { cardioMinutes } from '../components/Cardio';
import { Button, Card, Delta, Header, SectionTitle, Segmented, Tap } from '../components/ui';
import { ExerciseArt, ExerciseHowTo, ExerciseMuscles, ExerciseThumb } from '../components/ExerciseArt';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Session, useStore } from '../store';
import { templateById } from '../data/templates';
import { alpha, colors, fonts, groupById, groups } from '../theme';
import {
  addDays, best1RM, bestReps, computePRs, weekStart, fmtInt, fmtNum, fmtSets, formatDay, formatDayShort, parseNum, relativeDay, toDateKey, topWeight,
  volume, workSets,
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
export function ProgressScreen({ onBack, onOpenExercise, onMonth, onPhotos }: { onBack?: () => void; onOpenExercise: (id: string) => void; onMonth?: () => void; onPhotos?: () => void }) {
  const { sessions, workouts, exerciseById, settings, activities } = useStore();
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= 1000;
  const [query, setQuery] = useState('');
  const scrollRef = useRef<any>(null);
  // з Качка на головному відкриваємо одразу нагороди
  const [tab, setTab] = useState<TabId>(() => (takeProgressFocus() === 'ach' ? 'awards' : 'overview'));
  const [gFilter, setGFilter] = useState<string>('all');
  const [period, setPeriod] = useState<'7' | '30' | '90' | '365'>('30');
  const [showAll, setShowAll] = useState(false);
  const today = toDateKey();

  /** По кожній вправі: історія, рекорд, зміна за місяць, чи стоїть на місці */
  const items = useMemo(() => {
    const by = new Map<string, Session[]>();
    for (const s of sessions) if (workSets(s.sets).length) by.set(s.exerciseId, [...(by.get(s.exerciseId) ?? []), s]);
    const cut = toDateKey(addDays(new Date(), -28));
    return [...by.entries()]
      .map(([id, list]) => {
        const asc = [...list].sort((a, b) => (a.date < b.date ? -1 : 1));
        const last = asc[asc.length - 1];
        const usesWeight = asc.some((s) => topWeight(s.sets) > 0);
        const metric = (s: Session) => (usesWeight ? topWeight(s.sets) : bestReps(s.sets));
        const base = [...asc].reverse().find((s) => s.date <= cut && s !== last) ?? (asc.length > 1 ? asc[0] : undefined);
        const tail = asc.slice(-3);
        const stalled = tail.length === 3 && tail.every((s) => metric(s) === metric(last)) && tail.every((s) => topStats(s.sets).best <= topStats(last.sets).best);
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
    const days = Number(period);
    const a = toDateKey(addDays(new Date(), -(days - 1)));
    const b = toDateKey(addDays(new Date(), -(days * 2 - 1)));
    const sum = (from: string, to: string) => {
      const ss = sessions.filter((s) => s.date >= from && s.date <= to);
      return {
        workouts: workouts.filter((w) => w.date >= from && w.date <= to).length,
        sets: ss.reduce((n, s) => n + workSets(s.sets).length, 0),
        tons: ss.reduce((n, s) => n + volume(s.sets), 0) / 1000,
        prs: computePRs(sessions).filter((p) => p.date >= from && p.date <= to).length,
        cardio: cardioMinutes(activities, from, to),
      };
    };
    const prevTo = toDateKey(addDays(new Date(), -days));
    return { now: sum(a, today), prev: sum(b, prevTo), hasPrev: sessions.some((s) => s.date < a) };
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
  const index = useMemo(() => strengthIndex(sessions), [sessions]);
  const verdicts = useMemo(
    () => buildVerdicts({
      items, sessions, workouts, weeklyGoal: settings.weeklyGoal, index,
      nameOf: (id) => exerciseById(id)?.name,
      groupOf: (id) => exerciseById(id)?.group,
    }),
    [items, sessions, workouts, settings.weeklyGoal, index, exerciseById],
  );
  const status = useMemo(() => trainingStatus({ index, sessions, workouts, weeklyGoal: settings.weeklyGoal }), [index, sessions, workouts, settings.weeklyGoal]);
  const drivers = useMemo(() => groupChanges(sessions, (id) => exerciseById(id)?.group), [sessions, exerciseById]);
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
        </View>
        <BodyWeightCard />
      </View>
    );
  }

  const n = compare.now;
  const p = compare.prev;

  const overview = (
    <>
      {/* 1. Як тренуєшся */}
      <SectionTitle hint={tr("проти попередніх")} style={wide ? st.secWide : undefined}>{tr("Як тренуєшся")}</SectionTitle>
      <View style={[{ marginBottom: 10 }, !wide && { marginHorizontal: 16 }, wide && { maxWidth: 460 }]}>
        <Segmented
          options={[{ id: '7', label: tr("7 днів") }, { id: '30', label: tr("30 днів") }, { id: '90', label: tr("90 днів") }, { id: '365', label: tr("Рік") }]}
          value={period}
          onChange={setPeriod}
        />
      </View>
      <View style={[st.cmpRow, st.panel, wide && st.flat, wide && st.kpiWide]}>
        <Cmp label={tr("тренувань")} now={n.workouts} prev={p.workouts} show={compare.hasPrev} />
        <Cmp label={tr("робочих підходів")} now={n.sets} prev={p.sets} show={compare.hasPrev} />
        <Cmp label={isLb() ? tr("тисяч фунтів піднято") : tr("тонн піднято")} now={toT(Math.round(n.tons * 10) / 10)} prev={toT(Math.round(p.tons * 10) / 10)} show={compare.hasPrev} />
        <Cmp label={tr("нових рекордів")} now={n.prs} prev={p.prs} show={compare.hasPrev} gold />
        {n.cardio + p.cardio > 0 ? <Cmp label={tr("хвилин кардіо")} now={n.cardio} prev={p.cardio} show={compare.hasPrev} /> : null}
      </View>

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
      <SectionTitle hint={tr("за місяць")} style={wide ? st.secWide : undefined}>{tr("Що росте")}</SectionTitle>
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
          <SectionTitle hint={tr("3 тренування без змін")} style={wide ? st.secWide : undefined}>{tr("Стоїть на місці")}</SectionTitle>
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
                      {fv(x, x.lastVal)} {u}{' '}{tr("три рази поспіль.")}{' '}{x.usesWeight ? tr("Спробуй +2,5 кг або +1 повтор.") : tr("Спробуй +1–2 повтори.")}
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
          <View style={wide ? { paddingHorizontal: 28 } : undefined}>
            <IndexHero index={index} status={status} style={wide ? { marginHorizontal: 0 } : undefined} />
            {drivers.length > 1 ? (
              <>
                <SectionTitle hint={tr("за 4 тижні")} style={wide ? st.secWide : undefined}>{tr("Що рухає індекс")}</SectionTitle>
                <GroupDrivers list={drivers} style={wide ? { marginHorizontal: 0 } : undefined} />
              </>
            ) : null}
            {verdicts.length ? (
              <>
                <SectionTitle hint={tr("за твоїми записами")} style={wide ? st.secWide : undefined}>{tr("Що робити далі")}</SectionTitle>
                <Verdicts list={verdicts} onOpenExercise={onOpenExercise} style={wide ? { marginHorizontal: 0 } : undefined} />
              </>
            ) : null}
            <SectionTitle hint={tr("зараз")} style={wide ? st.secWide : undefined}>{tr("Відновлення м’язів")}</SectionTitle>
            <RecoveryCard style={wide ? { marginHorizontal: 0 } : undefined} />
            <SectionTitle hint={tr("проти тижня перед ним")} style={wide ? st.secWide : undefined}>{tr("Звіт тижня")}</SectionTitle>
            <WeekReport style={wide ? { marginHorizontal: 0 } : undefined} />
            {overview}
            {weeksEl}
            <DeloadCard flat={wide} />
          </View>
        ) : null}

        {tab === 'strength' ? (
          <View style={wide ? { paddingHorizontal: 28 } : undefined}>
            <SectionTitle hint={tr("відносно ваги тіла")} style={wide ? st.secWide : undefined}>{tr("Рівень сили")}</SectionTitle>
            <LevelsCard onOpenExercise={onOpenExercise} onNeedWeight={() => setTab('body')} style={wide ? { marginHorizontal: 0 } : undefined} />
            {recordsEl}
            {growth}
            <GoalsCard flat={wide} />
          </View>
        ) : null}

        {tab === 'muscles' ? (
          wide ? (
            <View style={st.row2}>
              <View style={st.colHalf}><VolumeCard flat /></View>
              <View style={st.colHalf}><BalanceCard flat /></View>
            </View>
          ) : (
            <>
              <VolumeCard />
              <BalanceCard />
            </>
          )
        ) : null}

        {tab === 'body' ? (
          <>
            {onPhotos ? <View style={{ paddingHorizontal: wide ? 28 : 20 }}><ShareTiles onPhotos={onPhotos} /></View> : null}
            <View style={wide ? { paddingHorizontal: 28, maxWidth: 720 } : undefined}>
              <BodyWeightCard wide={wide} />
              <SectionTitle hint={tr("талія, груди, біцепс")} style={wide ? st.secWide : undefined}>{tr("Заміри тіла")}</SectionTitle>
              <MeasuresCard style={wide ? { marginHorizontal: 0 } : undefined} />
            </View>
          </>
        ) : null}

        {tab === 'awards' ? (
          <>
            {onMonth ? <View style={{ paddingHorizontal: wide ? 28 : 20 }}><ShareTiles onMonth={onMonth} /></View> : null}
            <View style={wide ? { paddingHorizontal: 28 } : undefined}>
              <AchievementsCard flat={wide} wide={wide} />
              <YearCard flat={wide} />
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
          {(() => {
            const qq = query.trim().toLowerCase();
            const pool = items.filter((x) => {
              const ex = exerciseById(x.id);
              if (!ex) return false;
              if (gFilter !== 'all' && ex.group !== gFilter) return false;
              return !qq || ex.name.toLowerCase().includes(qq);
            });
            const cap = wide ? 12 : 6;
            const list = showAll || qq ? pool : pool.slice(0, cap);
            if (!pool.length) return <Text style={[st.note, { paddingHorizontal: 0 }]}>{tr("Нічого не знайдено.")}</Text>;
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
      {show && (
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
  const points = [...bodyweight].reverse().slice(-20).map((b) => ({ date: b.date, value: toW(b.kg) }));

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
          <ProgressChart points={points} color={colors.gold} unit={tr("кг")} />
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
  const [metricId, setMetricId] = useState<Metric>('weight');
  const ex = exerciseById(exerciseId);
  const hist = historyOf(exerciseId);
  if (!ex) return null;
  const g = groupById(ex.group);
  const usesWeight = hist.some((s) => topWeight(s.sets) > 0);
  const unit = usesWeight ? tr("кг") : ex.timed ? tr("с") : tr("повт");
  const base = (s: Session) => (usesWeight ? topWeight(s.sets) : bestReps(s.sets));
  const bestS = hist.reduce<Session | undefined>((b, s) => (!b || base(s) > base(b) ? s : b), undefined);
  const volS = hist.reduce<Session | undefined>((b, s) => (!b || volume(s.sets) > volume(b.sets) ? s : b), undefined);
  const rmS = hist.reduce<Session | undefined>((b, s) => (!b || best1RM(s.sets) > best1RM(b.sets) ? s : b), undefined);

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
  const metric = (s: Session) =>
    metricId === '1rm' && showMetrics ? toW(best1RM(s.sets)) : metricId === 'volume' && showMetrics ? Math.round(toV(volume(s.sets))) : usesWeight ? toW(base(s)) : base(s);
  const chartUnit = metricId === 'weight' || !showMetrics ? unit : tr("кг");
  const points = [...hist].reverse().slice(-16).map((s) => ({ date: s.date, value: metric(s) }));

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={tr("Вправа")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View style={{ paddingHorizontal: 20 }}>
          <View style={st.groupRow}>
            <Text style={[st.groupName, { color: g.color }]}>{g.name}</Text>
          </View>
          <Text style={st.exTitle}>{ex.name}</Text>
          <Text style={st.lead}>{countOf(hist.length, 'запис', 'записи', 'записів')}</Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <ExerciseArt ex={ex} />
          <ExerciseHowTo ex={ex} />
          <Card style={[st.card, { gap: 14 }]}>
            <Text style={st.musclesTitle}>{tr("Задіяні м’язи")}</Text>
            <ExerciseMuscles ex={ex} />
          </Card>
        </View>

        {bestS && (
          <View style={st.records}>
            <Card style={st.rec}>
              <View style={st.recHead}>
                <Icon name="trophy" size={15} color={colors.gold} />
                <Text style={st.recLabel}>{usesWeight ? tr("Найбільша вага") : tr("Найкращий підхід")}</Text>
              </View>
              <Text style={st.recBig}>{usesWeight ? fmtW(base(bestS)) : fmtNum(base(bestS))} <Text style={st.recUnit}>{unit}</Text></Text>
              <Text style={st.recDate}>{formatDay(bestS.date)}</Text>
            </Card>
            {showMetrics && rmS && (
              <Card style={st.rec}>
                <View style={st.recHead}>
                  <Icon name="zap" size={15} color={g.color} />
                  <Text style={st.recLabel}>{tr("Розрахунковий максимум")}</Text>
                </View>
                <Text style={st.recBig}>{fmtW(Math.round(best1RM(rmS.sets) * 2) / 2)} <Text style={st.recUnit}>{tr("кг")}</Text></Text>
                <Text style={st.recDate}>{tr("на 1 повтор,")}{' '}{formatDay(rmS.date)}</Text>
              </Card>
            )}
            {usesWeight && volS && (
              <Card style={st.rec}>
                <View style={st.recHead}>
                  <Icon name="layers" size={15} color={colors.muted} />
                  <Text style={st.recLabel}>{tr("Найбільший об'єм")}</Text>
                </View>
                <Text style={st.recBig}>{fmtInt(toV(volume(volS.sets)))} <Text style={st.recUnit}>{tr("кг")}</Text></Text>
                <Text style={st.recDate}>{formatDay(volS.date)}</Text>
              </Card>
            )}
          </View>
        )}

        {showMetrics && repBests.length > 1 ? (
          <View style={{ paddingHorizontal: 20, marginTop: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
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
          <Card style={[st.card, { marginTop: 12, flexDirection: 'row', gap: 10 }]}>
            <Icon name="note" size={18} color={colors.muted} />
            <Text style={st.noteText}>{notes[exerciseId]}</Text>
          </Card>
        ) : null}

        {points.length >= 2 && (
          <>
            <SectionTitle>{tr("Графік")}</SectionTitle>
            {showMetrics && (
              <View style={{ paddingHorizontal: 16, marginBottom: 10 }}>
                <Segmented
                  options={[
                    { id: 'weight' as Metric, label: tr("Вага") },
                    { id: '1rm' as Metric, label: tr("1ПМ") },
                    { id: 'volume' as Metric, label: tr("Об'єм") },
                  ]}
                  value={metricId}
                  onChange={setMetricId}
                />
              </View>
            )}
            <Card style={st.card}>
              <ProgressChart points={points} color={g.color} unit={chartUnit} />
            </Card>
          </>
        )}

        <SectionTitle>{tr("Історія")}</SectionTitle>
        <Card style={st.card}>
          {hist.map((s, i) => (
            <View key={s.id} style={[st.histRow, i < hist.length - 1 && st.histDivider]}>
              <View style={{ flex: 1 }}>
                <Text style={st.histDate} onPress={() => onOpenDay(s.date)}>{formatDayShort(s.date)}</Text>
                <Text style={st.histSets}>{fmtSets(s.sets, ex.timed)}</Text>
              </View>
              {hist[i + 1] && <Delta value={usesWeight ? toWd(base(s) - base(hist[i + 1])) : base(s) - base(hist[i + 1])} unit={unit} />}
            </View>
          ))}
        </Card>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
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
