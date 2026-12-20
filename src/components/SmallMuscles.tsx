// «Дрібні м'язи» в тренуванні: прес, шия, передпліччя й подібне, де вагу ніхто не рахує.
// Один дотик ставить позначку, що сьогодні робив; під назвою видно, коли було востаннє.
// У підсумку дня й на головній ці позначки показуються як «Додатково».
import React, { useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { extras } from '../data/templates';
import { regionsOf, type Region } from '../data/muscleRegions';
import { useStore } from '../store';
import { alpha, colors, radius } from '../theme';
import { tr } from '../i18n';
import { relativeDay, workSets } from '../utils';
import { Icon } from './Icon';
import { Tap } from './ui';

/** Якому м'язу відповідає позначка: щоб «востаннє» рахувало й звичайні вправи на нього */
const REGION: Record<string, Region> = { abs: 'abs', obliques: 'obliques', neck: 'neck', forearms: 'forearms', calves: 'calves', traps: 'traps', lowerback: 'lowerBack', hips: 'hips' };
const DAY = 86400000;

export function SmallMuscles({ date }: { date: string }) {
  const { workouts, sessions, exerciseById, workoutOn, toggleExtra } = useStore();
  const wide = useWindowDimensions().width >= 900;
  const on = workoutOn(date)?.extras ?? [];

  // коли востаннє робив до цього дня: позначкою або звичайною вправою на цей м'яз
  const last = useMemo(() => {
    const m: Record<string, string> = {};
    const put = (id: string, d: string) => { if (d < date && (!m[id] || m[id] < d)) m[id] = d; };
    for (const w of workouts) for (const id of w.extras ?? []) put(id, w.date);
    const byRegion = Object.fromEntries(Object.entries(REGION).map(([id, r]) => [r, id]));
    for (const s of sessions) {
      if (s.date >= date || !workSets(s.sets).length) continue;
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      for (const [r, k] of Object.entries(regionsOf(ex))) if (k >= 1 && byRegion[r]) put(byRegion[r], s.date);
    }
    return m;
  }, [workouts, sessions, exerciseById, date]);

  const per = wide ? 4 : 2;
  const lines: (typeof extras)[] = [];
  for (let k = 0; k < extras.length; k += per) lines.push(extras.slice(k, k + per));

  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={st.title}>{tr("Дрібні м’язи")}</Text>
        <Text style={st.hint}>{tr("без ваги, просто відміть")}</Text>
      </View>
      <View style={st.grid}>
        {lines.map((line, i) => (
          <View key={i} style={st.line}>
            {line.map((x) => {
              const done = on.includes(x.id);
              const ago = last[x.id] ? Math.round((Date.parse(date) - Date.parse(last[x.id])) / DAY) : -1;
              const sub = done ? tr("зроблено") : ago < 0 ? tr("ще не робив") : relativeDay(last[x.id], date);
              // давно не робив: легкий натяк золотом
              const due = !done && ago >= 7;
              return (
                <Tap
                  key={x.id}
                  onPress={() => toggleExtra(date, x.id)}
                  style={[st.tile, done && st.tileOn]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: done }}
                  accessibilityLabel={x.label}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[st.name, done && { color: colors.accent }]} numberOfLines={1}>{x.label}</Text>
                    <Text style={[st.sub, due && { color: alpha(colors.accent, 0.8) }]} numberOfLines={1}>{sub}</Text>
                  </View>
                  <View style={[st.check, done && st.checkOn]}>
                    {done ? <Icon name="check" size={14} color={colors.onAccent} stroke={3.2} /> : null}
                  </View>
                </Tap>
              );
            })}
            {Array.from({ length: per - line.length }, (_, q) => <View key={q} style={[st.tile, st.blank]} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: radius.l, backgroundColor: colors.surface, borderWidth: 1, borderColor: alpha(colors.line, 0.6) },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 2, paddingBottom: 10 },
  title: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '800' },
  hint: { color: colors.faint, fontSize: 12 },
  grid: { gap: 8 },
  line: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 54, paddingHorizontal: 12, borderRadius: 14, backgroundColor: alpha('#FFFFFF', 0.04), borderWidth: 1, borderColor: 'transparent' },
  tileOn: { borderColor: alpha(colors.accent, 0.5), backgroundColor: alpha(colors.accent, 0.08) },
  blank: { backgroundColor: 'transparent' },
  name: { color: colors.ink, fontSize: 14.5, fontWeight: '700' },
  sub: { color: colors.faint, fontSize: 12, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: alpha(colors.muted, 0.45), alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
