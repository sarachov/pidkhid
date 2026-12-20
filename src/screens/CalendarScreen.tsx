import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Header, SectionTitle, Tap } from '../components/ui';
import { TypePicker, useDayStats, WorkoutCard, workoutSummary } from '../components/WorkoutParts';
import { SoftGlow } from '../components/Glow';
import { dayFull, dayMini, dayTag, dayTemplates, templateById } from '../data/templates';
import { useStore } from '../store';
import { CardioCard } from '../components/Cardio';
import { alpha, colors, fonts, groupById, textOn } from '../theme';
import { countOf, dayTitle, fmtNum, fmtSets, formatDayLong, fromDateKey, toDateKey, volume } from '../utils';
import { toT, tr } from '../i18n';

const monthNames = [tr("Січень"), tr("Лютий"), tr("Березень"), tr("Квітень"), tr("Травень"), tr("Червень"), tr("Липень"), tr("Серпень"), tr("Вересень"), tr("Жовтень"), tr("Листопад"), tr("Грудень")];
const monthsLoc = [tr("січні"), tr("лютому"), tr("березні"), tr("квітні"), tr("травні"), tr("червні"), tr("липні"), tr("серпні"), tr("вересні"), tr("жовтні"), tr("листопаді"), tr("грудні")];
const weekLetters = [tr("Пн"), tr("Вт"), tr("Ср"), tr("Чт"), tr("Пт"), tr("Сб"), tr("Нд")];

/** Календар тренувань: місяць сіткою, вибраний день під нею */
export function CalendarScreen({ onBack, onOpenDay }: { onBack?: () => void; onOpenDay: (date: string) => void }) {
  const { workouts, sessions, exerciseById, activities, program } = useStore();
  const noProgram = !program && !workouts.some((w) => w.typeId !== 'free');
  const cardioDays = new Set(activities.map((a) => a.date));
  const wide = useWindowDimensions().width >= 1000;
  const phone = !wide;
  const stats = useDayStats();
  const insets = useSafeAreaInsets();
  const today = toDateKey();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const byDate = new Map(workouts.map((w) => [w.date, w]));
  const y = month.getFullYear();
  const m = month.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7; // скільки клітинок до 1-го числа (тиждень з понеділка)
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toDateKey(new Date(y, m, i + 1))),
  ];
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));

  const monthKey = toDateKey(month).slice(0, 7);
  // заплановане наперед і порожнє тренування ще не тренування: рахуємо лише дні з записаними підходами
  const inMonth = workouts.filter((w) => w.date.startsWith(monthKey) && sessions.some((s) => s.date === w.date));
  const counts = dayTemplates.map((t) => ({ t, n: inMonth.filter((w) => w.typeId === t.id).length })).filter((x) => x.n);

  const shift = (n: number) => setMonth(new Date(y, m + n, 1));
  const sel = byDate.get(selected);

  if (wide || phone) {
    const tonsOn = (d: string) => sessions.filter((x) => x.date === d).reduce((n, x) => n + volume(x.sets), 0) / 1000;
    const monthTons = inMonth.reduce((n, w) => n + tonsOn(w.date), 0);
    const prevKey = toDateKey(new Date(y, m - 1, 1)).slice(0, 7);
    const prevCount = workouts.filter((w) => w.date.startsWith(prevKey)).length;
    const weeksInMonth = rows.length;
    const allTypes = [...new Set(inMonth.map((w) => w.typeId))].map((id) => ({ t: templateById(id), n: inMonth.filter((w) => w.typeId === id).length })).sort((a, b) => b.n - a.n);
    const maxN = Math.max(1, ...allTypes.map((x) => x.n));
    const selSessions = sessions.filter((x) => x.date === selected);
    const selT = sel ? templateById(sel.typeId) : null;
    return (
      <ScrollView contentContainerStyle={phone ? { paddingTop: insets.top + 16, paddingBottom: 28, paddingHorizontal: 12, width: '100%', maxWidth: 560, alignSelf: 'center' } : { paddingTop: 30, paddingBottom: 56, paddingHorizontal: 28 }}>
        <View style={[c.head, phone && cq.head]}>
          <View style={{ flex: 1 }}>
            <Text style={[c.title, phone && cq.title]}>{monthNames[m]} <Text style={c.year}>{y}</Text></Text>
            <Text style={[c.lead, phone && cq.lead]}>{tr("Натисни на день, щоб побачити, що робив, або запланувати тренування.")}</Text>
          </View>
          <View style={c.nav}>
            <Tap onPress={() => shift(-1)} style={c.navBtn} accessibilityLabel={tr("Попередній місяць")}><Icon name="left" size={18} color={colors.ink} /></Tap>
            {(() => {
              // «Сьогодні» підсвічена лише коли ти пішов на інший місяць або вибрав інший день — як кнопка «повернутись»
              const now = new Date();
              const away = y !== now.getFullYear() || m !== now.getMonth() || selected !== today;
              return (
                <Tap disabled={!away} onPress={() => { setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelected(today); }} style={[c.navToday, !away && c.navTodayOff]} accessibilityRole="button" accessibilityState={{ disabled: !away }}>
                  <Text style={[c.navTodayText, !away && c.navTodayTextOff]}>{tr("Сьогодні")}</Text>
                </Tap>
              );
            })()}
            <Tap onPress={() => shift(1)} style={c.navBtn} accessibilityLabel={tr("Наступний місяць")}><Icon name="right" size={18} color={colors.ink} /></Tap>
          </View>
        </View>

        <View style={[c.cols, phone && cq.cols]}>
          <View style={[c.gridCard, phone && cq.gridCard]}>
            <View style={c.row}>
              {weekLetters.map((l, i) => <Text key={l} style={[c.wl, phone && cq.wl, i > 4 && { color: colors.faint }]}>{l}</Text>)}
            </View>
            {rows.map((r, ri) => (
              <View key={ri} style={c.row}>
                {r.map((d, ci) => {
                  if (!d) return <View key={ci} style={c.cell} />;
                  const w = byDate.get(d);
                  const t = w ? templateById(w.typeId) : null;
                  const isToday = d === today;
                  const isSel = d === selected;
                  const st2 = stats.get(d);
                  const tons = w ? tonsOn(d) : 0;
                  return (
                    <Tap key={d} onPress={() => setSelected(d)} style={c.cell} accessibilityLabel={`${formatDayLong(d)}${t ? `, ${t.name}` : ''}`}>
                      <View style={[c.tile, phone && cq.tile, t && (st2 ? { backgroundColor: alpha(t.color, 0.13), borderColor: alpha(t.color, 0.35) } : { borderColor: alpha(t.color, 0.45), borderStyle: 'dashed' }), isSel && c.tileSel, d > today && !t && { opacity: 0.5 }]}>
                        <View style={[c.tileTop, phone && cq.tileTop]}>
                          <View style={[c.numWrap, isToday && { backgroundColor: colors.accent }]}>
                            <Text style={[c.num, isToday && { color: colors.onAccent }]}>{Number(d.slice(8))}</Text>
                          </View>
                          {cardioDays.has(d) ? <Icon name="zap" size={12} color={colors.accent} /> : null}
                        </View>
                        {t ? (
                          <>
                            <Text style={[c.tName, phone && cq.tName, { color: t.color }]} numberOfLines={phone ? 1 : 2}>{t.id === 'free' ? (phone ? tr("віл.") : tr("Вільне")) : phone ? dayMini(t) : dayFull(t)}</Text>
                            <Text style={[c.tMeta, phone && cq.tMeta]} numberOfLines={1}>{st2 ? countOf(st2.exercises, 'вправа', 'вправи', 'вправ') : d >= today ? tr("у плані") : tr("без записів")}</Text>
                          </>
                        ) : null}
                      </View>
                    </Tap>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={[c.side, phone && cq.side]}>
            {/* Вибраний день */}
            <View style={[c.panel, phone && cq.panel]}>
              {selT ? <SoftGlow color={selT.color} cx="100%" cy="0%" r="90%" opacity={0.35} /> : null}
              <Text style={c.cap}>{dayTitle(selected, today)}</Text>
              <Text style={c.panelDate}>{formatDayLong(selected)}</Text>
              {sel && selT ? (
                <>
                  <View style={c.typeRow}>
                    <Text style={[c.typeName, { color: selT.color }]}>{selT.name}</Text>
                  </View>
                  <Text style={c.sum}>{workoutSummary(sel, stats.get(selected))}{tonsOn(selected) ? tr(", {0} т", fmtNum(toT(Math.round(tonsOn(selected) * 10) / 10))) : ''}</Text>
                  <View style={c.exList}>
                    {selSessions.slice(0, 8).map((x) => {
                      const ex = exerciseById(x.exerciseId);
                      return (
                        <View key={x.id} style={c.exRow}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={c.exName} numberOfLines={1}>{ex?.name ?? x.exerciseId}</Text>
                            <Text style={c.exSets} numberOfLines={1}>{fmtSets(x.sets, ex?.timed)}</Text>
                          </View>
                        </View>
                      );
                    })}
                    {selSessions.length > 8 ? <Text style={c.exSets}>{tr("і ще")}{' '}{selSessions.length - 8}</Text> : null}
                    {!selSessions.length ? <Text style={c.exSets}>{tr("Вправи ще не записані.")}</Text> : null}
                  </View>
                  <Tap onPress={() => onOpenDay(selected)} style={c.open} accessibilityRole="button">
                    <Text style={c.openText}>{tr("Відкрити тренування")}</Text>
                    <Icon name="right" size={16} color="#0B0B10" />
                  </Tap>
                </>
              ) : (
                <>
                  <Text style={[c.sum, { marginBottom: 14 }]}>
                    {selected > today ? tr("Цей день ще попереду. Можна заздалегідь вибрати тренування:") : selected === today ? tr("Сьогодні ще не тренувався. Вибери, яке буде:") : tr("Цього дня тренування не записане. Вибери, яке було:")}
                  </Text>
                  <TypePicker date={selected} onPicked={() => onOpenDay(selected)} />
                </>
              )}
              {selected <= today ? <CardioCard date={selected} style={{ marginHorizontal: 0, marginTop: 14 }} /> : null}
            </View>

            {/* Підсумок місяця */}
            <View style={[c.panel, phone && cq.panel]}>
              <Text style={c.cap}>{tr("Підсумок місяця")}</Text>
              <View style={c.kpis}>
                <View style={{ flex: 1 }}>
                  <Text style={c.kpiN}>{inMonth.length}</Text>
                  <Text style={c.kpiL}>{countOf(inMonth.length, 'тренування', 'тренування', 'тренувань').replace(/^\d+\s/, '')}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={c.kpiN}>{fmtNum(toT(Math.round(monthTons * 10) / 10))}<Text style={c.kpiU}>{' '}{tr("т")}</Text></Text>
                  <Text style={c.kpiL}>{tr("піднято")}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={c.kpiN}>{fmtNum(Math.round((inMonth.length / weeksInMonth) * 10) / 10)}</Text>
                  <Text style={c.kpiL}>{tr("на тиждень")}</Text>
                </View>
              </View>
              {prevCount > 0 ? (
                <Text style={[c.delta, { color: inMonth.length >= prevCount ? colors.up : colors.muted }]}>
                  {inMonth.length === prevCount ? tr("Стільки ж, як у {0}", monthsLoc[(m + 11) % 12]) : tr("{0} {1} {2}, ніж у {3} ({4})", inMonth.length > prevCount ? tr("▲ на") : tr("▼ на"), Math.abs(inMonth.length - prevCount), inMonth.length > prevCount ? tr("більше") : tr("менше"), monthsLoc[(m + 11) % 12], prevCount)}
                </Text>
              ) : null}
              <View style={{ gap: 10, marginTop: 16 }}>
                {allTypes.map(({ t, n }) => (
                  <View key={t.id}>
                    <View style={c.typeBarHead}>
                      <Text style={c.typeBarName} numberOfLines={1}>{t.id === 'free' ? tr("Вільне тренування") : t.name}</Text>
                      <Text style={c.typeBarN}>{n}</Text>
                    </View>
                    <View style={c.track}><View style={[c.fill, { width: `${(n / maxN) * 100}%`, backgroundColor: t.color }]} /></View>
                  </View>
                ))}
                {!allTypes.length ? <Text style={c.exSets}>{tr("У цьому місяці ще не було тренувань.")}</Text> : null}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={tr("Календар тренувань")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View style={st.monthRow}>
          <Tap onPress={() => shift(-1)} style={st.arrow} accessibilityLabel={tr("Попередній місяць")}>
            <Icon name="left" size={26} />
          </Tap>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={st.month}>{monthNames[m]}</Text>
            <Text style={st.year}>{y}</Text>
          </View>
          <Tap onPress={() => shift(1)} style={st.arrow} accessibilityLabel={tr("Наступний місяць")}>
            <Icon name="right" size={26} />
          </Tap>
        </View>

        <View style={st.grid}>
          <View style={st.row}>
            {weekLetters.map((l) => (
              <Text key={l} style={st.wl}>{l}</Text>
            ))}
          </View>
          {rows.map((r, ri) => (
            <View key={ri} style={st.row}>
              {r.map((d, ci) => {
                if (!d) return <View key={ci} style={st.cell} />;
                const w = byDate.get(d);
                const t = w ? templateById(w.typeId) : null;
                const isToday = d === today;
                const isSel = d === selected;
                return (
                  <Tap key={d} onPress={() => setSelected(d)} style={st.cell} accessibilityLabel={`${formatDayLong(d)}${t ? `, ${dayFull(t)}` : ''}`}>
                    <View
                      style={[
                        st.cellInner,
                        t && { backgroundColor: t.color },
                        isToday && !t && { borderColor: colors.ink },
                        isSel && st.cellSel,
                      ]}
                    >
                      <Text style={[st.cellNum, t && { color: textOn(t.color) }, d > today && !t && { color: colors.faint }]}>
                        {Number(d.slice(8))}
                      </Text>
                      {t && <Text style={[st.cellType, { color: textOn(t.color) }]}>{t.id === 'free' ? '•' : dayMini(t)}</Text>}
                      {cardioDays.has(d) ? <View style={[st.cardioDot, t && { backgroundColor: textOn(t.color) }]} /> : null}
                    </View>
                  </Tap>
                );
              })}
            </View>
          ))}
        </View>

        <View style={st.legend}>
          {(noProgram ? [] : dayTemplates).map((t) => (
            <View key={t.id} style={st.legendItem}>
              <View style={[st.legendDot, { backgroundColor: t.color }]} />
              <Text style={st.legendText}>{dayFull(t)}</Text>
            </View>
          ))}
        </View>
        <Text style={st.monthSummary}>
          {inMonth.length
            ? tr("{0} за місяць{1}", countOf(inMonth.length, 'тренування', 'тренування', 'тренувань'), counts.length ? ': ' + counts.map((x) => `${dayTag(x.t)} ×${x.n}`).join(', ') : '')
            : tr("У цьому місяці ще не було тренувань")}
        </Text>

        <SectionTitle>{dayTitle(selected, today)}, {formatDayLong(selected).split(', ')[1]}</SectionTitle>
        <View style={{ paddingHorizontal: 16 }}>
          {sel ? (
            <WorkoutCard workout={sel} onPress={() => onOpenDay(selected)} showDate={false} />
          ) : (
            <>
              <Text style={st.noWorkout}>
                {selected > today
                  ? tr("Цей день ще попереду. Можна заздалегідь вибрати тренування.")
                  : selected === today
                    ? tr("Сьогодні ще не тренувався. Вибери, яке буде:")
                    : tr("Цього дня тренування не записане. Вибери, яке було:")}
              </Text>
              <TypePicker date={selected} onPicked={() => onOpenDay(selected)} />
            </>
          )}
        </View>
        {selected <= today ? <CardioCard date={selected} style={{ marginTop: 12 }} /> : null}
        {fromDateKey(selected).getMonth() !== m && (
          <Tap onPress={() => setMonth(new Date(fromDateKey(selected).getFullYear(), fromDateKey(selected).getMonth(), 1))} style={st.backTo}>
            <Text style={st.backToText}>{tr("Показати місяць вибраного дня")}</Text>
          </Tap>
        )}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, marginTop: 4 },
  arrow: { width: 48, height: 56, alignItems: 'center', justifyContent: 'center' },
  arrowText: { color: colors.ink, fontSize: 40, lineHeight: 42, marginTop: -4 },
  month: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 26, letterSpacing: 0.3, lineHeight: 29 },
  year: { color: colors.muted, fontSize: 14 },
  grid: { marginHorizontal: 12, marginTop: 10, padding: 8, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  row: { flexDirection: 'row' },
  wl: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '600', paddingVertical: 6 },
  cell: { flex: 1, aspectRatio: 1, maxHeight: 78, padding: 3 },
  cellInner: {
    flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: 'transparent',
  },
  cellSel: { borderColor: colors.ink, borderWidth: 2 },
  cardioDot: { position: 'absolute', top: 5, right: 5, width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  cellNum: { color: colors.ink, fontFamily: fonts.displaySemi, fontSize: 13 },
  cellType: { color: colors.bg, fontSize: 11, fontWeight: '800', marginTop: -2 },
  legend: { paddingHorizontal: 20, marginTop: 14, gap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendText: { color: colors.muted, fontSize: 13 },
  monthSummary: { color: colors.ink, fontSize: 14, fontWeight: '600', paddingHorizontal: 20, marginTop: 12 },
  noWorkout: { color: colors.muted, fontSize: 15, lineHeight: 21, marginBottom: 12 },
  backTo: { alignSelf: 'center', marginTop: 16 },
  backToText: { color: colors.ink, fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
});


const c = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', gap: 20 },
  title: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 40, lineHeight: 46, letterSpacing: 0.3 },
  year: { color: colors.faint, fontFamily: fonts.displaySemi },
  lead: { color: colors.muted, fontSize: 15, marginTop: 6 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  navBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  navToday: { height: 38, paddingHorizontal: 16, borderRadius: 19, justifyContent: 'center', backgroundColor: colors.surfaceHi },
  navTodayText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  navTodayOff: { backgroundColor: 'transparent' },
  navTodayTextOff: { color: colors.faint },
  cols: { flexDirection: 'row', gap: 20, marginTop: 24, alignItems: 'flex-start' },
  gridCard: { flex: 1, minWidth: 0, padding: 14, borderRadius: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  row: { flexDirection: 'row' },
  wl: { flex: 1, color: colors.muted, fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 8 },
  cell: { flex: 1, padding: 4 },
  tile: {
    height: 104, borderRadius: 16, padding: 10, overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.025)', borderWidth: 1, borderColor: 'transparent',
  },
  tileSel: { borderColor: colors.ink, borderWidth: 1.5 },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  numWrap: { minWidth: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  num: { color: colors.ink, fontFamily: fonts.displaySemi, fontSize: 14 },
  tons: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  tName: { fontSize: 13, lineHeight: 17, fontWeight: '800', marginTop: 'auto' },
  tMeta: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 2 },
  side: { width: 360, gap: 16 },
  panel: { padding: 22, borderRadius: 28, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  cap: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  panelDate: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 24, lineHeight: 30, letterSpacing: 0.3, marginTop: 4 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  typeDot: { width: 10, height: 10, borderRadius: 5 },
  typeName: { color: colors.ink, fontSize: 16, fontWeight: '800', flex: 1 },
  sum: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  exList: { marginTop: 14, gap: 10 },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exDot: { width: 7, height: 7, borderRadius: 4 },
  exName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  exSets: { color: colors.faint, fontSize: 13, marginTop: 1 },
  open: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: 24, backgroundColor: colors.ink, marginTop: 18 },
  openText: { color: '#0B0B10', fontSize: 14, fontWeight: '800' },
  kpis: { flexDirection: 'row', gap: 10, marginTop: 12 },
  kpiN: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 30, lineHeight: 36, letterSpacing: 0.3 },
  kpiU: { color: colors.muted, fontSize: 15, fontFamily: fonts.displaySemi },
  kpiL: { color: colors.faint, fontSize: 12, fontWeight: '600' },
  delta: { fontSize: 13, fontWeight: '700', marginTop: 10 },
  typeBarHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 6 },
  typeBarName: { color: colors.ink, fontSize: 13, fontWeight: '600', flex: 1 },
  typeBarN: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});

/** Календар на телефоні */
const cq = StyleSheet.create({
  head: { flexDirection: 'column', alignItems: 'flex-start', gap: 12, paddingHorizontal: 4 },
  title: { fontSize: 30, lineHeight: 36, letterSpacing: -1.1 },
  lead: { fontSize: 13 },
  cols: { flexDirection: 'column', alignItems: 'stretch', gap: 14, marginTop: 16 },
  gridCard: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', padding: 6, borderRadius: 22 },
  wl: { paddingHorizontal: 0, textAlign: 'center' },
  tile: { height: 54, borderRadius: 12, padding: 0, alignItems: 'center', justifyContent: 'center' },
  tileTop: { justifyContent: 'center' },
  tName: { fontSize: 10, lineHeight: 12, marginTop: 2 },
  tMeta: { display: 'none' },
  side: { width: '100%' },
  panel: { padding: 18, borderRadius: 22 },
});
