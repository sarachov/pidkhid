// «М’язи цього тижня»: на головній — компактна картинка; натиснув — окремий екран з великою фігурою,
// деталями по кожному м’язу і вправами, що на нього були.
import React, { useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Muscle, MuscleMap, muscleName } from './MuscleMap';
import { musclesOf } from './ExerciseArt';
import { Icon } from './Icon';
import { openPro, useProLocked } from '../pro';
import { Segmented, Tap } from './ui';
import { useStore } from '../store';
import { alpha, colors, fonts } from '../theme';
import { addDays, fmtSets, formatDay, formatDayShort, relativeDay, toDateKey, weekStart, workSets } from '../utils';

const weekStartOf = (k: string) => weekStart(new Date(`${k}T12:00:00`));
import { num, tr } from '../i18n';

type Hit = { id: string; name: string; date: string; sets: string; n: number; main: boolean };
type Stat = { m: Muscle; main: number; help: number; last?: string; week: Hit[]; before: Hit[]; lastDay?: string };

const ALL: Muscle[] = ['chest', 'delts', 'triceps', 'biceps', 'forearms', 'abs', 'lats', 'midBack', 'traps', 'lowerBack', 'glutes', 'quads', 'hamstrings', 'calves'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function useMuscleStats(weekFrom: string, weekTo: string) {
  const { sessions, exerciseById } = useStore();
  return useMemo(() => {
    const by = new Map<Muscle, Hit[]>();
    for (const s of sessions) {
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      const n = workSets(s.sets).length;
      if (!n) continue;
      const mu = musclesOf(ex);
      const add = (m: Muscle, main: boolean) =>
        by.set(m, [...(by.get(m) ?? []), { id: ex.id, name: ex.name, date: s.date, sets: fmtSets(s.sets, ex.timed), n, main }]);
      for (const m of mu.p) add(m, true);
      for (const m of mu.s) if (!mu.p.includes(m)) add(m, false);
    }
    const out = new Map<Muscle, Stat>();
    for (const m of ALL) {
      const all = (by.get(m) ?? []).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      const week = all.filter((h) => h.date >= weekFrom && h.date <= weekTo);
      const last = all.find((h) => h.main)?.date;
      const lastDay = last ?? all[0]?.date;
      out.set(m, {
        m, week, last, lastDay,
        main: week.filter((h) => h.main).reduce((a, h) => a + h.n, 0),
        help: week.filter((h) => !h.main).reduce((a, h) => a + h.n, 0),
        before: week.length ? [] : all.filter((h) => h.date === lastDay),
      });
    }
    return out;
  }, [sessions, exerciseById, weekFrom, weekTo]);
}

/** Компактна картка на головній: тап по будь-чому — окремий екран */
export function MuscleWeek({ hard, some, weekFrom, weekTo, onOpenExercise }: {
  hard: Muscle[]; some: Muscle[]; weekFrom: string; weekTo: string; onOpenExercise: (id: string) => void;
}) {
  const [open, setOpen] = useState<Muscle | 'all' | null>(null);
  // тап по м’язу спливає до картки: запам’ятовуємо м’яз, а картка відкриває екран саме з ним
  const picked = useRef<Muscle | null>(null);
  return (
    <View>
      <Tap onPress={() => { setOpen(picked.current ?? 'all'); picked.current = null; }} style={{ alignItems: 'center', marginTop: 6 }} accessibilityRole="button" accessibilityLabel={tr("Відкрити м’язи тижня")}>
        <MuscleMap primary={hard} secondary={some} color={colors.accent} height={190} legend={false} onPick={(m) => { picked.current = m; setTimeout(() => { if (picked.current) { setOpen(picked.current); picked.current = null; } }, 0); }} />
      </Tap>
      <Tap onPress={() => setOpen('all')} style={st.openBtn} accessibilityRole="button">
        <Text style={st.openText}>{tr("Детально по м’язах")}</Text>
        <Icon name="right" size={16} color={colors.ink} />
      </Tap>
      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)} transparent={false}>
        {open ? (
          <MuscleScreen weekFrom={weekFrom} weekTo={weekTo} first={open === 'all' ? null : open}
            onClose={() => setOpen(null)} onOpenExercise={(id) => { setOpen(null); onOpenExercise(id); }} />
        ) : null}
      </Modal>
    </View>
  );
}

function MuscleScreen({ weekFrom, weekTo, first, onClose, onOpenExercise }: {
  weekFrom: string; weekTo: string; first: Muscle | null; onClose: () => void; onOpenExercise: (id: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [per, setPer] = useState<'w0' | 'w1' | 'w4' | 'm3'>('w0');
  const proLocked = useProLocked();
  const base = new Date(`${weekFrom}T12:00:00`);
  const range = {
    w0: { from: weekFrom, to: weekTo, weeks: 1 },
    w1: { from: toDateKey(addDays(base, -7)), to: toDateKey(addDays(base, -1)), weeks: 1 },
    w4: { from: toDateKey(addDays(base, -21)), to: weekTo, weeks: 4 },
    m3: { from: toDateKey(addDays(base, -84)), to: weekTo, weeks: 13 },
  }[per];
  const { sessions } = useStore();
  // скільки тижнів реально є в періоді (якщо записи почались пізніше — ділимо на менше)
  const firstDay = sessions.reduce((a, x) => (!a || x.date < a ? x.date : a), '');
  const effFrom = firstDay && firstDay > range.from ? toDateKey(weekStartOf(firstDay)) : range.from;
  const weeks = Math.max(1, Math.min(range.weeks, Math.round((new Date(`${range.to}T12:00:00`).getTime() - new Date(`${effFrom}T12:00:00`).getTime()) / (7 * 864e5))));
  const stats = useMuscleStats(range.from, range.to);
  // колір: 6+ підходів на тиждень (у середньому за період) — яскраво, менше — блідо
  const perWeek = (x: Stat) => (x.main + x.help * 0.5) / weeks;
  const hardP = [...stats.values()].filter((x) => perWeek(x) >= 6).map((x) => x.m);
  const someP = [...stats.values()].filter((x) => perWeek(x) > 0 && perWeek(x) < 6).map((x) => x.m);
  const thisWeek = per === 'w0';
  const [sel, setSel] = useState<Muscle | null>(first);
  const [w, setW] = useState(0);
  const [more, setMore] = useState(false);
  const scroll = useRef<any>(null);
  const figH = w ? Math.min(460, Math.floor(w / (200 / 190 + 1 / 8))) : 300;
  const info = sel ? stats.get(sel) : null;
  const list = [...stats.values()].sort((a, b) => b.main + b.help * 0.5 - (a.main + a.help * 0.5));
  const maxSets = Math.max(6 * weeks, ...list.map((s) => s.main + s.help * 0.5));

  const row = (h: Hit, i: number) => (
    <Tap key={`${h.id}-${h.date}-${i}`} onPress={() => onOpenExercise(h.id)} style={st.row} accessibilityRole="button" accessibilityLabel={h.name}>
      <View style={[st.dot, { backgroundColor: h.main ? colors.accent : alpha(colors.accent, 0.42) }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.exName} numberOfLines={1}>{h.name}</Text>
        <Text style={st.exMeta} numberOfLines={1}>{formatDayShort(h.date)} · {h.sets}{h.main ? '' : ` · ${tr("допоміжно")}`}</Text>
      </View>
      <Icon name="right" size={16} color={colors.faint} />
    </Tap>
  );

  return (
    <View style={[st.screen, { paddingTop: insets.top }]}>
      <View style={st.top}>
        <Tap onPress={onClose} style={st.back} accessibilityRole="button" accessibilityLabel={tr("Назад")}>
          <Icon name="left" size={20} color={colors.ink} />
        </Tap>
        <Text style={st.topTitle}>{tr("М’язи")}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={[st.body, { paddingBottom: insets.bottom + 40 }]}>
        <Segmented
          options={[
            { id: 'w0', label: tr("Тиждень") },
            { id: 'w1', label: tr("Минулий") },
            { id: 'w4', label: tr("4 тижні") },
            { id: 'm3', label: tr("3 місяці") },
          ]}
          value={per}
          onChange={(v) => (proLocked && v === 'm3' ? openPro() : setPer(v))}
        />
        <Text style={[st.sub, { marginTop: 10 }]}>{tr("{0} — {1}. Натисни на м’яз, щоб побачити, що на нього робив.", formatDay(range.from), formatDay(range.to))}</Text>
        <View style={{ alignItems: 'center', marginTop: 14 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <MuscleMap primary={hardP} secondary={someP} color={colors.accent} height={figH} legend={false} onPick={(m) => { setSel(sel === m ? null : m); setMore(false); }} selected={sel} />
        </View>
        <View style={st.legend}>
          <View style={st.legItem}><View style={[st.sw, { backgroundColor: colors.accent }]} /><Text style={st.legText}>{range.weeks > 1 ? tr("6+ підходів на тиждень") : tr("6+ підходів")}</Text></View>
          <View style={st.legItem}><View style={[st.sw, { backgroundColor: alpha(colors.accent, 0.42) }]} /><Text style={st.legText}>{tr("менше")}</Text></View>
          <View style={st.legItem}><View style={[st.sw, { backgroundColor: 'rgba(255,255,255,0.10)' }]} /><Text style={st.legText}>{tr("не було")}</Text></View>
        </View>

        {info ? (
          <View style={st.panel}>
            <View style={st.head}>
              <Text style={st.title}>{cap(muscleName(info.m))}</Text>
              <Tap onPress={() => setSel(null)} accessibilityRole="button" accessibilityLabel={tr("Закрити")} style={st.close}>
                <Icon name="x" size={16} color={colors.muted} />
              </Tap>
            </View>
            <View style={st.nums}>
              <View style={st.num}>
                <Text style={st.big}>{info.main}</Text>
                <Text style={st.lbl}>{thisWeek ? tr("підходів цього тижня") : range.weeks > 1 ? tr("підходів · ≈{0} на тиждень", num(Math.round((info.main / weeks) * 10) / 10)) : tr("підходів за тиждень")}</Text>
              </View>
              {info.help ? (
                <View style={st.num}>
                  <Text style={[st.big, { color: colors.muted }]}>+{num(info.help)}</Text>
                  <Text style={st.lbl}>{tr("допоміжно (в інших вправах)")}</Text>
                </View>
              ) : null}
              <View style={st.num}>
                <Text style={[st.big, { fontSize: 18, lineHeight: 30 }]}>{info.last ? cap(relativeDay(info.last)) : '—'}</Text>
                <Text style={st.lbl}>{tr("востаннє як основний")}</Text>
              </View>
            </View>
            {info.week.length ? (
              <View style={{ gap: 2 }}>
                {info.week.slice(0, more ? undefined : 10).map(row)}
                {info.week.length > 10 && !more ? (
                  <Tap onPress={() => setMore(true)} style={st.moreBtn} accessibilityRole="button">
                    <Text style={st.moreText}>{tr("Показати ще {0}", info.week.length - 10)}</Text>
                  </Tap>
                ) : null}
              </View>
            ) : info.before.length ? (
              <View style={{ gap: 2 }}>
                <Text style={st.note}>{thisWeek ? tr("Цього тижня не було. Останнього разу, {0}:", formatDayShort(info.lastDay!)) : tr("За цей період не було. Останнього разу, {0}:", formatDayShort(info.lastDay!))}</Text>
                {info.before.map(row)}
              </View>
            ) : (
              <Text style={st.note}>{tr("На цей м’яз ще нічого не записано.")}</Text>
            )}
          </View>
        ) : null}

        <Text style={st.listTitle}>{tr("Усі м’язи")}</Text>
        <View style={st.list}>
          {list.map((s) => {
            const v = s.main + s.help * 0.5;
            const on = sel === s.m;
            return (
              <Tap key={s.m} onPress={() => { setSel(s.m); scroll.current?.scrollTo?.({ y: 0, animated: true }); }} style={[st.mRow, on && st.mRowOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={st.mName} numberOfLines={1}>{cap(muscleName(s.m))}</Text>
                <View style={st.track}>
                  <View style={[st.fill, { width: `${Math.min(100, (v / maxSets) * 100)}%`, backgroundColor: v >= 6 ? colors.accent : alpha(colors.accent, 0.42) }]} />
                </View>
                <Text style={st.mSets}>{s.main}{s.help ? <Text style={{ color: colors.faint }}> +{num(s.help)}</Text> : null}</Text>
                <Text style={st.mLast} numberOfLines={1}>{s.last ? relativeDay(s.last) : '—'}</Text>
              </Tap>
            );
          })}
        </View>
        <Text style={st.foot}>{tr("Число — підходи, де м’яз основний; +N — допоміжно в інших вправах.")}</Text>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  openBtn: { marginTop: 12, height: 42, borderRadius: 12, backgroundColor: colors.surfaceHi, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  openText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi },
  topTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 17, textTransform: 'uppercase' },
  body: { paddingHorizontal: 18, maxWidth: 760, width: '100%', alignSelf: 'center' },
  sub: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 14 },
  legItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sw: { width: 12, height: 12, borderRadius: 3 },
  legText: { color: colors.muted, fontSize: 12 },
  panel: { marginTop: 18, padding: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: alpha(colors.accent, 0.3), gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.accent, fontSize: 17, fontWeight: '800' },
  close: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  nums: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  num: { minWidth: 90 },
  big: { color: colors.ink, fontSize: 24, lineHeight: 30, fontWeight: '800' },
  lbl: { color: colors.muted, fontSize: 12 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 18, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  exName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  exMeta: { color: colors.faint, fontSize: 12, marginTop: 1 },
  listTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 20, textTransform: 'uppercase', marginTop: 26, marginBottom: 10 },
  list: { borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.03)', overflow: 'hidden' },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  mRowOn: { backgroundColor: alpha(colors.accent, 0.08) },
  mName: { width: 116, color: colors.ink, fontSize: 13, fontWeight: '700' },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceHi, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  mSets: { width: 44, textAlign: 'right', color: colors.ink, fontSize: 13, fontWeight: '800' },
  mLast: { width: 78, textAlign: 'right', color: colors.faint, fontSize: 11 },
  moreBtn: { paddingVertical: 10, alignItems: 'center' },
  moreText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  foot: { color: colors.faint, fontSize: 12, marginTop: 10, lineHeight: 17 },
});
