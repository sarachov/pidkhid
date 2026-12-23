import { haptic, isNative, keepScreenOn } from '../native';
import { equipOf } from '../data/exerciseInfo';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseThumb } from '../components/ExerciseArt';
import { CardioCard } from '../components/Cardio';
import { SmallMuscles } from '../components/SmallMuscles';
import { takePicked } from './PickerScreen';
import type { Region } from '../data/muscleRegions';
import { Icon } from '../components/Icon';
import { Button, Card, Delta, Header, SectionTitle, Tap } from '../components/ui';
import { SetsDelta } from '../components/WorkoutParts';
import { dayTemplates, freeDay, repRange, templateById } from '../data/templates';
import { useRest } from '../rest';
import { useStore } from '../store';
import { useAccount } from '../cloud/account';
import { pingWorkout } from '../stats';
import { CommentThread } from '../cloud/CommentThread';
import { alpha, colors, fonts, groupById, radius, textOn } from '../theme';
import {
  addDays, countOf, dayTitle, e1rm, fmtClock, fmtDuration, fmtInt, fmtNum, fmtSet, fmtSets, formatDay, formatDayLong, formatDayShort, markPRs,
  parseNum, relativeDay, suggestNext, toDateKey, volume, WorkSet, workSets,
} from '../utils';
import { fromW, toV, toW, toWd, tr } from '../i18n';

type Row = { weight: number; reps: number; warm?: boolean; done: boolean; feel?: 1 | 2 | 3; kind?: 'drop' | 'fail' };

const workout0Supers = (l?: string[]) => new Set(l ?? []);

/** Екран тренування: усі вправи дня на одній сторінці, цифри вже підставлені, галочка записує підхід */
export function WorkoutScreen({
  date,
  onBack,
  onOpenExercise,
  onPick,
  onPickRegion,
  onSwap,
  onSummary,
}: {
  date: string;
  onBack: () => void;
  onOpenExercise: (exerciseId: string) => void;
  onPick: () => void;
  onPickRegion?: (r: Region) => void;
  onSwap: (exerciseId: string) => void;
  onSummary: () => void;
}) {
  const acc = useAccount();
  const {
    program, workoutOn, sessionsOn, startWorkout, exerciseById, moveWorkout, setWorkoutNote, deleteWorkout, planFor, finishWorkout, workouts, repeatLast, settings, moveExercise, draftOf: draftAt, historyOf: histAt, toggleSuper,
  } = useStore();
  const supers = workout0Supers(workoutOn(date)?.supers);
  const rest = useRest();
  const insets = useSafeAreaInsets();
  const today = toDateKey();
  const workout = workoutOn(date);
  const t = templateById(workout?.typeId ?? 'free');
  const done = sessionsOn(date);
  const ids = planFor(date);
  const [choosingType, setChoosingType] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [now, setNow] = useState(Date.now());

  const live = !!workout?.startedAt && !workout.finishedAt && date === today;
  // екран не гасне, поки йде тренування (якщо дозволено в налаштуваннях)
  useEffect(() => {
    if (!live || settings.keepAwake === false) return;
    if (isNative) return keepScreenOn();
    const nav = (globalThis as any).navigator;
    let lock: any = null;
    let off = false;
    const take = () => nav?.wakeLock?.request?.('screen').then((l: any) => { if (off) l.release(); else lock = l; }).catch(() => {});
    take();
    const onVis = () => { if ((globalThis as any).document?.visibilityState === 'visible') take(); };
    (globalThis as any).document?.addEventListener?.('visibilitychange', onVis);
    return () => { off = true; lock?.release?.().catch?.(() => {}); (globalThis as any).document?.removeEventListener?.('visibilitychange', onVis); };
  }, [live, settings.keepAwake]);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, [live]);

  const setsCount = done.reduce((n, s) => n + workSets(s.sets).length, 0);
  const vol = done.reduce((n, s) => n + volume(s.sets), 0);
  const elapsed = workout?.startedAt ? (workout.finishedAt ?? now) - workout.startedAt : 0;
  const prevSameType = workouts.find((w) => w.typeId === t.id && w.date < date);
  const finished = !!workout?.finishedAt;
  // скільки з запланованого вже зроблено: план беремо з того, що вписано, або з минулого разу
  const prog = ids.reduce(
    (acc, id) => {
      const d = workSets(done.find((x) => x.exerciseId === id)?.sets ?? []).length;
      const draft = draftAt(date, id);
      const prev = histAt(id).find((h) => h.date < date);
      const plan = Math.max(d, draft ? draft.filter((r) => !r.warm).length : prev ? workSets(prev.sets).length : 3);
      return { done: acc.done + d, total: acc.total + plan, ex: acc.ex + (d > 0 && d >= plan ? 1 : 0) };
    },
    { done: 0, total: 0, ex: 0 },
  );
  const canFinish = date === today && !finished && setsCount > 0;
  const doneIds = new Set(done.map((s) => s.exerciseId));
  // розгорнута одна вправа: перша, де ще не було підходів; решта — компактні рядки
  // завершення стоїть у кінці списку, а не під пальцем біля галочок; на незакінченому тренуванні перепитуємо
  const [confirmFinish, setConfirmFinish] = useState(false);
  const scrollRef = React.useRef<any>(null);
  const wide = useWindowDimensions().width >= 1100;
  const smallY = React.useRef(0);
  const smallEl = workout ? <SmallMuscles date={date} onOpen={onOpenExercise} /> : null;
  // щойно додана вправа стає в кінець списку: відкриваємо її й кажемо, де вона
  const [added, setAdded] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    // екран тренування відкривається заново після повернення зі списку вправ, тож дивимось лише на позначку
    const id = takePicked();
    if (!id || !ids.includes(id)) return;
    setOpenId(id);
    setAdded(id);
    const tm = setTimeout(() => setAdded(null), 5000);
    return () => clearTimeout(tm);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join('|')]);
  const finishNow = () => { rest.stop(); finishWorkout(date); pingWorkout(!!acc.user); onSummary(); };
  const [openId, setOpenId] = useState<string | null>(() => ids.find((id) => !doneIds.has(id)) ?? ids[0] ?? null);

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header
        onBack={onBack}
        title={formatDayShort(date)}
        right={canFinish
          ? <Tap onPress={() => { if (doneIds.size < ids.length) { setConfirmFinish(true); setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60); } else finishNow(); }} hitSlop={10} accessibilityRole="button"><Text style={[st.link, { fontWeight: '800' }]}>{tr("Завершити")}</Text></Tap>
          : done.length > 0 ? <Tap onPress={onSummary} hitSlop={10}><Text style={st.link}>{tr("Підсумок")}</Text></Tap> : null}
      />

      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 110, width: '100%', maxWidth: wide ? 1040 : 620, alignSelf: 'center' }}>
        <View style={st.head}>
          <Text style={st.kicker}>{dayTitle(date)}</Text>
          <Tap
            onPress={() => setChoosingType((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={tr("Змінити тип тренування")}
          >
            <Text style={[st.title, { color: t.color }]}>{t.name}</Text>
            <Text style={st.typeChange}>{choosingType ? tr("Закрити список") : tr("Інший день програми")}</Text>
          </Tap>
          {choosingType && (
            <View style={st.typeList}>
              {(!program && !workouts.some((w) => w.typeId !== 'free') ? [freeDay] : [...dayTemplates, freeDay]).map((x, n) => (
                <Tap
                  key={x.id}
                  onPress={() => { startWorkout(date, x.id); setChoosingType(false); }}
                  style={[st.typeOption, n > 0 && st.typeSep, x.id === t.id && st.typeOptionActive]}
                >
                  <Text style={[st.typeNum, { color: x.color }]}>{x.id === 'free' ? '+' : n + 1}</Text>
                  <Text style={st.typeText} numberOfLines={1}>{x.name}</Text>
                  {x.id === t.id ? <Icon name="check" size={18} color={x.color} stroke={3} /> : null}
                </Tap>
              ))}
            </View>
          )}

          {setsCount === 0 && !workout?.startedAt ? null : <View style={st.stats}>
            <Stat icon="timer" value={elapsed > 60000 ? fmtDuration(elapsed) : '—'} label={finished ? tr("тривалість") : tr("час")} />
            <Stat icon="check" value={`${setsCount}`} label={setsCount === 1 ? tr("підхід") : setsCount < 5 && setsCount > 0 ? tr("підходи") : tr("підходів")} />
            <Stat icon="layers" value={fmtInt(toV(vol))} label={tr("кг піднято")} />
          </View>}
          {prog.total > 0 && !finished ? (
            <View style={st.progWrap}>
              <View style={st.progTrack}><View style={[st.progFill, { width: `${Math.round((prog.done / prog.total) * 100)}%`, backgroundColor: t.color }]} /></View>
              <Text style={st.progText}>
                {prog.done >= prog.total ? tr("Усе заплановане зроблено. Можна завершувати.") : tr("Вправ {0} з {1} · підходів {2} з {3}", prog.ex, ids.length, prog.done, prog.total)}
              </Text>
            </View>
          ) : null}
          {prevSameType && (
            <Text style={st.vs}>{tr("Минулого разу,")}{' '}{formatDay(prevSameType.date)}{tr(", було")}{' '}{countOf(sessionsOn(prevSameType.date).length, 'вправа', 'вправи', 'вправ')}.</Text>
          )}
        </View>

        <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: 20 } : undefined}>
        <View style={wide ? { flex: 6, minWidth: 0 } : undefined}>
        {added ? <Text style={st.addedNote}>{tr("Додано в кінець списку: {0}", exerciseById(added)?.name ?? '')}</Text> : null}
        {!wide && workout && ids.length >= 4 ? (
          <Tap onPress={() => scrollRef.current?.scrollTo({ y: Math.max(0, smallY.current - 12), animated: true })} hitSlop={8} style={{ alignSelf: 'flex-start', marginLeft: 20, marginBottom: 6 }} accessibilityRole="button">
            <Text style={st.jump}>{tr("До дрібних м’язів")} ↓</Text>
          </Tap>
        ) : null}
        {ids.length === 0 ? (
          <View style={st.emptyCard}>
            <Text style={st.emptyTitle}>{tr("Додай першу вправу")}</Text>
            <Text style={st.emptyText}>
              
              {tr("Після вибору вправи одразу побачиш, що робив минулого й позаминулого разу, і підставиш вагу.")}
            </Text>
            <Button kind="primary" icon="plus" label={tr("Додати вправу")} color={t.color} onPress={onPick} style={{ marginTop: 14 }} />
            {prevSameType && sessionsOn(prevSameType.date).length > 0 && (
              <Button
                kind="ghost"
                icon="copy"
                label={tr("Ті самі, що {0} ({1})", formatDay(prevSameType.date), countOf(sessionsOn(prevSameType.date).length, 'вправа', 'вправи', 'вправ'))}
                onPress={() => repeatLast(date)}
                style={{ marginTop: 8 }}
              />
            )}
          </View>
        ) : (
          <View style={st.cards}>
            {ids.map((id, idx) => (
              <React.Fragment key={`${date}:${id}`}>
              <ExerciseCard
                exerciseId={id}
                date={date}
                finished={finished}
                open={openId === id}
                firstHint={idx === 0}
                onToggle={() => setOpenId(openId === id ? null : id)}
                onDone={() => { const nx = ids[idx + 1]; if (openId === id) setOpenId(nx ?? null); }}
                superOn={supers.has(id) && idx < ids.length - 1}
                onSuper={idx < ids.length - 1 && workout ? () => toggleSuper(date, id) : undefined}
                onOpen={() => onOpenExercise(id)}
                onSwap={() => onSwap(id)}
                onUp={idx > 0 ? () => moveExercise(date, id, -1) : undefined}
                onDown={idx < ids.length - 1 ? () => moveExercise(date, id, 1) : undefined}
              />
              {supers.has(id) && idx < ids.length - 1 ? (
                <View style={st.superLink}>
                  <View style={[st.superLine, { backgroundColor: t.color }]} />
                  <Text style={[st.superText, { color: t.color }]}>{tr("Суперсет: без відпочинку між цими двома")}</Text>
                  <View style={[st.superLine, { backgroundColor: t.color }]} />
                </View>
              ) : null}
              </React.Fragment>
            ))}
          </View>
        )}

        <View onLayout={(e) => { smallY.current = e.nativeEvent.layout.y; }}>{wide ? null : smallEl}</View>

        {ids.length > 0 && (
          <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
            <Button kind="ghost" icon="plus" label={tr("Додати вправу")} onPress={onPick} style={{ height: 50 }} />
          </View>
        )}

        </View>
        <View style={wide ? { flex: 5, minWidth: 0 } : undefined}>
        {wide ? smallEl : null}
        <SectionTitle hint={tr("біг, вело, гра")}>{tr("Кардіо")}</SectionTitle>
        <CardioCard date={date} />

        {workout && (
          <>
            <SectionTitle>{tr("Нотатка до дня")}</SectionTitle>
            <View style={st.noteCard}>
              <TextInput
                value={workout.note ?? ''}
                onChangeText={(x) => setWorkoutNote(date, x)}
                placeholder={tr("Самопочуття, сон, що змінити наступного разу")}
                placeholderTextColor={colors.faint}
                multiline
                style={st.noteInput}
                accessibilityLabel={tr("Нотатка до дня")}
              />
            </View>
          </>
        )}

        {workout && acc.user && acc.coach && (
          <>
            <SectionTitle hint={acc.coach.display_name || tr("тренер")}>{tr("Коментарі тренера")}</SectionTitle>
            <View style={{ paddingHorizontal: 16 }}>
              <CommentThread athleteId={acc.user.id} day={date} />
            </View>
          </>
        )}

        </View>
        </View>
        {workout && date < today && done.length > 0 ? (
          <View style={{ marginHorizontal: 16, marginTop: 22, gap: 10 }}>
            <Tap onPress={() => setMoving(!moving)} hitSlop={8} accessibilityRole="button" accessibilityState={{ expanded: moving }}>
              <Text style={st.jump}>{moving ? tr("Не переносити") : tr("Записав не на той день? Перенести")}</Text>
            </Tap>
            {moving ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[-3, -2, -1, 1, 2, 3].map((n) => toDateKey(addDays(new Date(`${date}T12:00:00`), n))).filter((k) => k <= today && !workoutOn(k) && !sessionsOn(k).length).map((k) => (
                  <Tap key={k} onPress={() => { moveWorkout(date, k); onBack(); }} style={st.moveChip} accessibilityRole="button">
                    <Text style={st.moveText}>{formatDayShort(k)}</Text>
                  </Tap>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={st.deleteBox}>
          {!confirmDelete ? (
            <Tap onPress={() => setConfirmDelete(true)} hitSlop={8}>
              <Text style={st.deleteLink}>{tr("Видалити це тренування")}</Text>
            </Tap>
          ) : (
            <View style={{ gap: 12 }}>
              <Text style={st.confirmText}>
                
                {tr("Видалити тренування за")}{' '}{formatDay(date)}
                {done.length ? tr(" разом з {0}", countOf(done.length, 'вправою', 'вправами', 'вправами')) : ''}?
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button kind="danger" label={tr("Видалити")} onPress={() => { deleteWorkout(date); onBack(); }} style={{ flex: 1 }} />
                <Button kind="ghost" label={tr("Скасувати")} onPress={() => setConfirmDelete(false)} style={{ flex: 1 }} />
              </View>
            </View>
          )}
        </View>
        {!canFinish && !finished && date === today && ids.length > 0 && workouts.filter((w) => w.finishedAt).length < 3 ? (
          <Text style={[st.vs, { marginHorizontal: 16, marginTop: 18, textAlign: 'center' }]}>{tr("Коли запишеш перший підхід, тут з'явиться кнопка «Завершити тренування».")}</Text>
        ) : null}
        {(canFinish || (finished && done.length > 0)) && (
          <View style={st.finish}>
            {!canFinish ? (
              <Button label={tr("Підсумок тренування")} icon="trophy" color={t.color} onPress={onSummary} />
            ) : confirmFinish ? (
              <>
                <Text style={st.finishAsk}>{tr("Зроблено {0} з {1} вправ. Завершити зараз?", doneIds.size, ids.length)}</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button label={tr("Так, завершити")} color={t.color} onPress={finishNow} style={{ flex: 1 }} />
                  <Button kind="ghost" label={tr("Ще тренуюсь")} onPress={() => setConfirmFinish(false)} style={{ flex: 1 }} />
                </View>
              </>
            ) : (
              <Button
                label={tr("Завершити тренування · {0} / {1}", doneIds.size, ids.length)}
                icon="check"
                color={t.color}
                onPress={() => (doneIds.size < ids.length ? setConfirmFinish(true) : finishNow())}
              />
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Stat({ icon, value, label }: { icon: 'timer' | 'check' | 'layers'; value: string; label: string }) {
  return (
    <View style={st.stat} accessibilityLabel={`${value} ${label}`}>
      <Text style={st.statBig} numberOfLines={1}>{value}</Text>
      <Text style={st.statLabel}>{label}</Text>
    </View>
  );
}

/** Картка вправи: підходи з підставленими цифрами; галочка записує підхід і запускає відпочинок */
function ExerciseCard({
  exerciseId,
  date,
  finished,
  firstHint,
  open,
  onToggle,
  onDone,
  onOpen,
  onSwap,
  onUp,
  onDown, superOn, onSuper,
}: {
  firstHint?: boolean;
  exerciseId: string;
  date: string;
  finished: boolean;
  open: boolean;
  onToggle: () => void;
  onDone: () => void;
  onOpen: () => void;
  onSwap: () => void;
  onUp?: () => void;
  onDown?: () => void;
  /** Вправа з'єднана з наступною в суперсет */
  superOn?: boolean;
  onSuper?: () => void;
}) {
  const { exerciseById, historyOf, sessionsOn, saveSets, notes, removeExercise, draftOf, setDraft, settings, restBy, setRestFor, workoutOn, workouts } = useStore();
  // перші тренування: зайве ховаємо за «Ще», щоб лишились вага, повтори й галочка
  const novice = workouts.filter((w) => w.finishedAt).length < 3;
  const [more, setMore] = useState(false);
  const [warn, setWarn] = useState(-1);
  const plain = novice && !more;
  // ціль із програми: скільки підходів і в якому діапазоні повторів
  const target = templateById(workoutOn(date)?.typeId ?? 'free')?.targets?.[exerciseId];
  const range = target ? repRange(target.reps) : null;
  const restSec = restBy[exerciseId] ?? settings.restSec;
  // тап перемикає свій час відпочинку для цієї вправи; після найдовшого повертається загальний
  const nextRest = () => {
    const opts = [60, 90, 120, 180, 240, 300];
    const i = opts.findIndex((x) => x > restSec);
    setRestFor(exerciseId, i < 0 ? null : opts[i]);
  };
  const rest = useRest();
  const ex = exerciseById(exerciseId);
  const today = toDateKey();
  const history = historyOf(exerciseId);
  const prev = history.find((h) => h.date < date);
  const past = history.filter((h) => h.date < date);
  // найкращий підхід за всю історію: за розрахунковим максимумом, для вправ без ваги — за повторами
  const record = (() => {
    let best: { set: WorkSet; date: string; score: number } | null = null;
    for (const h of past)
      for (const st0 of workSets(h.sets)) {
        const score = st0.weight > 0 ? e1rm(st0.weight, st0.reps) : st0.reps / 1000;
        if (!best || score > best.score) best = { set: st0, date: h.date, score };
      }
    return best;
  })();
  const prevWork = prev ? workSets(prev.sets) : [];

  const [rows, setRowsState] = useState<Row[]>(() => {
    const saved = sessionsOn(date).find((s) => s.exerciseId === exerciseId)?.sets ?? [];
    // чернетка переживає виходи з екрана; вірна, поки кількість відмічених збігається із записаним
    const draft = draftOf(date, exerciseId);
    if (draft && draft.filter((r) => r.done).length === saved.length) {
      // записані підходи беремо зі збереженого: їх могли поправити на екрані вправи
      let k = 0;
      return draft.map((r) => {
        if (!r.done) return r;
        const s = saved[k++];
        return { ...r, weight: s.weight, reps: s.reps, warm: s.warm, feel: s.feel, kind: s.kind };
      });
    }
    const doneRows: Row[] = saved.map((s) => ({ weight: s.weight, reps: s.reps, warm: s.warm, feel: s.feel, kind: s.kind, done: true }));
    const savedWork = saved.filter((s) => !s.warm).length;
    // для минулих днів не підсовуємо нових підходів до вже записаного
    if (date < today && saved.length > 0) return doneRows;
    let planned: Row[] = prevWork.slice(savedWork).map((s) => ({ weight: s.weight, reps: s.reps, done: false }));
    if (!prevWork.length && saved.length === 0) {
      // першого разу цифр не вгадуємо: один порожній підхід, вагу вписуєш сам
      planned = [0, 1, 2].map(() => ({ weight: 0, reps: 0, done: false }));
    }
    if (target) {
      // програма каже, скільки підходів: добираємо до цього числа, цифри беремо з останнього відомого
      const lastKnown = planned[planned.length - 1] ?? prevWork[prevWork.length - 1];
      const base = lastKnown ? { weight: lastKnown.weight, reps: lastKnown.reps } : { weight: 0, reps: range?.[0] ?? 0 };
      if (!prevWork.length && saved.length === 0) planned = [];
      while (savedWork + planned.length < target.sets) planned.push({ ...base, done: false });
    }
    return [...doneRows, ...planned];
  });
  const [confirmRemove, setConfirmRemove] = useState(false);
  const setRows = (next: Row[]) => {
    setRowsState(next);
    setDraft(date, exerciseId, next);
  };

  if (!ex) return null;
  const g = groupById(ex.group);
  const unit = ex.timed ? tr("с") : tr("повт");

  const persist = (rs: Row[]) =>
    saveSets(
      exerciseId,
      date,
      rs.filter((r) => r.done).map((r): WorkSet => (r.warm ? { weight: r.weight, reps: r.reps, warm: true } : { weight: r.weight, reps: r.reps, ...(r.feel ? { feel: r.feel } : {}), ...(r.kind ? { kind: r.kind } : {}) })),
    );

  const toggle = (i: number) => {
    if (!rows[i].done && rows[i].reps <= 0) { setWarn(i); return; } // порожній підхід не записуємо
    setWarn(-1);
    if (!rows[i]?.done) haptic('tap');
    const next = rows.map((r, j) => (j === i ? { ...r, done: !r.done, feel: r.done ? undefined : r.feel } : r));
    setRows(next);
    persist(next);
    // у суперсеті відпочинок іде лише після другої вправи
    if (next[i].done && date === today && settings.autoRest !== false && !superOn) rest.start(restSec);
  };
  const edit = (i: number, p: Partial<Row>) => {
    const next = rows.map((r, j) => (j === i ? { ...r, ...p } : r));
    setRows(next);
    if (rows[i].done) persist(next);
  };
  const addRow = () => {
    const last = [...rows].reverse().find((r) => !r.warm);
    const base = last ?? { weight: 0, reps: 0 };
    setRows([...rows, { weight: base.weight, reps: base.reps, done: false }]);
  };
  const removeLast = () => {
    const next = rows.slice(0, -1);
    setRows(next);
    persist(next);
  };
  const addWarm = () => {
    const top = Math.max(0, ...rows.filter((r) => !r.warm).map((r) => r.weight));
    if (top <= 0) return;
    setRows([{ weight: Math.max(2.5, Math.round((top * 0.6) / 2.5) * 2.5), reps: 8, warm: true, done: false }, ...rows]);
  };

  const planned = rows.filter((r) => !r.done && !r.warm);
  const sug = prev ? suggestNext(prev.sets, ex.timed, equipOf(ex.id) === 'dumbbell', range) : null;
  const showSug = !!sug && planned.length > 0 && planned.some((r) => r.weight !== sug.weight || r.reps !== sug.reps);
  const applySug = () => {
    if (!sug) return;
    setRows(rows.map((r) => (!r.done && !r.warm ? { ...r, weight: sug.weight, reps: sug.reps } : r)));
  };
  const prs = markPRs(rows.map((r) => ({ weight: r.weight, reps: r.reps, warm: r.warm || !r.done })), past);
  const doneCount = rows.filter((r) => r.done).length;
  const allDone = rows.length > 0 && doneCount === rows.length;
  let workIdx = -1;
  const lastWork = rows.reduce((n, r, i) => (r.warm ? n : i), -1);
  // коли всі підходи відмічено, одразу відкриваємо наступну вправу
  const wasDone = useRef(allDone);
  useEffect(() => {
    if (allDone && !wasDone.current) onDone();
    wasDone.current = allDone;
  }, [allDone]);

  if (!open) {
    const work = rows.filter((r) => !r.warm);
    const wDone = work.filter((r) => r.done).length;
    return (
      <Tap onPress={onToggle} accessibilityRole="button" accessibilityLabel={tr("{0}, розгорнути", ex.name)}
        style={[st.mini, allDone && { borderColor: alpha(colors.up, 0.4) }]}>
        <View style={st.miniThumb}><ExerciseThumb ex={ex} width={56} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[st.exGroup, { color: g.color }]}>{g.name}</Text>
          <Text style={st.miniName} numberOfLines={2}>{ex.name}</Text>
          <Text style={st.miniSub} numberOfLines={1}>
            {allDone ? tr("зроблено") + ' · ' + fmtSets(work.map((r) => ({ weight: r.weight, reps: r.reps })) as any, ex.timed)
              : wDone > 0 ? tr("{0} з {1} підходів", wDone, work.length)
              : past.length > 0 ? tr("Минулого разу") + ': ' + fmtSets(past[0].sets, ex.timed)
              : target ? tr("{0} підх. × {1} повт.", target.sets, target.reps) : tr("Ще не робив")}
          </Text>
        </View>
        {allDone ? <Icon name="check" size={20} color={colors.up} stroke={3} /> : <Icon name="down" size={18} color={colors.faint} />}
      </Tap>
    );
  }

  return (
    <Card style={[st.card, allDone && { borderColor: alpha(colors.up, 0.4) }]}>
      <Tap onPress={onOpen} style={st.cardHead} accessibilityRole="button" accessibilityLabel={tr("{0}, подробиці", ex.name)}>
        <ExerciseThumb ex={ex} width={84} />
        <View style={{ flex: 1, minWidth: 0, marginLeft: 4 }}>
          <Text style={[st.exGroup, { color: g.color }]}>{g.name}</Text>
          <Text style={st.exName} numberOfLines={2}>{ex.name}</Text>
          {notes[exerciseId] ? <Text style={st.exNote} numberOfLines={2}>{notes[exerciseId]}</Text> : null}
        </View>
        {allDone ? <Text style={st.doneTag}>{tr("готово")}</Text> : <Icon name="right" size={18} color={colors.faint} />}
      </Tap>
      <Tap onPress={onToggle} hitSlop={8} style={st.collapse} accessibilityRole="button" accessibilityLabel={tr("Згорнути")}>
        <Icon name="up" size={16} color={colors.faint} />
      </Tap>

      {past.length > 0 ? (
        <View style={st.hist}>
          <View style={st.histCol}>
            <Text style={st.histWhen}>{tr("Минулого разу")}<Text style={st.histDate}>{'  '}{relativeDay(past[0].date)}</Text></Text>
            <Text style={st.histSets} numberOfLines={2}>{fmtSets(past[0].sets, ex.timed)}</Text>
          </View>
          {record ? (
            <View style={st.histCol}>
              <Text style={[st.histWhen, { color: colors.gold }]}>{tr("Твій рекорд")}<Text style={st.histDate}>{'  '}{record.date === past[0].date ? tr("минулого разу") : relativeDay(record.date)}</Text></Text>
              <Text style={st.histSets}>{fmtSet(record.set, ex.timed)}</Text>
            </View>
          ) : null}
        </View>
      ) : (
        <>
          {firstHint ? null : <Text style={st.first}>{tr("Першого разу: почни з легкої ваги.")}</Text>}
          <Text style={[st.first, !firstHint && { display: 'none' }]}>{ex.timed ? tr("Першого разу. Впиши, скільки секунд протримав, і натисни галочку.") : tr("Першого разу. Візьми вагу, з якою зробиш усі повтори рівно й без ривків. Після підходу впиши вагу й повтори та натисни галочку. Наступного разу підкажемо, що брати.")}</Text>
          <Tap onPress={onOpen} hitSlop={6} accessibilityRole="button"><Text style={[st.first, { color: colors.accent, fontWeight: '700', marginTop: 6 }]}>{tr("Як виконувати")} ›</Text></Tap>
        </>
      )}

      {target ? (
        <Text style={st.planLine}>{tr("За програмою:")} <Text style={{ color: colors.ink, fontWeight: '800' }}>{tr("{0} підх. × {1} повт.", target.sets, target.reps)}</Text></Text>
      ) : null}

      {showSug && sug && (
        <Tap onPress={applySug} style={st.goal} accessibilityRole="button">
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.goalText}>{tr("Ціль")}{' '}<Text style={{ color: g.color }}>{fmtSet({ weight: sug.weight, reps: sug.reps }, ex.timed)}</Text></Text>
            <Text style={st.goalWhy}>{sug.reason}</Text>
          </View>
          <Text style={[st.goalBtn, { color: g.color }]}>{tr("Підставити")}</Text>
        </Tap>
      )}

      <View style={st.colHead}>
        <Text style={[st.colText, { width: 24 }]}>#</Text>
        <Text style={[st.colText, { width: 80, textAlign: 'center' }]}>{ex.bodyweight ? tr("+кг") : tr("кг")}</Text>
        <View style={{ width: 16 }} />
        <Text style={[st.colText, { width: 64, textAlign: 'center' }]}>{ex.timed ? tr("сек") : tr("повт")}</Text>
        <Text style={[st.colText, { flex: 1, textAlign: 'right', paddingRight: 8 }]}>{past.length ? tr("було") : ''}</Text>
        <View style={{ width: 52 }} />
      </View>

      {rows.map((r, i) => {
        if (!r.warm) workIdx++;
        const p = r.warm ? undefined : prevWork[workIdx];
        const pr = prs[i];
        return (
          <React.Fragment key={i}>
          <View style={[st.row, r.done && { backgroundColor: alpha(colors.up, 0.1) }]}>
            <Tap
              onPress={() => !r.warm && edit(i, { kind: r.kind === 'drop' ? 'fail' : r.kind === 'fail' ? undefined : 'drop' })}
              disabled={!!r.warm || finished}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={r.kind === 'drop' ? tr("Дроп-сет. Натисни, щоб змінити тип") : r.kind === 'fail' ? tr("До відмови. Натисни, щоб змінити тип") : tr("Звичайний підхід. Натисни, щоб змінити тип")}
            >
              <Text style={[st.idx, r.warm && { color: colors.gold }, r.kind === 'drop' && { color: '#D9764A' }, r.kind === 'fail' && { color: colors.down }]}>
                {r.warm ? tr("Р") : r.kind === 'drop' ? tr("Д") : r.kind === 'fail' ? tr("В") : workIdx + 1}
              </Text>
            </Tap>
            <NumInput value={toW(r.weight)} decimal width={80} placeholder={ex.bodyweight ? tr("тіло") : tr("кг")} onChange={(v) => edit(i, { weight: fromW(v) })} />
            <Text style={st.x}>×</Text>
            <NumInput value={r.reps} width={64} onChange={(v) => edit(i, { reps: Math.max(0, Math.round(v)) })} />
            <View style={st.ghost}>
              {r.done && p && (r.weight > p.weight || (r.weight === p.weight && r.reps > p.reps)) ? (
                <View style={{ alignItems: 'flex-end' }}>
                  {r.weight > p.weight ? <Delta value={toWd(r.weight - p.weight)} unit={tr("кг")} /> : <Delta value={r.reps - p.reps} unit={unit} />}
                </View>
              ) : p ? (
                // без червоного: просто нагадуємо, що було минулого разу
                <Text style={st.ghostText}>{r.done && r.weight === p.weight && r.reps === p.reps ? tr("як минулого") : tr("було {0}", fmtSet(p, ex.timed))}</Text>
              ) : null}
              {pr && (
                <Text style={st.prTag}>{tr("рекорд")}</Text>
              )}
            </View>
            <Tap
              onPress={() => toggle(i)}
              style={[st.checkBtn, r.done && { backgroundColor: colors.up, borderColor: colors.up }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: r.done }}
              accessibilityLabel={tr("Підхід {0}: {1}", r.warm ? tr("розминки") : workIdx + 1, r.done ? tr("зроблено") : tr("відмітити"))}
            >
              <Icon name="check" size={26} color={r.done ? colors.bg : colors.faint} stroke={3} />
            </Tap>
          </View>
          {r.done && !r.warm && !ex.timed && i === lastWork && (allDone || r.feel) ? (
            <View style={st.feelRow}>
              <Text style={st.feelQ}>{tr("Як далося?")}</Text>
              {([1, 2, 3] as const).map((f) => {
                const on = r.feel === f;
                const c = f === 1 ? colors.up : f === 2 ? colors.ink : colors.down;
                return (
                  <Tap key={f} onPress={() => edit(i, { feel: on ? undefined : f })} hitSlop={4} style={[st.feel, on && { backgroundColor: alpha(c, 0.18), borderColor: alpha(c, 0.6) }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <Text style={[st.feelText, on && { color: c }]}>{f === 1 ? tr("легко") : f === 2 ? tr("норм") : tr("на межі")}</Text>
                  </Tap>
                );
              })}
            </View>
          ) : null}
          </React.Fragment>
        );
      })}

      {confirmRemove ? (
        <View style={st.confirmRow}>
          <Text style={st.confirmText}>{doneCount ? tr("Прибрати вправу й {0}?", countOf(doneCount, 'підхід', 'підходи', 'підходів')) : tr("Прибрати вправу з дня?")}</Text>
          <Tap onPress={() => removeExercise(date, exerciseId)} style={st.confirmBtn}><Text style={{ color: colors.down, fontWeight: '700' }}>{tr("Прибрати")}</Text></Tap>
          <Tap onPress={() => setConfirmRemove(false)} style={st.confirmBtn}><Text style={{ color: colors.ink }}>{tr("Ні")}</Text></Tap>
        </View>
      ) : (
        <>
        {warn >= 0 ? <Text style={[st.kindHint, { color: colors.accent }]}>{ex.timed ? tr("Спершу впиши секунди, тоді тисни галочку.") : tr("Спершу впиши повтори, тоді тисни галочку.")}</Text> : null}
        {!plain && !finished && rows.some((r) => !r.warm) && !rows.some((r) => r.kind) && doneCount === 0 ? (
          <Text style={st.kindHint}>{tr("Тап по номеру підходу позначає дроп-сет (Д) або підхід до відмови (В).")}</Text>
        ) : null}
        {!finished && !plain ? (
          <Tap onPress={nextRest} hitSlop={6} style={st.restRow} accessibilityRole="button" accessibilityLabel={tr("Відпочинок після підходу: {0}. Натисни, щоб змінити", fmtClock(restSec))}>
            <Icon name="timer" size={15} color={restBy[exerciseId] ? colors.accent : colors.faint} />
            <Text style={[st.restText, restBy[exerciseId] ? { color: colors.ink } : null]}>{tr("Відпочинок {0}", fmtClock(restSec))}</Text>
            <Text style={st.restHint}>{restBy[exerciseId] ? tr("свій для цієї вправи") : tr("як у всіх · змінити")}</Text>
          </Tap>
        ) : null}
        {!finished && onSuper && !plain ? (
          <Tap onPress={onSuper} hitSlop={6} style={st.restRow} accessibilityRole="button" accessibilityState={{ selected: !!superOn }}>
            <Icon name="layers" size={15} color={superOn ? colors.accent : colors.faint} />
            <Text style={[st.restText, superOn ? { color: colors.ink } : null]}>{superOn ? tr("У суперсеті з наступною") : tr("Зробити суперсет з наступною")}</Text>
            {superOn ? <Text style={st.restHint}>{tr("роз'єднати")}</Text> : null}
          </Tap>
        ) : null}
        <View style={st.foot}>
          <Tap onPress={addRow} hitSlop={6} style={st.footBtn} accessibilityRole="button"><Text style={[st.footText, { color: colors.ink }]}>{tr("+ підхід")}</Text></Tap>
          {!ex.timed && !plain && <Tap onPress={addWarm} hitSlop={6} style={st.footBtn} accessibilityRole="button"><Text style={st.footText}>{tr("розминка")}</Text></Tap>}
          {rows.length > 0 && <Tap onPress={removeLast} hitSlop={6} style={st.footBtn} accessibilityRole="button"><Text style={st.footText}>{tr("− підхід")}</Text></Tap>}
          {plain && !finished ? <Tap onPress={() => setMore(true)} hitSlop={6} style={st.footBtn} accessibilityRole="button"><Text style={st.footText}>{tr("ще…")}</Text></Tap> : null}
          <View style={st.footIcons}>
          {(onUp || onDown) && (
            <>
              <Tap onPress={onUp} disabled={!onUp} hitSlop={6} style={[st.iconBtn, !onUp && { opacity: 0.25 }]} accessibilityLabel={tr("Пересунути вище")}><Icon name="up" size={18} color={colors.muted} /></Tap>
              <Tap onPress={onDown} disabled={!onDown} hitSlop={6} style={[st.iconBtn, !onDown && { opacity: 0.25 }]} accessibilityLabel={tr("Пересунути нижче")}><Icon name="down" size={18} color={colors.muted} /></Tap>
            </>
          )}
          {doneCount === 0 && !finished && (
            <Tap onPress={onSwap} hitSlop={8} style={st.iconBtn} accessibilityLabel={tr("Замінити вправу")}><Icon name="repeat" size={18} color={colors.muted} /></Tap>
          )}
          <Tap onPress={() => (doneCount || rows.length ? setConfirmRemove(true) : removeExercise(date, exerciseId))} hitSlop={8} style={st.iconBtn} accessibilityLabel={tr("Прибрати вправу")}>
            <Icon name="trash" size={18} color={colors.muted} />
          </Tap>
          </View>
        </View>
        </>
      )}
    </Card>
  );
}

/** Невелике числове поле в рядку підходу */
function NumInput({
  value, onChange, decimal, width, placeholder,
}: {
  value: number; onChange: (v: number) => void; decimal?: boolean; width: number; placeholder?: string;
}) {
  const [text, setText] = useState(value ? fmtNum(value) : '');
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setText(value ? fmtNum(value) : ''); }, [value, focused]);
  return (
    <TextInput
      value={text}
      onChangeText={(t) => {
        setText(t);
        const n = t.trim() === '' ? 0 : parseNum(t);
        // 7067 замість 70 — це промах пальця, а не вага: такі числа не беремо
        if (n !== null && n <= (decimal ? 1500 : 999)) onChange(decimal ? n : Math.round(n));
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      placeholder={placeholder}
      placeholderTextColor={colors.faint}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      selectTextOnFocus
      style={[st.input, { width }]}
    />
  );
}

const st = StyleSheet.create({
  addedNote: { marginHorizontal: 16, marginBottom: 8, padding: 10, borderRadius: 12, backgroundColor: alpha(colors.accent, 0.12), color: colors.ink, fontSize: 13, fontWeight: '600' },
  jump: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  moveChip: { paddingHorizontal: 14, height: 42, borderRadius: 14, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  moveText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  link: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  head: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 6, overflow: 'hidden' },
  title: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 34, letterSpacing: 0.3, lineHeight: 38, marginTop: 6 },
  typeBtn: {
    flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingHorizontal: 14, height: 50,
    borderRadius: radius.m, gap: 10, borderWidth: 1,
  },
  typeDot: { width: 12, height: 12, borderRadius: 6 },
  typeText: { color: colors.ink, fontSize: 16, fontWeight: '700', flex: 1 },
  typeChange: { color: colors.muted, fontSize: 14, fontWeight: '700', marginTop: 8, textDecorationLine: 'underline' },
  typeList: { marginTop: 14, borderRadius: 20, backgroundColor: colors.surface, overflow: 'hidden' },
  typeOption: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, height: 56 },
  typeOptionActive: { backgroundColor: colors.surfaceHi },
  stats: { flexDirection: 'row', gap: 28, marginTop: 22 },
  stat: { minWidth: 0 },
  statBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.8 },
  statLabel: { color: colors.muted, fontSize: 13, marginTop: 2 },
  vs: { color: colors.muted, fontSize: 13, marginTop: 10 },
  superLink: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 28, marginVertical: -4 },
  superLine: { flex: 1, height: 2, borderRadius: 1, opacity: 0.6 },
  superText: { fontSize: 12, fontWeight: '800' },
  kindHint: { color: colors.faint, fontSize: 12, marginTop: 10 },
  planLine: { color: colors.muted, fontSize: 13, marginTop: 12 },
  restRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 12, minHeight: 28 },
  restText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  restHint: { color: colors.faint, fontSize: 12 },
  progWrap: { marginTop: 16, gap: 7 },
  progTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  progFill: { height: 8, borderRadius: 4 },
  progText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  emptyCard: { marginHorizontal: 20, marginTop: 26 },
  emptyTitle: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 22, letterSpacing: 0.3, lineHeight: 26 },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },
  hist: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  histCol: { gap: 2, flexShrink: 1, minWidth: 120 },
  histRow: { gap: 1 },
  histWhen: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  histDate: { color: colors.faint, fontSize: 12, fontWeight: '500' },
  histSets: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 15 },
  first: { color: colors.muted, fontSize: 13, marginTop: 10 },
  empty: { color: colors.muted, fontSize: 15, lineHeight: 22, paddingHorizontal: 20, marginTop: 20 },

  cards: { gap: 12, paddingHorizontal: 16, marginTop: 18 },
  card: { paddingVertical: 16, paddingHorizontal: 14, borderRadius: 22 },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  miniThumb: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', backgroundColor: '#EFE4CC' },
  miniName: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 1 },
  miniSub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  collapse: { position: 'absolute', top: 6, right: 8, padding: 4, opacity: 0.7 },
  finish: { marginHorizontal: 16, marginTop: 22, gap: 12 },
  finishAsk: { color: colors.ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2, paddingRight: 2 },
  plate: { width: 5, alignSelf: 'stretch', borderRadius: 3, minHeight: 26 },
  exName: { color: colors.ink, fontFamily: fonts.display, fontSize: 18, lineHeight: 22, letterSpacing: -0.4, marginTop: 2 },
  exNote: { color: colors.muted, fontSize: 12, marginTop: 2, fontStyle: 'italic' },
  doneTag: { color: colors.up, fontSize: 13, fontWeight: '800' },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  goalText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  goalWhy: { color: colors.muted, fontSize: 12, marginTop: 1 },
  goalBtn: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  colHead: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingHorizontal: 4 },
  colText: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 62, borderRadius: radius.m, paddingHorizontal: 4, marginTop: 4 },
  idx: { width: 24, color: colors.muted, fontFamily: fonts.displaySemi, fontSize: 13 },
  input: {
    height: 52, borderRadius: 12, backgroundColor: colors.surfaceHi, color: colors.ink, textAlign: 'center',
    fontFamily: fonts.display, fontSize: 23, padding: 0,
  },
  x: { width: 16, textAlign: 'center', color: colors.faint, fontSize: 16 },
  ghost: { flex: 1, minWidth: 0, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 8, gap: 3 },
  ghostText: { color: colors.muted, fontFamily: fonts.displayMedium, fontSize: 14 },
  prTag: { color: colors.gold, fontSize: 11, fontWeight: '800' },
  prTagText: { color: colors.bg, fontSize: 10, fontWeight: '800' },
  feelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, paddingTop: 8, paddingBottom: 2 },
  feelQ: { color: colors.muted, fontSize: 13, marginRight: 2 },
  feel: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  feelText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  checkBtn: {
    width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center',
  },
  exGroup: { fontSize: 12, fontWeight: '800' },
  kicker: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  typeSep: { borderTopWidth: 1, borderTopColor: colors.line },
  typeNum: { fontFamily: fonts.display, fontSize: 22, width: 22, textAlign: 'center' },
  footBtn: { height: 36, justifyContent: 'center', paddingHorizontal: 4 },
  footText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 10 },
  footIcons: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' },
  iconBtn: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  confirmText: { color: colors.ink, fontSize: 14, flex: 1, minWidth: 160 },
  confirmBtn: { paddingHorizontal: 16, paddingVertical: 12 },

  noteCard: { marginHorizontal: 16, padding: 16, borderRadius: 18, backgroundColor: colors.surface },
  noteInput: { color: colors.ink, fontSize: 15, lineHeight: 21, minHeight: 44, padding: 0, textAlignVertical: 'top' },
  deleteBox: { marginTop: 32, paddingHorizontal: 20 },
  deleteLink: { color: colors.down, fontSize: 14 },
  dock: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line,
  },
});

