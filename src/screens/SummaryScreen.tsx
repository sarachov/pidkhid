import React, { useRef, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Button, Card, Chip, Header, SectionTitle, Tap } from '../components/ui';
import { SetsDelta } from '../components/WorkoutParts';
import { dayFull, dayMini, dayTag, dayTemplates, extraNames, templateById } from '../data/templates';
import { useStore, workoutMs } from '../store';
import { cardioLine } from '../components/Cardio';
import { MascotBadge } from '../components/Achievements';
import { alpha, colors, fonts, mix, radius } from '../theme';
import {
  best1RM, fmtDuration, fmtInt, fmtNum, fmtSets, formatDay, formatDayLong, liftLike, markPRs, toDateKey, topWeight, volume, workSets,
  cmpProgress,
} from '../utils';
import { fmtW, toV, tr } from '../i18n';
import { drawWorkoutCard, shareCanvas, type WorkoutCardData } from '../monthCard';
import { type CardRef, shareCardNative, WorkoutShareCard } from '../components/ShareCard';
import { isNative } from '../native';

/** Підсумок тренування: що вийшло, рекорди і порівняння з минулим разом */
export function SummaryScreen({
  date,
  onBack,
  onDone,
}: {
  date: string;
  onBack: () => void;
  onDone: () => void;
}) {
  const { workoutOn, sessionsOn, historyOf, exerciseById, workouts, reopenWorkout, activities, startAnother } = useStore();
  const [another, setAnother] = useState(false);
  const cardio = activities.filter((a) => a.date === date);
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const workout = workoutOn(date);
  const t = templateById(workout?.typeId ?? 'free');
  const done = sessionsOn(date);
  const allS = useStore().sessions;
  const ordinal = done.length ? new Set(allS.filter((s) => s.date <= date).map((s) => s.date)).size : 0;
  const milestone = [1, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000].includes(ordinal);
  const setsCount = done.reduce((n, s) => n + workSets(s.sets).length, 0);
  const vol = done.reduce((n, s) => n + volume(s.sets), 0);
  const prevW = workouts.find((w) => w.typeId === t.id && w.date < date);
  // порівнюємо лише вправи, які є в обох тренуваннях, — інакше недороблене тренування завжди «▼»
  const prevS = prevW ? sessionsOn(prevW.date) : [];
  const both = new Set(prevS.map((s) => s.exerciseId).filter((id) => done.some((d) => d.exerciseId === id)));
  const prevVol = prevS.filter((s) => both.has(s.exerciseId)).reduce((n, s) => n + volume(s.sets), 0);
  const curVol = done.filter((s) => both.has(s.exerciseId)).reduce((n, s) => n + volume(s.sets), 0);
  const volDelta = prevVol > 0 && curVol > 0 ? Math.round(((curVol - prevVol) / prevVol) * 100) : null;
  const partial = both.size < new Set(prevS.map((s) => s.exerciseId)).size;
  const duration = workoutMs(workout);
  const earlier = (workout?.parts ?? []).map((p) => templateById(p.typeId)?.name).filter(Boolean);

  const items = done.map((s) => {
    const ex = exerciseById(s.exerciseId);
    const past = historyOf(s.exerciseId).filter((h) => h.date < date);
    return { s, ex, prev: past[0], pr: markPRs(s.sets, past).some(Boolean) };
  });
  const records = items.filter((x) => x.pr && x.ex);
  const better = items.filter((x) => x.prev && cmpProgress(x.s.sets, x.prev.sets) > 0).length;

  // «прес (скручування)»: м'яз і вправа, яку відмітив
  const extrasLine = (() => {
    const by: Record<string, string[]> = {};
    for (const e of workout?.extras ?? []) {
      const [mu, exId] = e.split(':');
      const n = exId ? exerciseById(exId)?.name : undefined;
      (by[mu] ??= []);
      if (n && !by[mu].includes(n)) by[mu].push(n);
    }
    return Object.keys(by).map((mu) => extraNames([mu]) + (by[mu].length ? ` (${by[mu].join(', ').toLowerCase()})` : '')).join(', ');
  })();

  const text = () =>
    [
      `${dayFull(t)}, ${formatDayLong(date)}`,
      ...items.map((x) => (x.ex ? `${x.ex.name}: ${fmtSets(x.s.sets, x.ex.timed)}` : '')),
      workout?.extras?.length ? tr("Додатково: {0}", extrasLine) : '',
      tr("Разом: {0} підходів, {1} кг{2}", setsCount, fmtInt(toV(vol)), duration ? `, ${fmtDuration(duration)}` : ''),
    ]
      .filter(Boolean)
      .join('\n');

  const copy = async () => {
    try {
      if (Platform.OS === 'web') await (navigator as any).clipboard.writeText(text());
      else await Share.share({ message: text() });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // буфер обміну може бути недоступний
    }
  };

  const like = liftLike(vol);
  const cardRef = useRef<CardRef>(null);
  const cardData = (transparent = false): WorkoutCardData => ({
    kicker: dayTag(t),
    title: t.id === 'free' ? formatDayLong(date) : t.name,
    date: formatDayLong(date),
    color: t.color,
    duration: duration > 60000 ? fmtDuration(duration) : null,
    sets: setsCount,
    kg: vol,
    records: records.length,
    items: items.filter((x) => x.ex).map((x) => ({ name: x.ex!.name, sets: fmtSets(x.s.sets, x.ex!.timed), pr: x.pr })),
    like,
    transparent,
  });
  const shareImg = async (transparent = false) => {
    try {
      if (isNative) {
        const r = await shareCardNative(cardRef, `virtus-${date}.png`);
        setShareMsg(r === 'failed' ? tr("Не вийшло створити картинку.") : null);
        return;
      }
      const c = await drawWorkoutCard(cardData(transparent));
      const r = await shareCanvas(c, `virtus-${date}${transparent ? '-story' : ''}.png`);
      setShareMsg(r === 'saved' ? tr("Картинку збережено в «Завантаження».") : r === 'failed' ? tr("Не вийшло створити картинку.") : null);
    } catch {
      setShareMsg(tr("Не вийшло створити картинку."));
    }
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={formatDay(date)} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        <View style={[st.hero, { backgroundColor: mix(t.color, colors.surface, 0.17), borderColor: alpha(t.color, 0.4) }]}>
          <Text style={[st.kicker, { color: t.color }]}>{dayTag(t)}</Text>
          <Text style={st.title}>{workout?.finishedAt ? tr("Тренування завершено") : tr("Підсумок дня")}</Text>
          <Text style={st.sub}>{[...earlier, t.id === 'free' && !earlier.length ? null : t.name].filter(Boolean).join(' + ')}{earlier.length || t.id !== 'free' ? ', ' : ''}{formatDayLong(date)}</Text>
          <View style={st.stats}>
            {duration > 60000 ? <Big value={fmtDuration(duration)} label={tr("тривалість")} /> : null}
            <Big value={String(setsCount)} label={tr("підходів")} />
            <Big value={fmtInt(toV(vol))} label={tr("кг об'єму")} />
          </View>
          {like ? <Text style={[st.delta, { color: colors.ink }]}>{like}.</Text> : null}
          {volDelta !== null && (
            <Text style={[st.delta, { color: volDelta > 0 ? colors.up : volDelta < 0 ? colors.down : colors.muted }]}>
              {volDelta > 0 ? '▲' : volDelta < 0 ? '▼' : '='} {Math.abs(volDelta)}{partial ? tr("% об'єму в тих самих вправах, що й {0}", formatDay(prevW!.date)) : <>{tr("% об'єму до минулого разу (")}{formatDay(prevW!.date)})</>}
            </Text>
          )}
        </View>

        {ordinal > 0 ? (
          milestone ? (
            <View style={st.mile}>
              <MascotBadge size={64} onPress={() => {}} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.mileBig}>{tr("Тренування № {0}", ordinal)}</Text>
                <Text style={st.meta}>{ordinal === 1 ? tr("Перше записане. Найважче вже позаду: ти почав.") : tr("Кругла цифра. Легіон таких пам’ятає.")}</Text>
              </View>
            </View>
          ) : (
            <Text style={st.ordinal}>{tr("Тренування № {0}", ordinal)}</Text>
          )
        ) : null}

        {cardio.length > 0 && (
          <>
            <SectionTitle hint={tr("{0} хв", cardio.reduce((n, a) => n + a.minutes, 0))}>{tr("Кардіо")}</SectionTitle>
            <Card style={st.group}>
              {cardio.map((a, i) => (
                <View key={a.id} style={[st.recRow, i < cardio.length - 1 && st.divider]}>
                  <Text style={[st.name, { flex: 1 }]} numberOfLines={1}>{cardioLine(a)}</Text>
                </View>
              ))}
            </Card>
          </>
        )}

        {records.length > 0 && (
          <>
            <SectionTitle hint={`${records.length}`}>{tr("Нові рекорди")}</SectionTitle>
            <Card style={st.group}>
              {records.map((x, i) => (
                <View key={x.s.id} style={[st.recRow, i < records.length - 1 && st.divider]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.name} numberOfLines={1}>{x.ex!.name}</Text>
                    <Text style={st.meta}>{tr("розрахунковий максимум ≈")}{' '}{fmtW(Math.round(best1RM(x.s.sets) * 2) / 2)}{' '}{tr("кг")}</Text>
                  </View>
                  <Text style={st.recVal}>{fmtW(topWeight(x.s.sets))} <Text style={st.recUnit}>{tr("кг")}</Text></Text>
                </View>
              ))}
            </Card>
          </>
        )}

        <SectionTitle hint={items.some((x) => x.prev) ? tr("{0} / {1} краще, ніж було", better, items.filter((x) => x.prev).length) : undefined}>{tr("Вправи")}</SectionTitle>
        {items.length === 0 ? (
          <Text style={st.empty}>{tr("У цей день ще нічого не записано.")}</Text>
        ) : (
          <Card style={st.group}>
            {items.map((x, i) =>
              x.ex ? (
                <View key={x.s.id} style={[st.exRow, i < items.length - 1 && st.divider]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.name} numberOfLines={1}>{x.ex.name}</Text>
                    <Text style={st.sets}>{fmtSets(x.s.sets, x.ex.timed)}</Text>
                  </View>
                  <SetsDelta sets={x.s.sets} prev={x.prev?.sets} timed={x.ex.timed} />
                </View>
              ) : null,
            )}
          </Card>
        )}

        {workout?.extras?.length ? (
          <Text style={st.extras}>{tr("Додатково:")}{' '}{extrasLine}</Text>
        ) : null}
        {workout?.note ? (
          <Card style={[st.group, { padding: 14, marginTop: 12 }]}>
            <Text style={st.note}>{workout.note}</Text>
          </Card>
        ) : null}

        <View style={st.actions}>
          {isNative && items.length > 0 ? (
            <>
              <Button icon="upload" label={tr("Поділитись картинкою")} color={t.color} onPress={() => shareImg(false)} style={{ height: 48 }} />
              {/* картка для знімка: стоїть поза екраном */}
              <View style={{ position: 'absolute', left: -5000, top: 0 }} pointerEvents="none"><WorkoutShareCard ref={cardRef} d={cardData()} /></View>
            </>
          ) : null}
          {Platform.OS === 'web' && items.length > 0 ? (
            <>
              <Button icon="upload" label={tr("Поділитись картинкою")} color={t.color} onPress={() => shareImg(false)} style={{ height: 48 }} />
              <Button kind="ghost" icon="upload" label={tr("Прозора, щоб накласти на своє фото")} onPress={() => shareImg(true)} style={{ height: 48 }} />
            </>
          ) : null}
          {shareMsg ? <Text style={st.shareMsg}>{shareMsg}</Text> : null}
          <Button kind="ghost" icon={copied ? 'check' : 'copy'} label={copied ? tr("Скопійовано") : tr("Скопіювати підсумок")} onPress={copy} style={{ height: 48 }} />
          {workout?.finishedAt ? (
            <Tap onPress={() => { reopenWorkout(date); onBack(); }} hitSlop={8} style={{ alignSelf: 'center', marginTop: 6 }}>
              <Text style={st.reopen}>{tr("Повернутися до тренування й дописати")}</Text>
            </Tap>
          ) : null}
          {workout?.finishedAt && date === toDateKey() ? (
            another ? (
              <View style={{ gap: 8, marginTop: 10 }}>
                <Text style={st.meta}>{tr("Яке тренування буде другим? Зроблене лишиться, час складеться.")}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {dayTemplates.map((d) => (
                    <Chip key={d.id} label={dayFull(d)} onPress={() => { startAnother(date, d.id); onBack(); }} />
                  ))}
                </View>
              </View>
            ) : (
              <Button kind="ghost" icon="plus" label={tr("Ще одне тренування сьогодні")} onPress={() => setAnother(true)} style={{ height: 48, marginTop: 6 }} />
            )
          ) : null}
        </View>
      </ScrollView>

      <View style={[st.dock, { paddingBottom: insets.bottom + 12 }]}>
        <Button label={tr("Готово")} icon="check" color={t.color} onPress={onDone} />
      </View>
    </View>
  );
}

function Big({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={st.bigNum} numberOfLines={1}>{value}</Text>
      <Text style={st.bigLabel}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  mile: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: alpha(colors.accent, 0.1), borderWidth: 1, borderColor: alpha(colors.accent, 0.4) },
  mileBig: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, textTransform: 'uppercase' },
  ordinal: { color: colors.faint, fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 12 },
  hero: { marginHorizontal: 16, marginTop: 6, padding: 22, borderRadius: 26, borderWidth: 1 },
  kicker: { fontSize: 14, fontWeight: '700' },
  title: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 27, letterSpacing: 0.3, lineHeight: 30, marginTop: 4 },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  stats: { flexDirection: 'row', gap: 12, marginTop: 20 },
  bigNum: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.5, lineHeight: 24 },
  bigLabel: { color: colors.muted, fontSize: 12, marginTop: 1 },
  delta: { fontSize: 14, fontWeight: '700', marginTop: 14 },
  group: { marginHorizontal: 16, overflow: 'hidden' },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14 },
  recIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: alpha(colors.gold, 0.14), alignItems: 'center', justifyContent: 'center' },
  recVal: { color: colors.ink, fontFamily: fonts.display, fontSize: 17 },
  recUnit: { color: colors.muted, fontSize: 10, fontFamily: fonts.displayMedium },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 14 },
  name: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  sets: { color: colors.ink, opacity: 0.85, fontFamily: fonts.displayMedium, fontSize: 13, marginTop: 2 },
  empty: { color: colors.muted, fontSize: 15, paddingHorizontal: 20 },
  extras: { color: colors.muted, fontSize: 14, paddingHorizontal: 20, marginTop: 14 },
  note: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  actions: { paddingHorizontal: 16, marginTop: 18, gap: 8 },
  shareMsg: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  reopen: { color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
  dock: {
    position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line,
  },
});
