import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseThumb } from '../components/ExerciseArt';
import { Icon } from '../components/Icon';
import { Tap } from '../components/ui';
import { DayTemplate, dayTemplates, freeDay } from '../data/templates';
import { presetExercises } from '../data/exercises';
import { ProgramBuilder } from './ProgramBuilder';
import { ProgramCatalog } from './program/ProgramCatalog';
import { DayPlan } from './program/DayPlan';
import { DayStat, useProgramDays } from './program/useProgramDays';
import { useAccount } from '../cloud/account';
import { programOf, programs } from '../data/programs';
import { Session, useStore } from '../store';
import { alpha, colors, groupById } from '../theme';
import { BRAND, Grad, SoftGlow } from '../components/Glow';
import { countOf, fmtNum, fmtSet, formatDayShort, relativeDay, suggestNext, toDateKey, topWeight, workSets } from '../utils';
import { fmtW, toT, tr } from '../i18n';

type Sugg = { text: string; up: boolean };
const presetIds = new Set(presetExercises.map((e) => e.id));
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Що спробувати наступного разу, з того, як пройшов минулий */
export function suggest(s: Session, timed = false, dumbbell = false): Sugg {
  // те саме правило, що й «Ціль» у тренуванні
  const n = suggestNext(s.sets, timed, dumbbell);
  if (!n) return { text: '', up: false };
  const top = topWeight(s.sets);
  if (timed) return { text: tr("{0} с: на 5 секунд довше", n.reps), up: false };
  if (n.weight <= 0) return { text: tr("{0} повторів: +1 до рекорду", n.reps), up: false };
  if (n.weight > top) return { text: tr("{0} кг × {1}: додай {2} кг", fmtW(n.weight), n.reps, fmtNum(Math.round((n.weight - top) * 10) / 10)), up: true };
  const ws = workSets(s.sets).filter((x) => x.weight === top);
  const min = Math.min(...ws.map((x) => x.reps));
  if (n.reps > min) return { text: tr("{0} кг × {1}: та сама вага, +1 повтор", fmtW(top), n.reps), up: false };
  return { text: tr("{0} кг × {1}: закріпи ту саму вагу", fmtW(top), n.reps), up: false };
}

const SERIF = Platform.select({ web: 'Georgia, "Times New Roman", serif', default: undefined }) as string | undefined;
const GREEN = '#8FBF7A';
function roman(n: number): string {
  const map: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, r] of map) while (n >= v) { out += r; n -= v; }
  return out || 'I';
}

/** Монета дня з римською цифрою: зроблений — золота, наступний — із золотим обідком, решта — контур */
function Coin({ d, size = 44 }: { d: DayStat; size?: number }) {
  const done = d.state === 'done';
  const hot = d.state === 'next' || d.state === 'today';
  return (
    <View style={[c.coin, { width: size, height: size, borderRadius: size / 2 }, done && c.coinDone, hot && c.coinHot, d.state === 'never' && c.coinNever]}>
      {done ? <Grad colors={['#F1DDA0', '#B98F36']} angle="down" style={StyleSheet.absoluteFill} /> : null}
      <Text style={[c.coinText, { fontSize: size * 0.4, lineHeight: size * 0.5 }, done && { color: colors.onAccent }, hot && { color: colors.accent }]}>{ROMAN[d.index] ?? String(d.index + 1)}</Text>
    </View>
  );
}

const statusOf = (d: DayStat, phone: boolean): { text: string; color: string } =>
  d.state === 'today' ? { text: tr("Сьогодні"), color: GREEN }
    : d.state === 'next' ? { text: tr("Наступний"), color: colors.accent }
      : d.state === 'done' ? { text: phone ? formatDayShort(d.doneOn!) : tr("Зроблено · {0}", formatDayShort(d.doneOn!)), color: GREEN }
        : d.state === 'never' ? { text: tr("Ще не було"), color: colors.faint }
          : { text: tr("У черзі"), color: colors.muted };

const tons = (x: number) => fmtNum(toT(Math.round(x * 10) / 10));

/** Мої дні: наступне тренування, коло програми монетами і план вибраного дня */
export function ProgramScreen({
  onOpenDay, onOpenExercise, startCreate = false, startCatalog = false, onExercises,
}: { onExercises?: () => void; startCatalog?: boolean; onBack?: () => void; onOpenDay: (date: string) => void; onOpenExercise: (id: string) => void; startCreate?: boolean }) {
  const { workouts, startWorkout, program, programName, setProgram, exercises, addExercise, settings, setSettings } = useStore();
  const acc = useAccount();
  const insets = useSafeAreaInsets();
  const width = useWindowDimensions().width;
  const phone = width < 1000;
  const pd = useProgramDays();
  const { days, heroId, todayW } = pd;
  const [mode, setMode] = useState<'main' | 'catalog' | 'edit'>(startCreate ? 'edit' : startCatalog ? 'catalog' : 'main');
  const [blank, setBlank] = useState(startCreate);
  const [sel, setSel] = useState<string | null>(null);
  const [dayOpen, setDayOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const scroller = useRef<any>(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [mode, dayOpen]);

  const today = toDateKey();
  const curProg = programOf(dayTemplates);
  const fromCoach = !!acc.coach && !programName && !curProg && !!program;
  const progName = curProg ? curProg.name : programName || tr("Моя програма");
  const hero = days.find((x) => x.t.id === heroId) ?? days[0];
  const d = days.find((x) => x.t.id === sel) ?? hero;
  if (!hero || !d) return null;

  const start = (t: DayTemplate) => {
    if (!todayW) startWorkout(today, t.id);
    onOpenDay(today);
  };
  const startLabel = todayW ? (pd.todayDone ? tr("Продовжити тренування") : tr("Відкрити сьогодні")) : tr("Почати тренування");
  const toMain = () => { setMode('main'); setBlank(false); setDayOpen(false); setMenu(false); };
  const openCatalog = () => { setBlank(false); setMode('catalog'); setMenu(false); };
  const openEdit = () => { setBlank(false); setMode('edit'); setMenu(false); };
  // типова програма без збереженої своєї: редактор відкриваємо з тих вправ, які людина справді робить у цей день,
  // щоб він показував те саме, що картка дня
  const editStart = program ? dayTemplates : dayTemplates.map((t) => {
    const goals = pd.days.find((d) => d.t.id === t.id)?.goals ?? [];
    return goals.length ? { ...t, blocks: goals.map((g) => ({ title: groupById(g.ex.group).name, ids: [g.ex.id] })) } : t;
  });

  const pad = phone
    ? { paddingTop: insets.top + 16, paddingBottom: 28, paddingHorizontal: 16, width: '100%' as const, maxWidth: 560, alignSelf: 'center' as const }
    : { paddingTop: 30, paddingBottom: 56, paddingHorizontal: 28, width: '100%' as const, maxWidth: 1236, alignSelf: 'center' as const };

  const Back = ({ label }: { label: string }) => (
    <Tap onPress={toMain} hitSlop={10} style={c.back} accessibilityRole="button">
      <Icon name="left" size={18} color={colors.ink} />
      <Text style={c.backText}>{label}</Text>
    </Tap>
  );

  if (mode === 'catalog') {
    return (
      <ScrollView ref={scroller} contentContainerStyle={pad}>
        <Back label={tr("Мої дні")} />
        <ProgramCatalog
          phone={phone}
          currentId={curProg?.id ?? null}
          currentName={progName}
          hasOwn={!curProg && !!program}
          recommendDays={pd.goal}
          onPick={(id) => {
            const pr = programs.find((x) => x.id === id);
            if (!pr) return;
            setProgram(pr.days, null);
            setSel(null);
            toMain();
          }}
          onCreate={() => { setBlank(true); setMode('edit'); }}
        />
      </ScrollView>
    );
  }
  if (mode === 'edit') {
    return (
      <ScrollView ref={scroller} contentContainerStyle={pad}>
        <Back label={tr("Мої дні")} />
        <ProgramBuilder
          key={blank ? 'blank' : 'cur:' + (programName ?? '') + dayTemplates.length}
          blank={blank}
          startCount={settings.weeklyGoal}
          start={editStart}
          startName={programName || curProg?.name || ''}
          customExercises={exercises.filter((e) => !presetIds.has(e.id))}
          addExercise={addExercise}
          phone={phone}
          onCancel={() => { if (blank) { setBlank(false); setMode('catalog'); } else toMain(); }}
          onSave={(ds, nm) => { setProgram(ds, nm); if (!workouts.length && ds.length >= 1 && ds.length <= 7 && ds.length !== settings.weeklyGoal) setSettings({ weeklyGoal: ds.length }); setSel(null); toMain(); }}
          onReset={!blank && program && !curProg ? () => { setProgram(null, null); setSel(null); toMain(); } : undefined}
        />
      </ScrollView>
    );
  }

  // ще нема ні своєї програми, ні жодного тренування за програмою: не показуємо чужий спліт, а даємо вибір
  if (!program && !workouts.some((w) => w.typeId !== 'free')) {
    return (
      <ScrollView ref={scroller} contentContainerStyle={pad}>
        <Text style={[c.h1, phone && { fontSize: 28, lineHeight: 34 }]}>{tr("Мої дні")}</Text>
        <Text style={[c.sub, { maxWidth: 520 }]}>{tr("Тут житимуть твої тренувальні дні: наприклад «Груди + спина», «Ноги», «Плечі + руки». Вони йдуть по колу, і програма сама підкаже, який наступний.")}</Text>
        <View style={{ gap: 12, marginTop: 20, maxWidth: 520 }}>
          <Tap onPress={() => { setBlank(true); setMode('edit'); }} style={[c.half, { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', padding: 18, borderColor: colors.accent }]} accessibilityRole="button">
            <Text style={[c.halfTitle, { fontSize: 17 }]}>{tr("Скласти свою програму")}</Text>
            <Text style={[c.halfSub, { fontSize: 13, lineHeight: 18 }]}>{tr("Три кроки: скільки днів, як вони звуться, які вправи. Займе пару хвилин.")}</Text>
          </Tap>
          <Tap onPress={openCatalog} style={[c.half, { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', padding: 18 }]} accessibilityRole="button">
            <Text style={[c.halfTitle, { fontSize: 17 }]}>{tr("Взяти готову програму")}</Text>
            <Text style={[c.halfSub, { fontSize: 13, lineHeight: 18 }]}>{tr("Якщо не знаєш, із чого почати: вправи вже підібрані, потім зміниш під себе.")}</Text>
          </Tap>
          <Tap onPress={() => start(freeDay)} style={[c.half, c.free, { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', padding: 18 }]} accessibilityRole="button">
            <Text style={[c.halfTitle, { fontSize: 15 }]}>+ {tr("Вільне тренування")}</Text>
            <Text style={c.halfSub}>{tr("Без програми: просто записуй вправи, які робиш сьогодні.")}</Text>
          </Tap>
        </View>
      </ScrollView>
    );
  }

  const inProgress = hero.state === 'today';
  const eyebrow = inProgress
    ? (pd.todayDone ? tr("Триває зараз · зроблено {0} з {1}", pd.todayDone, pd.todayPlanned) : tr("Сьогодні в роботі"))
    : tr("Наступне за чергою");
  const muscles = [...new Set(hero.t.blocks.map((b) => b.title))];
  const dT = hero.prevTons !== null ? Math.round((hero.lastTons - hero.prevTons) * 10) / 10 : null;
  const meta = (x: DayStat) => [
    countOf(x.goals.length, 'вправа', 'вправи', 'вправ'),
    x.avgMin ? tr("≈ {0} хв", x.avgMin) : null,
    x.count ? tr("{0} т", tons(x.lastTons)) : null,
  ].filter(Boolean).join(' · ');

  const startBtn = (t: DayTemplate, big: boolean) => (
    <Tap onPress={() => start(t)} style={[c.start, big && c.startBig, phone && { alignSelf: 'stretch' }]} accessibilityRole="button">
      <Grad colors={['#F1DDA0', '#D8B25A']} angle="right" style={StyleSheet.absoluteFill} />
      <Text style={[c.startText, big && { fontSize: 17 }]}>{startLabel}</Text>
      <Icon name="right" size={18} color={colors.onAccent} />
    </Tap>
  );

  const heroEl = (
    <View style={[c.hero, phone && c.heroPhone]}>
      <SoftGlow color={colors.accent} cx="0%" cy="0%" r="90%" opacity={0.22} />
      <Text style={[c.water, phone && { fontSize: 190, lineHeight: 190, right: 6, top: -34 }]} pointerEvents="none">{ROMAN[hero.index] ?? ''}</Text>
      <View style={[{ gap: 28 }, !phone && { flexDirection: 'row', alignItems: 'stretch' }]}>
        <View style={!phone ? { width: 400 } : undefined}>
          <Text style={[c.eyebrow, inProgress && { color: GREEN }]}>{eyebrow}</Text>
          <Text style={[c.heroName, phone && { fontSize: 25, lineHeight: 30 }]}>{hero.t.name}</Text>
          {phone ? (
            <Text style={c.heroMeta}>{meta(hero)}{dT ? <Text style={{ color: dT > 0 ? GREEN : colors.down }}>{dT > 0 ? ' ▲ ' : ' ▼ '}{tons(Math.abs(dT))}</Text> : null}</Text>
          ) : (
            <>
              <View style={c.chips}>{muscles.map((m) => <View key={m} style={c.chip}><Text style={c.chipText}>{m}</Text></View>)}</View>
              <View style={c.stats}>
                <Stat n={String(hero.goals.length)} l={countOf(hero.goals.length, 'вправа', 'вправи', 'вправ').replace(/^\d+\s/, '')} />
                {hero.avgMin ? <Stat n={`≈ ${hero.avgMin}`} l={tr("хв у середньому")} /> : null}
                <Stat n={hero.count ? tr("{0} т", tons(hero.lastTons)) : '—'} l={tr("минулого разу")} sub={dT ? { text: `${dT > 0 ? '▲' : '▼'} ${tons(Math.abs(dT))}`, color: dT > 0 ? GREEN : colors.down } : undefined} />
                <Stat n={`${hero.count}×`} l={hero.lastDate ? tr("востаннє {0}", relativeDay(hero.lastDate)) : tr("ще не було")} />
              </View>
            </>
          )}
          {phone ? (
            <View style={c.heroThumbs}>
              {hero.goals.slice(0, 5).map((g) => <View key={g.ex.id} style={c.thumb}><ExerciseThumb ex={g.ex} width={50} /></View>)}
              {hero.goals.length > 5 ? <Text style={c.more}>+{hero.goals.length - 5}</Text> : null}
            </View>
          ) : null}
          <View style={{ marginTop: phone ? 16 : 26, flexDirection: 'row' }}>{startBtn(hero.t, true)}</View>
        </View>
        {!phone ? (
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={c.goalsHead}>
              <Text style={c.goalsTitle}>{tr("Цілі на це тренування")}{hero.lastDate ? <Text style={c.goalsSub}>{'  ·  '}{tr("за тренуванням {0}", formatDayShort(hero.lastDate))}</Text> : null}</Text>
              {hero.goals.some((g) => g.step === 'weight' || g.step === 'reps') ? <Text style={c.goalsSub}>{tr("{0} із {1} з приростом", hero.goals.filter((g) => g.step === 'weight' || g.step === 'reps').length, hero.goals.length)}</Text> : null}
            </View>
            <View style={c.tiles}>
              {hero.goals.slice(0, 8).map((g) => (
                <Tap key={g.ex.id} onPress={() => onOpenExercise(g.ex.id)} style={c.tile} accessibilityRole="button">
                  <View style={c.thumb}><ExerciseThumb ex={g.ex} width={48} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={c.tileName} numberOfLines={2}>{g.ex.name}</Text>
                    <Text style={[c.tileGoal, !g.target && { color: colors.faint }]} numberOfLines={1}>{g.target ? fmtSet(g.target, g.ex.timed) : tr("перший раз")}</Text>
                  </View>
                </Tap>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );

  const weekEl = (
    <View style={c.week}>
      <Text style={c.weekText}>{tr("Цього тижня")}{' '}<Text style={{ color: colors.ink, fontWeight: '800' }}>{tr("{0} з {1}", pd.weekDone, pd.goal)}</Text></Text>
      {!phone ? pd.week.map((w, i) => (
        <View key={w.date} style={[c.dot, w.trained && c.dotOn, w.today && !w.trained && c.dotToday]}>
          <Text style={[c.dotText, w.trained && { color: colors.onAccent }, w.today && !w.trained && { color: colors.ink }]}>{[tr("Пн"), tr("Вт"), tr("Ср"), tr("Чт"), tr("Пт"), tr("Сб"), tr("Нд")][i]}</Text>
        </View>
      )) : null}
    </View>
  );

  const many = days.length > (phone ? 4 : 4);
  const cards = days.map((x) => {
    const on = x.t.id === d.t.id;
    const st = statusOf(x, phone);
    if (phone) {
      return (
        <Tap key={x.t.id} onPress={() => setSel(x.t.id)} style={[c.mini, many ? { width: 112 } : { flex: 1 }, on && c.cardOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
          <Coin d={x} size={44} />
          <Text style={c.miniName} numberOfLines={3}>{x.t.name}</Text>
          <Text style={[c.miniStatus, { color: st.color }]} numberOfLines={1}>{st.text}</Text>
        </Tap>
      );
    }
    return (
      <Tap key={x.t.id} onPress={() => setSel(x.t.id)} style={[c.card, many ? { width: 260 } : { flex: 1 }, on && c.cardOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
        <View style={c.cardTop}>
          <Coin d={x} size={44} />
          <Text style={[c.status, { color: st.color }]} numberOfLines={2}>{st.text}</Text>
        </View>
        <Text style={c.cardName} numberOfLines={2}>{x.t.name}</Text>
        <Text style={c.cardMeta} numberOfLines={1}>{meta(x)}</Text>
        <View style={c.cardThumbs}>
          {x.goals.slice(0, many ? 4 : 5).map((g) => <View key={g.ex.id} style={c.thumbS}><ExerciseThumb ex={g.ex} width={42} /></View>)}
          {x.goals.length > (many ? 4 : 5) ? <Text style={c.more}>+{x.goals.length - (many ? 4 : 5)}</Text> : null}
        </View>
        <View style={c.cardFoot}>
          <Text style={c.cardCount} numberOfLines={1}>{x.count ? `${countOf(x.count, 'раз', 'рази', 'разів')} · ${relativeDay(x.lastDate!)}` : tr("ще не було")}</Text>
          <Tap onPress={() => start(x.t)} style={[c.pill, (x.state === 'next' || x.state === 'today') && c.pillGold]} accessibilityRole="button">
            <Text style={[c.pillText, (x.state === 'next' || x.state === 'today') && { color: colors.onAccent }]}>{todayW ? tr("Відкрити") : x.state === 'done' ? tr("Повторити") : tr("Почати")}</Text>
          </Tap>
        </View>
      </Tap>
    );
  });
  const freeEl = phone ? null : (
    <Tap key="free" onPress={() => start(freeDay)} style={[c.card, c.free, { width: 220 }]} accessibilityRole="button">
      <View style={c.freePlus}><Icon name="plus" size={18} color={colors.muted} /></View>
      <Text style={c.cardName}>{tr("Вільне тренування")}</Text>
      <Text style={c.cardMeta}>{tr("Без плану: вправи вибираєш сам. Черга днів не зсувається.")}</Text>
      <View style={{ flex: 1 }} />
      <View style={[c.pill, { alignSelf: 'stretch', alignItems: 'center' }]}><Text style={c.pillText}>{tr("Почати без плану")}</Text></View>
    </Tap>
  );
  const cycleEl = (
    <>
      <View style={c.cycleHead}>
        <Text style={[c.h2, phone && { fontSize: 18 }]}>{tr("Черга днів")}</Text>
        {weekEl}
      </View>
      {many ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: phone ? 8 : 14 }}>{cards}{freeEl}</ScrollView>
      ) : (
        <View style={{ flexDirection: 'row', gap: phone ? 8 : 14, alignItems: 'stretch' }}>{cards}{freeEl}</View>
      )}
    </>
  );

  // телефон: відкритий день на весь екран
  if (phone && dayOpen) {
    return (
      <ScrollView ref={scroller} contentContainerStyle={pad}>
        <Back label={tr("Мої дні")} />
        <View style={c.dayHead}>
          <Coin d={d} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[c.status, { color: statusOf(d, false).color }]}>{statusOf(d, false).text}</Text>
            <Text style={c.dayName}>{d.t.name}</Text>
            <Text style={c.cardMeta}>{meta(d)}{d.count ? ` · ${countOf(d.count, 'раз', 'рази', 'разів')}` : ''}</Text>
          </View>
        </View>
        <View style={{ marginTop: 14, flexDirection: 'row' }}>{startBtn(d.t, true)}</View>
        <View style={{ marginTop: 16 }}>
          <DayPlan day={d} phone onOpenExercise={onOpenExercise} onEdit={openEdit} />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView ref={scroller} contentContainerStyle={pad}>
      <View style={c.top}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[c.h1, phone && { fontSize: 28, lineHeight: 34 }]}>{tr("Мої дні")}</Text>
          <Text style={c.sub} numberOfLines={2}>
            {fromCoach ? tr("Програма від тренера") : tr("Програма")}{' '}<Text style={{ color: colors.ink, fontWeight: '800' }}>«{progName}»</Text>{' · '}{tr("{0} по черзі", countOf(days.length, 'день', 'дні', 'днів'))}
          </Text>
        </View>
        {phone ? (
          <Tap onPress={() => setMenu(!menu)} style={c.ghost} accessibilityRole="button" accessibilityState={{ expanded: menu }}>
            <Text style={c.ghostText}>{tr("Програма")}</Text>
            <Icon name={menu ? 'up' : 'down'} size={15} color={colors.ink} />
          </Tap>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Tap onPress={openCatalog} style={c.ghost} accessibilityRole="button"><Text style={c.ghostText}>{tr("Готові програми")}</Text></Tap>
            <Tap onPress={openEdit} style={c.ghost} accessibilityRole="button"><Text style={c.ghostText}>{tr("Редагувати програму")}</Text></Tap>
          </View>
        )}
      </View>
      {phone && menu ? (
        <View style={c.menu}>
          <Tap onPress={openCatalog} style={c.menuRow} accessibilityRole="button"><Icon name="layers" size={17} color={colors.ink} /><Text style={c.menuText}>{tr("Готові програми")}</Text><Icon name="right" size={16} color={colors.faint} /></Tap>
          {onExercises ? <Tap onPress={() => { setMenu(false); onExercises?.(); }} style={c.menuRow} accessibilityRole="button"><Icon name="list" size={17} color={colors.ink} /><Text style={c.menuText}>{tr("Каталог вправ")}</Text><Icon name="right" size={16} color={colors.faint} /></Tap> : null}
          <Tap onPress={openEdit} style={[c.menuRow, c.menuLine]} accessibilityRole="button"><Icon name="sliders" size={17} color={colors.ink} /><Text style={c.menuText}>{tr("Редагувати програму")}</Text><Icon name="right" size={16} color={colors.faint} /></Tap>
        </View>
      ) : null}

      <View style={{ marginTop: phone ? 16 : 22 }}>{heroEl}</View>
      <View style={{ marginTop: phone ? 22 : 34 }}>{cycleEl}</View>
      <View style={{ marginTop: phone ? 12 : 16 }}>
        <DayPlan day={d} phone={phone} onOpenExercise={onOpenExercise} onEdit={openEdit} limit={phone ? 3 : undefined} onOpenDay={() => setDayOpen(true)} />
      </View>
      {phone ? (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <Tap onPress={() => start(freeDay)} style={[c.half, c.free]} accessibilityRole="button">
            <Text style={c.halfTitle}>+ {tr("Вільне тренування")}</Text>
            <Text style={c.halfSub}>{tr("Без плану, черга не зсувається")}</Text>
          </Tap>
          <Tap onPress={openCatalog} style={c.half} accessibilityRole="button">
            <Text style={c.halfTitle}>{tr("Готові програми")}</Text>
            <Text style={c.halfSub}>{tr("Готові або склади свою")}</Text>
          </Tap>
        </View>
      ) : null}
    </ScrollView>
  );
}

function Stat({ n, l, sub }: { n: string; l: string; sub?: { text: string; color: string } }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={c.statN} numberOfLines={1}>{n}</Text>
      <Text style={c.statL} numberOfLines={2}>{l}{sub ? <Text style={{ color: sub.color, fontWeight: '800' }}>{'  '}{sub.text}</Text> : null}</Text>
    </View>
  );
}

const c = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', height: 36, marginBottom: 10 },
  backText: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  h1: { color: colors.ink, fontSize: 38, lineHeight: 44, fontWeight: '800', letterSpacing: -1 },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  ghost: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.hair },
  ghostText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  menu: { marginTop: 10, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 52, paddingHorizontal: 16 },
  menuLine: { borderTopWidth: 1, borderTopColor: colors.hair },
  menuText: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: '700' },

  hero: { borderRadius: 28, paddingVertical: 36, paddingHorizontal: 40, overflow: 'hidden', backgroundColor: '#17130B', borderWidth: 1, borderColor: alpha(colors.accent, 0.45) },
  heroPhone: { borderRadius: 24, paddingVertical: 20, paddingHorizontal: 18 },
  water: { position: 'absolute', right: 26, top: -50, fontFamily: SERIF, fontSize: 340, lineHeight: 340, color: alpha(colors.accent, 0.07) },
  eyebrow: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' },
  heroName: { color: colors.ink, fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1, marginTop: 8 },
  heroMeta: { color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.hair },
  chipText: { color: colors.ink, fontSize: 12.5, fontWeight: '700' },
  stats: { flexDirection: 'row', gap: 14, marginTop: 24 },
  statN: { color: colors.ink, fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  statL: { color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  heroThumbs: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  thumb: { borderRadius: 12, overflow: 'hidden' },
  thumbS: { borderRadius: 10, overflow: 'hidden' },
  more: { color: colors.muted, fontSize: 13, fontWeight: '800', marginLeft: 2 },
  start: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, paddingHorizontal: 24, borderRadius: 24, overflow: 'hidden' },
  startBig: { height: 60, paddingHorizontal: 34, borderRadius: 30, shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  startText: { color: colors.onAccent, fontSize: 15, fontWeight: '800' },
  goalsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 12 },
  goalsTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  goalsSub: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '31.5%', flexGrow: 0, flexShrink: 1, minWidth: 170, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: 1, borderColor: colors.hair },
  tileName: { color: colors.ink, fontSize: 12.5, lineHeight: 16, fontWeight: '700' },
  tileGoal: { color: colors.accent, fontSize: 13, fontWeight: '800', marginTop: 3, fontVariant: ['tabular-nums'] },

  cycleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  h2: { color: colors.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  h2Roman: { color: colors.accent, fontFamily: SERIF, fontWeight: '400' },
  week: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weekText: { color: colors.muted, fontSize: 12.5, fontWeight: '600', marginRight: 6 },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.hair },
  dotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dotToday: { borderColor: colors.ink, borderWidth: 2 },
  dotText: { color: colors.faint, fontSize: 9.5, fontWeight: '800' },

  coin: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: alpha(colors.ink, 0.28), backgroundColor: 'rgba(0,0,0,0.25)' },
  coinDone: { borderColor: '#F1DDA0' },
  coinHot: { borderColor: colors.accent, borderWidth: 2, shadowColor: colors.accent, shadowOpacity: 0.55, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  coinNever: { borderStyle: 'dashed' },
  coinText: { color: colors.muted, fontFamily: SERIF },

  card: { padding: 22, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, gap: 10 },
  cardOn: { borderColor: alpha(colors.accent, 0.7), backgroundColor: alpha(colors.accent, 0.07) },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  status: { flex: 1, fontSize: 11, fontWeight: '800', letterSpacing: 1.3, textTransform: 'uppercase' },
  cardName: { color: colors.ink, fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.3, marginTop: 4 },
  cardMeta: { color: colors.muted, fontSize: 12.5, lineHeight: 17, fontWeight: '600' },
  cardThumbs: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.hair },
  cardCount: { flex: 1, color: colors.muted, fontSize: 12.5, fontWeight: '600' },
  pill: { height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.hair },
  pillGold: { backgroundColor: colors.accent, borderColor: colors.accent },
  pillText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  free: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  freePlus: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.hair, borderStyle: 'dashed' },

  mini: { alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 8, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  miniName: { color: colors.ink, fontSize: 12.5, lineHeight: 16, fontWeight: '800', textAlign: 'center' },
  miniStatus: { fontSize: 10, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' },

  panel: { marginTop: 16, padding: 28, borderRadius: 26, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  panelPhone: { marginTop: 12, padding: 16, borderRadius: 20 },
  half: { flex: 1, padding: 14, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair, gap: 4 },
  halfTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  halfSub: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dayName: { color: colors.ink, fontSize: 22, lineHeight: 27, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
});
