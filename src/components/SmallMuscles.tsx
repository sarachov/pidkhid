// «Дрібні м'язи» в тренуванні: прес, шия, передпліччя й подібне, де вагу ніхто не рахує.
// Натиск на м'яз відкриває лише його вправи з картинками; дотик до вправи ставить позначку «зробив».
// Позначки лежать у workout.extras як «м'яз:вправа» (стара позначка без вправи — просто «м'яз»)
// і показуються в підсумку дня як «Додатково».
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { extras } from '../data/templates';
import { useStore } from '../store';
import { alpha, colors, radius } from '../theme';
import { tr } from '../i18n';
import { relativeDay, workSets } from '../utils';
import { ExerciseThumb } from './ExerciseArt';
import { Icon } from './Icon';
import { Tap } from './ui';

/** Вправи кожного м'яза, найуживаніші перші */
const LIST: Record<string, string[]> = {
  abs: ['crunch', 'hanging-raise', 'cable-crunch', 'machine-crunch', 'captain-chair', 'ab-wheel', 'lying-raise', 'plank'],
  obliques: ['cable-side-bend', 'bb-standing-twist', 'bicycle', 'side-bend', 'russian-twist', 'woodchop', 'side-plank'],
  lowback: ['hyperext', 'back-ext-machine', 'good-morning', 'reverse-hyper'],
  neck: ['neck-flex', 'neck-ext', 'neck-side', 'neck-harness', 'neck-machine'],
  traps: ['bb-shrug', 'db-shrug', 'cable-shrug', 'machine-shrug'],
  reardelt: ['face-pull', 'reverse-pec', 'rear-delt', 'cable-rear'],
  rotators: ['cuban-press', 'external-rotation', 'internal-rotation'],
  forearms: ['cable-wrist-curl', 'behind-wrist-curl', 'wrist-curl', 'wrist-ext', 'cable-reverse-curl', 'wrist-roller'],
  grip: ['farmer-hold', 'gripper'],
  calves: ['calf-raise', 'calf-seated', 'db-calf-raise', 'bb-calf', 'calf-leg-press'],
  hips: ['adductor', 'cable-adduction'],
  abductors: ['abductor', 'side-abduction', 'cable-kickback'],
};
const DAY = 86400000;

export function SmallMuscles({ date, onOpen }: { date: string; onOpen: (id: string) => void }) {
  const { workouts, sessions, exerciseById, workoutOn, toggleExtra } = useStore();
  const wide = useWindowDimensions().width >= 900;
  const [open, setOpen] = useState<string | null>(null);
  const on = workoutOn(date)?.extras ?? [];

  // коли востаннє робив до цього дня і якою вправою: за позначками та за звичайними вправами з підходами
  const { last, lastEx } = useMemo(() => {
    const last: Record<string, string> = {};
    const lastEx: Record<string, string> = {};
    const put = (m: string, d: string, ex?: string) => {
      if (d >= date) return;
      if (!last[m] || last[m] < d) last[m] = d;
      if (ex && (!lastEx[m + '@'] || lastEx[m + '@'] <= d)) { lastEx[m + '@'] = d; lastEx[m] = ex; }
    };
    for (const w of workouts) for (const e of w.extras ?? []) { const [m, ex] = e.split(':'); put(m, w.date, ex); }
    const owner: Record<string, string> = {};
    for (const [m, ids] of Object.entries(LIST)) for (const id of ids) owner[id] ??= m;
    for (const s of sessions) if (owner[s.exerciseId] && workSets(s.sets).length) put(owner[s.exerciseId], s.date, s.exerciseId);
    return { last, lastEx };
  }, [workouts, sessions, date]);

  const per = wide ? 3 : 2;
  const out: React.ReactNode[] = [];
  for (let k = 0; k < extras.length; k += per) {
    const line = extras.slice(k, k + per);
    out.push(
      <View key={'l' + k} style={st.line}>
        {line.map((x) => {
          const mine = on.filter((e) => e === x.id || e.startsWith(x.id + ':'));
          const done = mine.length > 0;
          const isOpen = open === x.id;
          const names = mine.map((e) => exerciseById(e.split(':')[1] ?? '')?.name).filter(Boolean) as string[];
          const ago = last[x.id] ? Math.round((Date.parse(date) - Date.parse(last[x.id])) / DAY) : -1;
          const sub = done ? (names.length ? names.join(', ') : tr("зроблено")) : ago < 0 ? tr("ще не робив") : relativeDay(last[x.id], date);
          const pic = exerciseById(mine.map((e) => e.split(':')[1]).find(Boolean) ?? lastEx[x.id] ?? LIST[x.id]?.[0] ?? '');
          return (
            <Tap
              key={x.id}
              onPress={() => setOpen(isOpen ? null : x.id)}
              style={[st.tile, done && st.tileDone, isOpen && st.tileOpen]}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={done ? tr("{0}: зроблено", x.label) : x.label}
            >
              <View style={st.thumbBox}>
                <View style={st.thumb}>{pic ? <ExerciseThumb ex={pic} width={40} /> : null}</View>
                {done ? <View style={st.badge}><Icon name="check" size={11} color={colors.onAccent} stroke={3.4} /></View> : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[st.name, done && { color: colors.accent }]} numberOfLines={1}>{x.label}</Text>
                <Text style={[st.sub, !done && ago >= 7 && { color: alpha(colors.accent, 0.8) }]} numberOfLines={1}>{sub}</Text>
              </View>
            </Tap>
          );
        })}
        {Array.from({ length: per - line.length }, (_, q) => <View key={q} style={[st.tile, st.blank]} />)}
      </View>,
    );
    const o = line.find((x) => x.id === open);
    if (o) {
      const plain = on.includes(o.id);
      out.push(
        <View key={'t' + k} style={st.tray}>
          {(LIST[o.id] ?? []).map((id, j) => {
            const e = exerciseById(id);
            if (!e) return null;
            const key = `${o.id}:${id}`;
            const ticked = on.includes(key);
            return (
              <View key={id} style={[st.trayRow, j > 0 && st.sep]}>
                <Tap onPress={() => onOpen(id)} style={st.trayThumb} accessibilityRole="button" accessibilityLabel={tr("Як робити: {0}", e.name)}>
                  <ExerciseThumb ex={e} width={44} />
                </Tap>
                <Tap onPress={() => toggleExtra(date, key)} style={st.trayMain} accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={e.name}>
                  <Text style={[st.trayName, ticked && { color: colors.accent }]} numberOfLines={2}>{e.name}</Text>
                  <View style={[st.check, ticked && st.checkOn]}>
                    {ticked ? <Icon name="check" size={14} color={colors.onAccent} stroke={3.2} /> : null}
                  </View>
                </Tap>
              </View>
            );
          })}
          <Tap onPress={() => toggleExtra(date, o.id)} style={[st.trayRow, st.sep, st.trayMain]} accessibilityRole="checkbox" accessibilityState={{ checked: plain }} accessibilityLabel={tr("Інша вправа, просто відмітити")}>
            <Text style={[st.trayOther, plain && { color: colors.accent }]} numberOfLines={1}>{tr("Інша вправа, просто відмітити")}</Text>
            <View style={[st.check, plain && st.checkOn]}>
              {plain ? <Icon name="check" size={14} color={colors.onAccent} stroke={3.2} /> : null}
            </View>
          </Tap>
        </View>,
      );
    }
  }

  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={st.title}>{tr("Дрібні м’язи")}</Text>
        <Text style={st.hint}>{tr("без ваги: обери м’яз і відміть вправу")}</Text>
      </View>
      <View style={st.grid}>{out}</View>
    </View>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: radius.l, backgroundColor: colors.surface, borderWidth: 1, borderColor: alpha(colors.line, 0.6) },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 2, paddingBottom: 10 },
  title: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  hint: { flex: 1, textAlign: 'right', color: colors.faint, fontSize: 12 },
  grid: { gap: 8 },
  line: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, height: 60, paddingHorizontal: 8, borderRadius: 14, backgroundColor: alpha('#FFFFFF', 0.04), borderWidth: 1, borderColor: 'transparent' },
  tileDone: { backgroundColor: alpha(colors.accent, 0.08) },
  tileOpen: { borderColor: alpha(colors.accent, 0.55) },
  blank: { backgroundColor: 'transparent' },
  thumbBox: { width: 40, height: 40 },
  thumb: { width: 40, height: 40, borderRadius: 10, overflow: 'hidden' },
  badge: { position: 'absolute', right: -5, bottom: -5, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.ink, fontSize: 13.5, fontWeight: '700' },
  sub: { color: colors.faint, fontSize: 12, marginTop: 2 },
  tray: { borderRadius: 14, backgroundColor: alpha(colors.accent, 0.06), paddingHorizontal: 10 },
  trayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58 },
  sep: { borderTopWidth: 1, borderTopColor: colors.hair },
  trayThumb: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden' },
  trayMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58 },
  trayName: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: '600', lineHeight: 18 },
  trayOther: { flex: 1, color: colors.muted, fontSize: 13.5 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: alpha(colors.muted, 0.45), alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
