// «Дрібні м'язи» в тренуванні: прес, шия, передпліччя й подібне, де вагу ніхто не рахує.
// Натиск на м'яз відкриває лише його вправи з картинками; дотик до вправи ставить позначку «зробив».
// Позначки лежать у workout.extras як «м'яз:вправа» (стара позначка без вправи — просто «м'яз»)
// і показуються в підсумку дня як «Додатково». Хто хоче, дописує підходи, повтори й вагу: тоді позначка
// має вигляд «м'яз:вправа:3x15x20» (вага в одиницях користувача, як він її ввів).
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { extras } from '../data/templates';
import { useStore } from '../store';
import { alpha, colors, radius } from '../theme';
import { num, tr, wUnit } from '../i18n';
import { relativeDay, workSets } from '../utils';
import { ExerciseThumb } from './ExerciseArt';
import { Icon } from './Icon';
import { Tap } from './ui';

/** Вправи кожного м'яза, найуживаніші перші */
const LIST: Record<string, string[]> = {
  abs: ['crunch', 'hanging-raise', 'cable-crunch', 'machine-crunch', 'captain-chair', 'ab-wheel', 'plank', 'lying-raise'],
  obliques: ['cable-side-bend', 'bicycle', 'bb-standing-twist', 'cable-lift', 'side-bend', 'russian-twist', 'woodchop', 'side-plank'],
  lowback: ['hyperext', 'back-ext-machine', 'good-morning', 'reverse-hyper'],
  neck: ['neck-flex', 'neck-ext', 'neck-side', 'neck-harness', 'neck-machine'],
  traps: ['db-shrug', 'bb-shrug', 'cable-shrug', 'machine-shrug', 'smith-shrug', 'incline-shrug'],
  reardelt: ['face-pull', 'reverse-pec', 'rear-delt', 'cable-rear', 'cable-seated-rear-raise', 'db-lying-rear-row', 'bb-rear-row', 'lying-rear-raise'],
  rotators: ['external-rotation', 'cuban-press', 'internal-rotation', 'scapular-pullup', 'scapula-pushup', 'y-raise'],
  forearms: ['wrist-curl', 'cable-wrist-curl', 'behind-wrist-curl', 'reverse-curl', 'cable-reverse-curl', 'wrist-ext', 'wrist-roller', 'db-wrist-curl'],
  grip: ['farmer-hold', 'gripper', 'wrist-roller'],
  calves: ['calf-raise', 'calf-seated', 'db-calf-raise', 'bb-calf', 'calf-leg-press', 'smith-calf-raise', 'sl-calf', 'donkey-calf'],
  hips: ['adductor', 'cable-adduction'],
  abductors: ['abductor', 'side-abduction', 'cable-kickback'],
};
const DAY = 86400000;

type Note = { sets: number; reps: number; w: number };
const parseNote = (e: string): Note | null => {
  const s = e.split(':')[2];
  if (!s) return null;
  const [a, b, c] = s.split('x').map(Number);
  return { sets: a || 0, reps: b || 0, w: c || 0 };
};
const noteText = (n: Note) => [n.sets && n.reps ? `${n.sets} × ${n.reps}` : n.sets ? tr("{0} підх.", n.sets) : n.reps ? tr("{0} повт.", n.reps) : '', n.w ? `${num(n.w)} ${wUnit()}` : ''].filter(Boolean).join(' · ');

/** Число з кнопками − і +; можна й набрати */
function Stepper({ label, value, step, max, onChange }: { label: string; value: number; step: number; max: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.max(0, Math.min(max, Math.round(v * 100) / 100)));
  return (
    <View style={st.stepper}>
      <Text style={st.stepLabel}>{label}</Text>
      <View style={st.stepRow}>
        <Tap onPress={() => set(value - step)} hitSlop={4} style={st.stepBtn} accessibilityRole="button" accessibilityLabel={tr("{0}: менше", label)}>
          <Icon name="minus" size={14} color={colors.muted} stroke={2.6} />
        </Tap>
        <TextInput
          value={value ? String(value).replace('.', ',') : ''}
          onChangeText={(x) => { const n = Number(x.replace(',', '.')); if (x.trim() === '') set(0); else if (!Number.isNaN(n)) set(n); }}
          placeholder="0"
          placeholderTextColor={colors.faint}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={st.stepInput}
          accessibilityLabel={label}
        />
        <Tap onPress={() => set(value + step)} hitSlop={4} style={st.stepBtn} accessibilityRole="button" accessibilityLabel={tr("{0}: більше", label)}>
          <Icon name="plus" size={14} color={colors.muted} stroke={2.6} />
        </Tap>
      </View>
    </View>
  );
}

export function SmallMuscles({ date, onOpen }: { date: string; onOpen: (id: string) => void }) {
  const { workouts, sessions, exerciseById, workoutOn, toggleExtra } = useStore();
  const wide = useWindowDimensions().width >= 900;
  const [open, setOpen] = useState<string | null>(null);
  // у якої вправи відкрито поля «підходи, повтори, вага»
  const [edit, setEdit] = useState<string | null>(null);
  // у якого м'яза розгорнуто весь список вправ
  const [all, setAll] = useState<string | null>(null);
  const on = workoutOn(date)?.extras ?? [];

  // коли востаннє робив до цього дня і якою вправою: за позначками та за звичайними вправами з підходами
  const { last, lastEx, lastNote, order } = useMemo(() => {
    const last: Record<string, string> = {};
    const lastEx: Record<string, string> = {};
    const lastNote: Record<string, { d: string; n: Note }> = {};
    const freq: Record<string, number> = {};
    const put = (m: string, d: string, ex?: string) => {
      if (d >= date) return;
      if (!last[m] || last[m] < d) last[m] = d;
      if (ex) freq[ex] = (freq[ex] ?? 0) + 1;
      if (ex && (!lastEx[m + '@'] || lastEx[m + '@'] <= d)) { lastEx[m + '@'] = d; lastEx[m] = ex; }
    };
    for (const w of workouts) for (const e of w.extras ?? []) {
      const [m, ex] = e.split(':');
      put(m, w.date, ex);
      const n = parseNote(e);
      if (n && w.date < date && (!lastNote[ex] || lastNote[ex].d < w.date)) lastNote[ex] = { d: w.date, n };
    }
    const owner: Record<string, string> = {};
    for (const [m, ids] of Object.entries(LIST)) for (const id of ids) owner[id] ??= m;
    for (const s of sessions) if (owner[s.exerciseId] && workSets(s.sets).length) put(owner[s.exerciseId], s.date, s.exerciseId);
    // звичні вправи першими; сьогоднішні позначки порядок не міняють, щоб рядки не тікали з-під пальця
    const order: Record<string, string[]> = {};
    for (const [m, ids] of Object.entries(LIST)) order[m] = [...ids].sort((a, b) => (freq[b] ?? 0) - (freq[a] ?? 0));
    return { last, lastEx, lastNote, order };
  }, [workouts, sessions, date]);

  // на компі блок стоїть у вузькій правій колонці тренування: по два в ряд
  const per = 2;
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
          const sub = done ? (names.length ? names[0] + (names.length > 1 ? ` +${names.length - 1}` : '') : tr("зроблено")) : ago < 0 ? tr("ще не робив") : relativeDay(last[x.id], date);
          const pic = exerciseById(mine.map((e) => e.split(':')[1]).find(Boolean) ?? lastEx[x.id] ?? order[x.id]?.[0] ?? '');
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
                <Text style={[st.name, done && { color: colors.accent }]} numberOfLines={2}>{x.label}</Text>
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
      const full = order[o.id] ?? [];
      const shown = all === o.id ? full : full.filter((id, q) => q < 4 || on.some((e) => e === `${o.id}:${id}` || e.startsWith(`${o.id}:${id}:`)));
      const rest = full.length - shown.length;
      out.push(
        <View key={'t' + k} style={st.tray}>
          {shown.map((id, j) => {
            const e = exerciseById(id);
            if (!e) return null;
            const key = `${o.id}:${id}`;
            const entry = on.find((x) => x === key || x.startsWith(key + ':'));
            const ticked = !!entry;
            const note = entry ? parseNote(entry) : null;
            const before = lastNote[id]?.n;
            const editing = edit === key;
            const cur: Note = note ?? before ?? { sets: 3, reps: 15, w: 0 };
            const write = (n: Note) => {
              const next = n.sets || n.reps || n.w ? `${key}:${n.sets}x${n.reps}x${n.w}` : key;
              if (next === entry) return;
              if (entry) toggleExtra(date, entry);
              toggleExtra(date, next);
            };
            const detail = note ? noteText(note) : before ? tr("минулого разу {0}", noteText(before)) : '';
            return (
              <View key={id} style={j > 0 && st.sep}>
                <View style={st.trayRow}>
                  <Tap onPress={() => onOpen(id)} style={st.trayThumb} accessibilityRole="button" accessibilityLabel={tr("Як робити: {0}", e.name)}>
                    <ExerciseThumb ex={e} width={44} />
                  </Tap>
                  <Tap onPress={() => { if (entry) { toggleExtra(date, entry); if (editing) setEdit(null); } else toggleExtra(date, key); }} style={st.trayMain} accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel={e.name}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[st.trayName, ticked && { color: colors.accent }]} numberOfLines={2}>{e.name}</Text>
                      {detail ? <Text style={[st.trayDetail, !note && { color: colors.faint }]} numberOfLines={1}>{detail}</Text> : null}
                    </View>
                  </Tap>
                  <Tap onPress={() => setEdit(editing ? null : key)} hitSlop={6} style={[st.kg, editing && st.kgOn]} accessibilityRole="button" accessibilityState={{ expanded: editing }} accessibilityLabel={tr("Записати підходи й вагу: {0}", e.name)}>
                    <Text style={[st.kgText, editing && { color: colors.accent }]}>{wUnit()}</Text>
                  </Tap>
                  <Tap onPress={() => { if (entry) { toggleExtra(date, entry); if (editing) setEdit(null); } else toggleExtra(date, key); }} hitSlop={6} style={[st.check, ticked && st.checkOn]} accessibilityElementsHidden importantForAccessibility="no">
                    {ticked ? <Icon name="check" size={14} color={colors.onAccent} stroke={3.2} /> : null}
                  </Tap>
                </View>
                {editing ? (
                  <View style={st.editor}>
                    <Stepper label={tr("Підходи")} value={cur.sets} step={1} max={20} onChange={(v) => write({ ...cur, sets: Math.round(v) })} />
                    <Stepper label={tr("Повтори")} value={cur.reps} step={1} max={200} onChange={(v) => write({ ...cur, reps: Math.round(v) })} />
                    <Stepper label={tr("Вага, {0}", wUnit())} value={cur.w} step={1} max={500} onChange={(v) => write({ ...cur, w: v })} />
                  </View>
                ) : null}
              </View>
            );
          })}
          {rest > 0 ? (
            <Tap onPress={() => setAll(o.id)} style={[st.trayRow, st.sep, st.trayMain]} accessibilityRole="button">
              <Text style={st.trayOther}>{tr("Ще {0} на {1}", rest, o.label.toLowerCase())}</Text>
              <Icon name="down" size={15} color={colors.muted} />
            </Tap>
          ) : null}
          <Tap onPress={() => toggleExtra(date, o.id)} style={[st.trayRow, st.sep, st.trayMain]} accessibilityRole="checkbox" accessibilityState={{ checked: plain }} accessibilityLabel={tr("Інша вправа, просто відмітити")}>
            <Text style={[st.trayOther, plain && { color: colors.accent }]} numberOfLines={1}>{tr("Інша вправа, просто відмітити")}</Text>
            <View style={[st.check, plain && st.checkOn]}>
              {plain ? <Icon name="check" size={14} color={colors.onAccent} stroke={3.2} /> : null}
            </View>
          </Tap>
          <Tap onPress={() => { setOpen(null); setEdit(null); }} style={[st.close, st.sep]} accessibilityRole="button">
            <Text style={st.closeText}>{tr("Готово")}</Text>
            <Icon name="up" size={15} color={colors.accent} />
          </Tap>
        </View>,
      );
    }
  }

  const doneCount = extras.filter((x) => on.some((e) => e === x.id || e.startsWith(x.id + ':'))).length;
  return (
    <View style={st.card}>
      <View style={st.head}>
        <Text style={st.title}>{tr("Дрібні м’язи")}</Text>
        <Text style={st.hint}>{doneCount ? tr("сьогодні: {0}", doneCount) : tr("торкнись м’яза й відміть вправу")}</Text>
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
  trayDetail: { color: colors.muted, fontSize: 12, marginTop: 2 },
  kg: { height: 28, minWidth: 36, paddingHorizontal: 8, borderRadius: 14, borderWidth: 1, borderColor: alpha(colors.muted, 0.35), alignItems: 'center', justifyContent: 'center' },
  kgOn: { borderColor: alpha(colors.accent, 0.7), backgroundColor: alpha(colors.accent, 0.1) },
  kgText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  editor: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
  stepper: { flex: 1, minWidth: 0, gap: 5 },
  stepLabel: { color: colors.faint, fontSize: 11.5, textAlign: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', height: 40, borderRadius: 12, backgroundColor: alpha('#000000', 0.28) },
  stepBtn: { width: 30, height: 40, alignItems: 'center', justifyContent: 'center' },
  stepInput: { flex: 1, minWidth: 0, height: 40, padding: 0, textAlign: 'center', color: colors.ink, fontSize: 16, fontWeight: '700' },
  close: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46 },
  closeText: { color: colors.accent, fontSize: 13.5, fontWeight: '700' },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: alpha(colors.muted, 0.45), alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
