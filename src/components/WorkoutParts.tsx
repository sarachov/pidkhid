import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayFull, dayMini, dayTag, dayTemplates, DayTemplate, extraNames, freeDay, templateById } from '../data/templates';
import { useStore, Workout } from '../store';
import { colors, fonts, radius } from '../theme';
import { countOf, topStats, formatDayShort, relativeDay, toDateKey, topWeight, WorkSet } from '../utils';
import { Icon } from './Icon';
import { dayMark, Mark } from './Mark';
import { Delta, Tap } from './ui';
import { toWd, tr } from '../i18n';

/** Різниця з минулим разом: спершу робоча вага, якщо однакова, то найкращий підхід */
export function SetsDelta({ sets, prev, timed }: { sets: WorkSet[]; prev?: WorkSet[]; timed?: boolean }) {
  if (!prev) return <Text style={{ color: colors.muted, fontSize: 13 }}>{tr("вперше")}</Text>;
  const a = topStats(sets);
  const b = topStats(prev);
  if (a.top !== b.top) return <Delta value={toWd(a.top - b.top)} unit={tr("кг")} />;
  const dr = a.best !== b.best ? a.best - b.best : a.reps - b.reps;
  return <Delta value={dr} unit={timed ? tr("с") : tr("повт")} />;
}

/** Кількість вправ і підходів по датах */
export function useDayStats() {
  const { sessions } = useStore();
  return useMemo(() => {
    const m = new Map<string, { exercises: number; sets: number }>();
    for (const s of sessions) {
      const cur = m.get(s.date) ?? { exercises: 0, sets: 0 };
      cur.exercises += 1;
      cur.sets += s.sets.length;
      m.set(s.date, cur);
    }
    return m;
  }, [sessions]);
}

/** Який день наступний за колом 1 → 2 → 3 → 1 перед вказаною датою */
export function useSuggestedType(date: string) {
  const { workouts } = useStore();
  const prevMain = workouts.find((w) => w.date < date && w.typeId !== 'free');
  const order = dayTemplates.map((t) => t.id);
  return prevMain ? order[(order.indexOf(prevMain.typeId) + 1) % order.length] : order[0];
}

export function workoutSummary(w: Workout, stats?: { exercises: number; sets: number }) {
  return (
    [
      stats ? `${countOf(stats.exercises, 'вправа', 'вправи', 'вправ')}, ${countOf(stats.sets, 'підхід', 'підходи', 'підходів')}` : '',
      w.extras?.length ? extraNames(w.extras) : '',
    ]
      .filter(Boolean)
      .join(' + ') || tr("Ще порожньо")
  );
}

/** Картка тренування для списків */
export function WorkoutCard({
  workout,
  onPress,
  active,
  showDate = true,
}: {
  workout: Workout;
  onPress: () => void;
  active?: boolean;
  showDate?: boolean;
}) {
  const stats = useDayStats();
  const t = templateById(workout.typeId);
  return (
    <Tap onPress={onPress} style={[st.wCard, active && st.wCardActive]} accessibilityRole="button">
      <View style={st.mark}><Mark color={t.color} label={dayMark(t)} icon="check" /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {showDate && <Text style={st.wDate}>{formatDayShort(workout.date)}</Text>}
        <Text style={st.wName} numberOfLines={1}>
          {dayFull(t)}
        </Text>
        <Text style={st.meta}>{workoutSummary(workout, stats.get(workout.date))}</Text>
      </View>
      <Icon name="right" size={20} color={colors.faint} />
    </Tap>
  );
}

/** Вибір типу тренування на дату: три твої дні + вільне */
export function TypePicker({ date, onPicked }: { date: string; onPicked: () => void }) {
  const { workouts, startWorkout, program } = useStore();
  const suggested = useSuggestedType(date);
  // без своєї програми показуємо лише вільне тренування, а не чужі дні
  const noProgram = !program && !workouts.some((w) => w.typeId !== 'free');
  const today = toDateKey();
  const start = (t: DayTemplate) => {
    startWorkout(date, t.id);
    onPicked();
  };
  return (
    <View style={st.cards}>
      {(noProgram ? [] : dayTemplates).map((t) => {
        const last = workouts.find((w) => w.typeId === t.id && w.date < date);
        return (
          <Tap key={t.id} onPress={() => start(t)} style={st.typeCard} accessibilityRole="button" accessibilityLabel={dayFull(t)}>
            <View style={st.mark}><Mark color={t.color} label={dayMark(t)} size={44} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {t.id === suggested ? <Text style={[st.typeShort, { color: colors.accent }]}>{tr("Наступний за чергою")}</Text> : null}
              <Text style={st.typeName}>{dayFull(t)}</Text>
              <Text style={st.meta}>{last ? tr("Востаннє {0}", relativeDay(last.date, today)) : tr("Ще не було")}</Text>
            </View>
            <Icon name="plus" size={24} color={colors.ink} />
          </Tap>
        );
      })}
      <Tap onPress={() => start(freeDay)} style={st.freeCard} accessibilityRole="button">
        <Text style={st.freeText}>{tr("Інше тренування, без плану")}</Text>
      </Tap>
    </View>
  );
}

const st = StyleSheet.create({
  cards: { gap: 10 },
  typeCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.l, borderWidth: 1, borderColor: colors.hair,
    paddingVertical: 16, paddingRight: 16, minHeight: 92,
  },
  bar: { width: 0 },
  mark: { marginLeft: 14, marginRight: 14 },
  typeHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typeShort: { fontFamily: fonts.displaySemi, fontSize: 13 },
  typeName: { color: colors.ink, fontFamily: fonts.display, fontSize: 17, lineHeight: 20, marginTop: 2 },
  meta: { color: colors.muted, fontSize: 13, marginTop: 4 },
  plus: { color: colors.ink, fontSize: 30, fontWeight: '300', marginLeft: 8 },
  freeCard: {
    borderRadius: 14, borderWidth: 1, borderColor: colors.line, borderStyle: 'dashed',
    paddingVertical: 14, alignItems: 'center',
  },
  freeText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  wCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.l, borderWidth: 1, borderColor: colors.hair, paddingVertical: 12, paddingRight: 14 },
  wCardActive: { backgroundColor: colors.surfaceHi },
  wDate: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  wName: { color: colors.ink, fontSize: 16, fontWeight: '600', marginTop: 2 },
  chev: { color: colors.faint, fontSize: 26, marginLeft: 8 },
});
