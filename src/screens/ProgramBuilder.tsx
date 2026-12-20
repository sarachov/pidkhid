import React, { useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ExerciseArt, ExerciseHowTo, ExerciseMuscles, ExerciseThumb } from '../components/ExerciseArt';
import { Equip, equipList, equipName, equipOf } from '../data/exerciseInfo';
import { targetText } from '../components/TargetEdit';
import { Icon } from '../components/Icon';
import { Tap } from '../components/ui';
import { BRAND, Grad } from '../components/Glow';
import { Exercise, presetExercises } from '../data/exercises';
import { DayTemplate, programColors, Target } from '../data/templates';
import { defaultTarget, starterBlocks } from '../data/programs';
import { alpha, colors, GroupId, groupById, groups } from '../theme';
import { tr } from '../i18n';
import { useFavs } from '../favorites';
import { countOf } from '../utils';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const SETS = [1, 2, 3, 4, 5, 6];
const REPS = ['3–5', '5–8', '6–10', '8–12', '10–15', '12–20'];
const days3 = (n: number) => countOf(n, 'день', 'дні', 'днів');

/** Ціль вправи: тиха кнопка, поки не задана; золота пігулка «Ціль: 3 × 8–12», коли задана */
function TargetRow({ value, onChange }: { value?: Target; onChange: (t: Target | null) => void }) {
  const [open, setOpen] = useState(false);
  const cur = value ?? { sets: 3, reps: '8–12' };
  if (!open) {
    return value ? (
      <Tap onPress={() => setOpen(true)} hitSlop={6} style={b.goal} accessibilityRole="button" accessibilityLabel={tr("Ціль: {0}. Змінити", targetText(value))}>
        <Text style={b.goalText} numberOfLines={1}>{tr("Ціль: {0}", targetText(value))}</Text>
      </Tap>
    ) : (
      <Tap onPress={() => { onChange(cur); setOpen(true); }} hitSlop={6} style={b.goalAsk} accessibilityRole="button">
        <Text style={b.goalAskText} numberOfLines={1}>{tr("Скільки підходів і повторів (не обов’язково)")}</Text>
      </Tap>
    );
  }
  const chip = (label: string, on: boolean, press: () => void) => (
    <Tap key={label} onPress={press} style={[b.goalChip, on && { backgroundColor: colors.accent, borderColor: colors.accent }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[b.goalChipText, on && { color: colors.onAccent }]}>{label}</Text>
    </Tap>
  );
  return (
    <View style={b.goalBox}>
      <View style={{ gap: 6 }}>
        <Text style={b.cap}>{tr("Підходів")}</Text>
        <View style={b.filters}>{SETS.map((n) => chip(String(n), cur.sets === n, () => onChange({ ...cur, sets: n })))}</View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={b.cap}>{tr("Повторів")}</Text>
        <View style={b.filters}>{REPS.map((r) => chip(r, cur.reps === r, () => onChange({ ...cur, reps: r })))}</View>
      </View>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Tap onPress={() => setOpen(false)} hitSlop={6} accessibilityRole="button"><Text style={[b.goalLink, { color: colors.ink }]}>{tr("Готово")}</Text></Tap>
        <Tap onPress={() => { onChange(null); setOpen(false); }} hitSlop={6} accessibilityRole="button"><Text style={b.goalLink}>{tr("Без цілі")}</Text></Tap>
      </View>
    </View>
  );
}

/** Назви днів, які пропонуємо під кількість тренувань на тиждень */
const NAME_SETS: Record<number, string[]> = {
  1: [tr("Усе тіло")],
  2: [tr("Верх тіла"), tr("Низ тіла")],
  3: [tr("Груди + спина"), tr("Ноги"), tr("Плечі + руки")],
  4: [tr("Груди + трицепс"), tr("Спина + біцепс"), tr("Ноги"), tr("Плечі + руки")],
  5: [tr("Груди"), tr("Спина"), tr("Ноги"), tr("Плечі"), tr("Руки")],
  6: [tr("Груди"), tr("Спина"), tr("Ноги"), tr("Плечі"), tr("Руки"), tr("Прес + литки")],
  7: [tr("Груди"), tr("Спина"), tr("Ноги"), tr("Плечі"), tr("Біцепс"), tr("Трицепс"), tr("Прес + литки")],
};
const NAME_CHIPS = [tr("Груди + спина"), tr("Ноги"), tr("Плечі + руки"), tr("Груди + трицепс"), tr("Спина + біцепс"), tr("Груди"), tr("Спина"), tr("Плечі"), tr("Руки"), tr("Верх тіла"), tr("Низ тіла"), tr("Усе тіло")];
/** З назви дня вгадуємо, яку групу м'язів відкрити у виборі вправ першою */
const GROUP_WORDS: [RegExp, GroupId][] = [[/груд|chest/i, 'chest'], [/спин|back/i, 'back'], [/ног|низ|сідниц|leg|lower/i, 'legs'], [/плеч|дельт|shoulder/i, 'shoulders'], [/рук|біцепс|трицепс|arm/i, 'arms'], [/прес|abs|core/i, 'core']];
/** Усі групи з назви в тому порядку, як вони в ній стоять: «Груди + трицепс» → груди, руки */
const groupsFromName = (name: string): GroupId[] => {
  if (/верх/i.test(name)) return ['chest', 'back', 'shoulders', 'arms'];
  if (/жим|push/i.test(name)) return ['chest', 'shoulders', 'arms'];
  if (/тяг|pull/i.test(name)) return ['back', 'arms'];
  const hits: [number, GroupId][] = [];
  for (const [re, g] of GROUP_WORDS) { const i = name.search(re); if (i >= 0 && !hits.some((h) => h[1] === g)) hits.push([i, g]); }
  return hits.sort((a, b) => a[0] - b[0]).map((h) => h[1]);
};
const ALL_NAMES = new Set(Object.values(NAME_SETS).flat());

const clone = (d: DayTemplate[]): DayTemplate[] => JSON.parse(JSON.stringify(d));
const uid = () => 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
const emptyDay = (i: number): DayTemplate => ({ id: uid() + i, short: tr("День {0}", i + 1), name: '', color: programColors[i % programColors.length], blocks: [] });

/** Своя програма: крок 1 — назва й кількість днів, крок 2 — вправи по днях */
export function ProgramBuilder({
  start, startName, blank, customExercises, addExercise, onSave, onCancel, onReset, phone, startCount,
}: {
  /** скільки днів на тиждень людина вже назвала (у знайомстві) */
  startCount?: number;
  start: DayTemplate[];
  startName: string;
  blank: boolean;
  customExercises: Exercise[];
  addExercise: (name: string, group: GroupId) => Exercise;
  onSave: (days: DayTemplate[], name: string | null) => void;
  onCancel: () => void;
  onReset?: () => void;
  phone: boolean;
}) {
  const [step, setStep] = useState<'setup' | 'names' | 'days'>(blank ? 'setup' : 'days');
  const [name, setName] = useState(blank ? '' : startName);
  const [count, setCount] = useState(Math.min(7, Math.max(1, startCount ?? 3)));
  const [days, setDays] = useState<DayTemplate[]>(() => (blank ? [] : clone(start)));
  const [openEx, setOpenEx] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [cur, setCur] = useState(0);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<GroupId[]>([]);
  // попередження перед збереженням: є дні без вправ
  const [warn, setWarn] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [eq, setEq] = useState<Equip | null>(null);
  const favs = useFavs();
  const [newGroup, setNewGroup] = useState<GroupId | null>(null);
  const [made, setMade] = useState<Exercise[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const strip = useRef<React.ElementRef<typeof ScrollView>>(null);

  const all = useMemo(() => [...presetExercises, ...customExercises, ...made], [customExercises, made]);
  const byId = (id: string) => all.find((e) => e.id === id);

  const edit = (f: (d: DayTemplate[]) => void) => {
    const next = clone(days);
    f(next);
    setDays(next);
    setErr(null);
    setWarn(false);
    setLeaving(false);
  };

  // ── Крок 1: скільки днів ──
  if (step === 'setup') {
    return (
      <View style={[b.wrap, phone && b.wrapPhone]}>
        <Text style={b.kicker}>{tr("Своя програма · крок 1 з 3")}</Text>
        <Text style={[b.h1, phone && b.h1Phone]}>{tr("Скільки днів буде у програмі?")}</Text>
        <View style={[b.counts, { marginTop: 18 }]}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => {
            const on = n === count;
            return (
              <Tap key={n} onPress={() => setCount(n)} style={b.count} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={String(n)}>
                {on ? <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} /> : null}
                <Text style={[b.countText, on && { color: '#000' }]}>{n}</Text>
              </Tap>
            );
          })}
        </View>
        <Text style={b.hint}>
          {tr("У програмі буде {0}. Дні йдуть по колу: після останнього знову перший. Наприклад: {1}. Кількість потім можна змінити.", days3(count), (NAME_SETS[count] ?? []).join(" · "))}
        </Text>

        <View style={[b.actions, { marginTop: 30 }]}>
          <Tap onPress={onCancel} style={b.ghost} accessibilityRole="button">
            <Text style={b.ghostText}>{tr("Скасувати")}</Text>
          </Tap>
          <Tap
            onPress={() => {
              const names = NAME_SETS[count] ?? [];
              // день, якого людина ще не чіпала (без вправ і з нашою назвою), перейменовуємо під нову кількість
              setDays((old) => Array.from({ length: count }, (_, i) => (old[i] && (old[i].blocks.length || !ALL_NAMES.has(old[i].name)) ? old[i] : { ...(old[i] ?? emptyDay(i)), name: names[i] ?? '' })));
              setStep('names');
            }}
            style={b.primary}
            accessibilityRole="button"
          >
            <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
            <Text style={b.primaryText}>{tr("Далі: назви днів")}</Text>
            <Icon name="right" size={16} color="#fff" />
          </Tap>
        </View>
      </View>
    );
  }

  // ── Крок 2: назви днів ──
  if (step === 'names') {
    return (
      <View style={[b.wrap, phone && b.wrapPhone]}>
        <Text style={b.kicker}>{tr("Своя програма · крок 2 з 3")}</Text>
        <Text style={[b.h1, phone && b.h1Phone]}>{tr("Назви свої дні")}</Text>
        <Text style={[b.hint, { marginTop: 6 }]}>{tr("Назви так, як сам кажеш у залі. Ця назва буде в календарі й на головній. Можна лишити наші або вписати свої.")}</Text>
        <View style={{ gap: 18, marginTop: 20 }}>
          {days.map((d, i) => (
            <View key={d.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={[b.coin, { borderColor: alpha(d.color, 0.9) }]}><Text style={[b.coinText, { color: d.color }]}>{ROMAN[i] ?? i + 1}</Text></View>
                <TextInput
                  value={d.name}
                  onChangeText={(x) => edit((ds) => { ds[i].name = x; })}
                  placeholder={tr("Назва дня, напр. Груди + спина")}
                  placeholderTextColor={colors.faint}
                  maxLength={40}
                  style={[b.dayInput, { flex: 1 }]}
                  accessibilityLabel={tr("Назва дня {0}", i + 1)}
                />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingLeft: 42 }}>
                {NAME_CHIPS.filter((x) => !days.some((o) => o.name === x)).map((x) => (
                  <Tap key={x} onPress={() => edit((ds) => { ds[i].name = x; })} style={b.filter} accessibilityRole="button" accessibilityLabel={tr("Назвати день {0}: {1}", i + 1, x)}>
                    <Text style={b.filterText}>{x}</Text>
                  </Tap>
                ))}
              </ScrollView>
            </View>
          ))}
        </View>

        {err ? <Text style={[b.err, { marginTop: 14 }]}>{err}</Text> : null}
        <View style={[b.actions, { marginTop: err ? 10 : 30 }]}>
          <Tap onPress={() => setStep('setup')} style={b.ghost} accessibilityRole="button">
            <Text style={b.ghostText}>{tr("Назад")}</Text>
          </Tap>
          <Tap
            onPress={() => {
              const noName = days.findIndex((d) => !d.name.trim());
              if (noName >= 0) { setErr(tr("Назви кожен день: порожня назва в рядку {0}.", noName + 1)); return; }
              setCur(0);
              setFilter(groupsFromName(days[0]?.name ?? ''));
              setPicking(true);
              setStep('days');
            }}
            style={b.primary}
            accessibilityRole="button"
          >
            <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
            <Text style={b.primaryText}>{tr("Далі: вправи")}</Text>
            <Icon name="right" size={16} color="#fff" />
          </Tap>
        </View>
      </View>
    );
  }

  // ── Крок 3: вправи по днях ──
  const day = days[Math.min(cur, days.length - 1)];
  const di = days.indexOf(day);
  const pad = phone ? 14 : 28;
  /** вправа → основна вправа її блоку (для основної це вона сама) */
  const mainOf = new Map<string, string>();
  day.blocks.forEach((bl) => bl.ids.forEach((id) => mainOf.set(id, bl.ids[0])));
  const query = q.trim().toLowerCase();
  const passEq = (e: Exercise) => !eq || equipOf(e.id) === eq;
  const results0 = query.length >= 2
    ? all.filter((e) => query.split(/\s+/).every((w) => e.name.toLowerCase().includes(w)) && (!filter.length || filter.includes(e.group)) && passEq(e)).slice(0, 40)
    : filter.length || eq ? all.filter((e) => (!filter.length || filter.includes(e.group)) && passEq(e)) : [];
  // улюблені першими, далі групи в тому порядку, як вони стоять у назві дня
  const results = [...results0].sort((a, b) => Number(favs.includes(b.id)) - Number(favs.includes(a.id)) || filter.indexOf(a.group) - filter.indexOf(b.group));
  const exact = all.some((e) => e.name.toLowerCase() === query);

  const toggle = (id: string) =>
    edit((x) => {
      const d = x[di];
      // спершу блок, де ця вправа основна; інакше той, де вона заміна
      const main = d.blocks.findIndex((bl) => bl.ids[0] === id);
      const at = main >= 0 ? main : d.blocks.findIndex((bl) => bl.ids.includes(id));
      if (at < 0) {
        const ex = byId(id);
        d.blocks.push({ title: ex ? groupById(ex.group).name : tr("Вправи"), ids: [id] });
        // одразу ставимо звичну ціль, щоб у тренуванні було видно, скільки робити
        d.targets = { ...(d.targets ?? {}), [id]: d.targets?.[id] ?? defaultTarget(id) };
      } else if (d.blocks[at].ids[0] === id) d.blocks.splice(at, 1);
      // заміна з блоку: стає основною вправою, колишня основна лишається заміною
      else d.blocks[at].ids = [id, ...d.blocks[at].ids.filter((y) => y !== id)];
    });

  const create = () => {
    const g = newGroup ?? filter[0];
    if (!g || query.length < 2) return;
    const ex = addExercise(q.trim(), g);
    setMade((m) => [...m, ex]);
    edit((x) => { x[di].blocks.push({ title: groupById(g).name, ids: [ex.id] }); });
    setQ('');
    setNewGroup(null);
    setMaking(false);
  };

  const save = () => {
    const clean = days
      .map((d) => ({ ...d, blocks: d.blocks.filter((bl) => bl.ids.length) }))
      .filter((d) => d.blocks.length)
      .map((d, i) => ({ ...d, name: d.name.trim() || tr("Тренування {0}", i + 1) }));
    if (!clean.length) {
      setErr(tr("Додай хоча б одну вправу, щоб зберегти програму."));
      return;
    }
    if (days.some((d) => !d.blocks.length) && !warn) { setWarn(true); return; }
    onSave(clean.map((d, i) => ({ ...d, short: tr("День {0}", i + 1) })), name.trim() || null);
  };

  const lastDay = di >= days.length - 1;
  const goDay = (i: number) => { setCur(i); setQ(''); setFilter(groupsFromName(days[i].name)); setPicking(true); setWarn(false); };
  const emptyDays = days.filter((d) => !d.blocks.length);
  const starter = starterBlocks(day.name);
  const nameField = (
      <TextInput
        value={name}
        onChangeText={(t) => { setName(t); setErr(null); }}
        placeholder={blank ? tr("Назва програми (не обов’язково)") : tr("Назва програми, напр. Моя програма")}
        placeholderTextColor={colors.faint}
        maxLength={40}
        style={[b.titleInput, phone && { fontSize: 26 }, !name && { fontSize: phone ? 17 : 22, letterSpacing: -0.2 }]}
        accessibilityLabel={tr("Назва програми")}
      />
  );

  return (
    <View style={[b.wrap, phone && b.wrapPhone]}>
      {blank ? <Text style={b.kicker}>{tr("Своя програма · крок 3 з 3 · додай вправи в кожен день")}</Text> : <Text style={b.kicker}>{tr("Редагування програми")}</Text>}
      {blank ? null : nameField}

      {/* Дні: стрічка, що гортається вбік */}
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={[b.strip, { marginHorizontal: -pad }]}
        contentContainerStyle={[b.tabs, { paddingHorizontal: pad }]}
      >
        {days.map((d, i) => {
          const on = i === di;
          return (
            <Tap key={d.id} onPress={() => { setCur(i); setQ(''); setFilter(picking ? groupsFromName(d.name) : []); setWarn(false); }} style={[b.tab, on && b.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <View style={[b.coin, { borderColor: alpha(d.color, on ? 0.9 : 0.5) }]}>
                <Text style={[b.coinText, { color: d.color }]}>{ROMAN[i] ?? i + 1}</Text>
              </View>
              <Text style={[b.tabName, !on && { color: colors.muted }]} numberOfLines={1}>{d.name.trim() || tr("День {0}", i + 1)}</Text>
            </Tap>
          );
        })}
        {days.length < 7 ? (
          <Tap
            onPress={() => {
              edit((x) => { x.push(emptyDay(x.length)); });
              setCur(days.length);
              setPicking(true);
              setTimeout(() => strip.current?.scrollToEnd({ animated: true }), 60);
            }}
            style={b.tabAdd}
            accessibilityRole="button"
            accessibilityLabel={tr("Додати день")}
          >
            <Icon name="plus" size={15} color={colors.muted} />
            <Text style={b.tabAddText}>{tr("день")}</Text>
          </Tap>
        ) : null}
      </ScrollView>

      {/* Вибраний день */}
      <View style={[b.panel, phone && b.panelPhone]}>
        <View style={b.dayHead}>
          <TextInput
            value={day.name}
            onChangeText={(t) => edit((x) => { x[di].name = t; })}
            placeholder={tr("Назва дня, напр. Груди + спина")}
            placeholderTextColor={colors.faint}
            maxLength={40}
            style={b.dayInput}
            accessibilityLabel={tr("Назва дня")}
          />
          {blank ? null : <View style={b.swatches}>
            <Text style={b.cap}>{tr("Колір дня")}</Text>
            {programColors.map((c) => (
              <Tap key={c} onPress={() => edit((x) => { x[di].color = c; })} style={[b.swatch, { backgroundColor: c }, day.color === c && b.swatchOn]} accessibilityLabel={tr("Колір дня")} accessibilityState={{ selected: day.color === c }} />
            ))}
          </View>}
        </View>

        {day.blocks.length && picking ? (
          <Tap onPress={() => { setPicking(false); setQ(''); }} style={b.addedLine} accessibilityRole="button">
            <Text style={b.addedText} numberOfLines={2}><Text style={{ color: colors.accent, fontWeight: '800' }}>{tr("Додано {0}", day.blocks.length)}</Text>{': '}{day.blocks.map((bl) => byId(bl.ids[0])?.name ?? '').join(', ')}</Text>
            <Text style={b.goalLink}>{tr("Показати")}</Text>
          </Tap>
        ) : day.blocks.length ? (
          <View style={b.list}>
            {day.blocks.map((bl, i) => {
              const ex = byId(bl.ids[0]);
              const more = bl.ids.length - 1;
              const last = i === day.blocks.length - 1;
              return (
                <View key={bl.ids[0] + i} style={[i > 0 && b.rowLine]}>
                <View style={[b.row, phone && b.rowPhone]}>
                  <Text style={[b.rowNum, phone && { width: 16 }, { color: day.color }]}>{i + 1}</Text>
                  <Tap onPress={() => ex && setOpenEx(openEx === bl.ids[0] ? null : bl.ids[0])} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="button" accessibilityLabel={tr("Як виконувати: {0}", ex?.name ?? bl.ids[0])}>
                  {ex ? <ExerciseThumb ex={ex} width={phone ? 42 : 52} /> : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={b.rowName} numberOfLines={2}>{ex?.name ?? bl.ids[0]}</Text>
                    <Text style={b.rowMeta} numberOfLines={1}>
                      {ex ? groupById(ex.group).name : bl.title}
                      {more > 0 ? ' · ' + countOf(more, 'заміна', 'заміни', 'замін') : ''}
                      {ex?.custom ? tr(" · своя") : ''}
                    </Text>
                  </View>
                  </Tap>
                  <View style={phone ? b.moveCol : b.moveRow}>
                    <Tap disabled={i === 0} onPress={() => edit((x) => { const arr = x[di].blocks; [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; })} hitSlop={phone ? 3 : 6} style={[phone ? b.moveBtn : b.rowBtn, i === 0 && b.off]} accessibilityRole="button" accessibilityLabel={tr("Вище")} accessibilityState={{ disabled: i === 0 }}>
                      <Text style={b.arrow}>↑</Text>
                    </Tap>
                    <Tap disabled={last} onPress={() => edit((x) => { const arr = x[di].blocks; [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; })} hitSlop={phone ? 3 : 6} style={[phone ? b.moveBtn : b.rowBtn, last && b.off]} accessibilityRole="button" accessibilityLabel={tr("Нижче")} accessibilityState={{ disabled: last }}>
                      <Text style={b.arrow}>↓</Text>
                    </Tap>
                  </View>
                  <Tap onPress={() => edit((x) => { x[di].blocks.splice(i, 1); })} hitSlop={8} style={b.rowBtn} accessibilityLabel={tr("Прибрати вправу")}>
                    <Icon name="x" size={16} color={colors.faint} />
                  </Tap>
                </View>
                {ex ? (
                  <View style={{ paddingLeft: phone ? 28 : 40, paddingBottom: 12 }}>
                    <TargetRow
                      value={day.targets?.[ex.id]}
                      onChange={(t) => edit((x) => { const tg = { ...(x[di].targets ?? {}) }; if (t) tg[ex.id] = t; else delete tg[ex.id]; x[di].targets = tg; })}
                    />
                  </View>
                ) : null}
                {ex && openEx === bl.ids[0] ? (
                  <View style={{ gap: 10, paddingBottom: 12, paddingHorizontal: 4 }}>
                    <ExerciseArt ex={ex} radius={16} />
                    <ExerciseHowTo ex={ex} />
                    <ExerciseMuscles ex={ex} />
                  </View>
                ) : null}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={b.empty}>{tr("Додай 4–6 вправ на цей день. Натисни на вправу, щоб побачити, як її робити, «+» — щоб додати.")}</Text>
            {starter.blocks.length ? (
              <View style={{ gap: 6 }}>
                <Tap onPress={() => { edit((x) => { x[di].blocks = starter.blocks; x[di].targets = { ...(x[di].targets ?? {}), ...starter.targets }; }); setPicking(false); }} style={b.fill} accessibilityRole="button">
                  <Icon name="zap" size={16} color={colors.accent} />
                  <Text style={b.fillText}>{tr("Заповнити типовими вправами")}</Text>
                </Tap>
                <Text style={b.rowMeta}>{tr("Підставимо вправи з наших готових програм. Кожну можна замінити або прибрати.")}</Text>
              </View>
            ) : null}
          </View>
        )}

        {picking ? (
          <View style={b.picker}>
            <View style={b.search}>
              <TextInput
                value={q}
                onChangeText={(t) => { setQ(t); setNewGroup(null); setMaking(false); }}
                placeholder={tr("Пошук вправи")}
                placeholderTextColor={colors.faint}
                autoFocus={!phone}
                style={b.searchInput}
                accessibilityLabel={tr("Пошук вправи")}
              />
              <Tap onPress={() => { setPicking(false); setQ(''); setFilter([]); }} style={b.done} accessibilityRole="button">
                <Text style={b.doneText}>{tr("Згорнути")}</Text>
              </Tap>
            </View>
            <View style={b.filters}>
              {groups.map((g) => {
                const on = filter.includes(g.id);
                return (
                  <Tap key={g.id} onPress={() => setFilter(on ? filter.filter((x) => x !== g.id) : [...filter, g.id])} style={[b.filter, on && { backgroundColor: alpha(g.color, 0.18), borderColor: alpha(g.color, 0.6) }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <Text style={[b.filterText, on && { color: colors.ink }]}>{g.name}</Text>
                  </Tap>
                );
              })}
            </View>
            <View style={b.filters}>
              {equipList.map((q2) => {
                const on = eq === q2.id;
                return (
                  <Tap key={q2.id} onPress={() => setEq(on ? null : q2.id)} style={[b.filter, on && { backgroundColor: colors.surfaceHi, borderColor: colors.ink }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <Text style={[b.filterText, on && { color: colors.ink }]}>{equipName(q2.id)}</Text>
                  </Tap>
                );
              })}
            </View>

            {results.length ? (
              <View style={b.results}>
                {results.map((e) => {
                  const main = mainOf.get(e.id);
                  const has = main === e.id;
                  const alt = main !== undefined && !has ? byId(main) : undefined;
                  const isAlt = main !== undefined && !has;
                  return (
                    <View key={e.id}>
                    <View style={b.result}>
                      {/* натиснув на вправу — бачиш, як її робити; «+» — додає в день */}
                      <Tap onPress={() => setPeek(peek === e.id ? null : e.id)} style={b.resultMain} accessibilityRole="button" accessibilityLabel={tr("Як виконувати: {0}", e.name)}>
                        <ExerciseThumb ex={e} width={48} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[b.resultText, (has || isAlt) && { color: colors.muted }]} numberOfLines={2}>{e.name}</Text>
                          {isAlt ? <Text style={b.rowMeta} numberOfLines={1}>{tr("Заміна для: {0}", alt?.name ?? main ?? '')}</Text> : null}
                        </View>
                      </Tap>
                      {/* галочка — основна вправа дня (натиск прибирає); стрілки — заміна в блоці (натиск робить її основною) */}
                      <Tap onPress={() => toggle(e.id)} hitSlop={6} style={[b.addBtn, has && b.addBtnOn]} accessibilityRole="button" accessibilityLabel={has ? tr("Прибрати вправу") : isAlt ? tr("Зробити основною в блоці") : tr("Додати вправу")} accessibilityState={{ selected: has }}>
                        {has ? <Icon name="check" size={18} color={colors.up} /> : isAlt ? <Icon name="repeat" size={17} color={colors.muted} /> : <Icon name="plus" size={18} color={colors.ink} />}
                      </Tap>
                    </View>
                    {peek === e.id ? (
                      <View style={b.peek}>
                        <ExerciseArt ex={e} radius={16} />
                        <ExerciseHowTo ex={e} />
                        <ExerciseMuscles ex={e} />
                      </View>
                    ) : null}
                    </View>
                  );
                })}
              </View>
            ) : query.length < 2 ? (
              <Text style={b.hint}>{tr("Почни писати назву або обери групу м’язів.")}</Text>
            ) : null}

            {query.length >= 2 && !exact && results.length && !making ? (
              <Tap onPress={() => setMaking(true)} style={{ alignSelf: 'flex-start' }} hitSlop={8} accessibilityRole="button">
                <Text style={b.remove}>{tr("Нема потрібної? Створи свою «{0}»", q.trim())}</Text>
              </Tap>
            ) : query.length >= 2 && !exact ? (
              <View style={b.create}>
                <Text style={b.createTitle}>{results.length ? tr("Нова вправа «{0}»", q.trim()) : tr("Такої вправи ще нема. Створи «{0}»", q.trim())}</Text>
                <Text style={b.hint}>{tr("Яка група м’язів?")}</Text>
                <View style={b.filters}>
                  {groups.map((g) => {
                    const on = (newGroup ?? filter[0]) === g.id;
                    return (
                      <Tap key={g.id} onPress={() => setNewGroup(g.id)} style={[b.filter, on && { backgroundColor: alpha(g.color, 0.18), borderColor: alpha(g.color, 0.6) }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                        <Text style={[b.filterText, on && { color: colors.ink }]}>{g.name}</Text>
                      </Tap>
                    );
                  })}
                </View>
                <Tap onPress={create} disabled={!(newGroup ?? filter[0])} style={[b.createBtn, !(newGroup ?? filter[0]) && { opacity: 0.4 }]} accessibilityRole="button">
                  <Icon name="plus" size={16} color={colors.ink} />
                  <Text style={b.createBtnText}>{tr("Створити й додати")}</Text>
                </Tap>
              </View>
            ) : null}
          </View>
        ) : (
          <Tap onPress={() => { setFilter(groupsFromName(day.name)); setPicking(true); }} style={b.addEx} accessibilityRole="button">
            <Icon name="plus" size={17} color={colors.ink} />
            <Text style={b.addExText}>{tr("Додати вправу")}</Text>
          </Tap>
        )}

        {days.length > 1 ? (
          <Tap onPress={() => { edit((x) => { x.splice(di, 1); }); setCur(Math.max(0, di - 1)); }} style={{ alignSelf: 'flex-start' }} hitSlop={8} accessibilityRole="button">
            <Text style={b.remove}>{tr("Прибрати цей день")}</Text>
          </Tap>
        ) : null}
      </View>

      {/* У вебі панель дій липне до низу вікна: прокручує батьківський ScrollView, між ним і панеллю немає overflow */}
      {blank && lastDay ? <View style={{ gap: 6 }}><Text style={b.cap}>{tr("Назва програми")}</Text>{nameField}</View> : null}
      <View style={[b.bar, { marginHorizontal: -pad, paddingHorizontal: pad }, Platform.OS === 'web' && STICKY]}>
        {err ? <Text style={b.err}>{err}</Text> : null}
        {leaving ? <Text style={b.err}>{blank ? tr("Програму не збережено. Натисни «Скасувати» ще раз, щоб вийти без неї.") : tr("Зміни не збережено. Натисни «Скасувати» ще раз, щоб вийти без них.")}</Text> : null}
        {warn ? (
          <View style={{ gap: 8 }}>
            <Text style={b.err}>{tr("Без вправ: {0}. Такі дні не збережуться.", emptyDays.map((d) => d.name.trim() || '—').join(', '))}</Text>
            <View style={b.barRow}>
              <Tap onPress={() => goDay(days.indexOf(emptyDays[0]))} style={[b.ghost, b.barBtn, b.outline]} accessibilityRole="button">
                <Text style={[b.ghostText, { color: colors.ink }]} numberOfLines={1}>{tr("Додати вправи")}</Text>
              </Tap>
              <Tap onPress={save} style={[b.ghost, b.barBtn]} accessibilityRole="button">
                <Text style={b.ghostText} numberOfLines={1}>{tr("Зберегти без них")}</Text>
              </Tap>
            </View>
          </View>
        ) : (
        <>
        {blank && phone ? <Text style={[b.barCap, { flex: 0, textAlign: 'center' }]} numberOfLines={1}>{tr("{0} з {1} · {2}", di + 1, days.length, countOf(day.blocks.length, 'вправа', 'вправи', 'вправ'))}</Text> : null}
        <View style={b.barRow}>
          {blank && !phone ? <Text style={b.barCap} numberOfLines={1}>{tr("{0} з {1} · {2}", di + 1, days.length, countOf(day.blocks.length, 'вправа', 'вправи', 'вправ'))}</Text> : null}
          <Tap onPress={() => { if (!leaving && (blank ? days.some((d) => d.blocks.length) : JSON.stringify(days) !== JSON.stringify(start))) { setLeaving(true); return; } onCancel(); }} style={[b.ghost, b.barBtn, phone && { paddingHorizontal: 10 }]} accessibilityRole="button">
            <Text style={b.ghostText} numberOfLines={1}>{tr("Скасувати")}</Text>
          </Tap>
          {blank && !lastDay ? (
            <Tap onPress={() => goDay(di + 1)} style={[b.primary, b.barBtn, b.barSave]} accessibilityRole="button">
              <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
              <Text style={b.primaryText} numberOfLines={1}>{tr("Далі: {0}", days[di + 1].name.trim())}</Text>
              <Icon name="right" size={16} color={colors.onAccent} />
            </Tap>
          ) : (
            <Tap onPress={save} style={[b.primary, b.barBtn, b.barSave]} accessibilityRole="button">
              <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
              <Icon name="check" size={16} color={colors.onAccent} />
              <Text style={b.primaryText} numberOfLines={1}>{tr("Зберегти програму")}</Text>
            </Tap>
          )}
        </View>
        </>
        )}
      </View>
      {onReset ? (
        <Tap onPress={onReset} style={{ alignSelf: 'center', marginTop: 4 }} hitSlop={8} accessibilityRole="button">
          <Text style={b.remove}>{tr("Повернути стандартну програму")}</Text>
        </Tap>
      ) : null}
    </View>
  );
}

const STICKY = { position: 'sticky', bottom: 0, zIndex: 5 } as any;

const b = StyleSheet.create({
  wrap: { flex: 1, minWidth: 0, gap: 14, padding: 28, borderRadius: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  wrapPhone: { padding: 14, borderRadius: 22, flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  kicker: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  h1: { color: colors.ink, fontWeight: '800', fontSize: 34, letterSpacing: -0.5, marginTop: -4 },
  h1Phone: { fontSize: 27 },
  bigInput: {
    height: 64, borderRadius: 18, backgroundColor: colors.surfaceHi, color: colors.ink, paddingHorizontal: 18,
    fontWeight: '800', fontSize: 22, flexGrow: 0, flexShrink: 0, flexBasis: 'auto',
  },
  label: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  counts: { flexDirection: 'row', gap: 8 },
  count: { flex: 1, height: 58, maxWidth: 72, borderRadius: 16, backgroundColor: colors.surfaceHi, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: 'transparent' },
  countText: { color: colors.ink, fontWeight: '800', fontSize: 22, letterSpacing: -0.3 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, paddingHorizontal: 22, borderRadius: 25, overflow: 'hidden', flexGrow: 1, maxWidth: 320 },
  primaryText: { color: '#000', fontSize: 15, fontWeight: '800' },
  ghost: { height: 50, paddingHorizontal: 18, justifyContent: 'center' },
  ghostText: { color: colors.muted, fontSize: 15, fontWeight: '700' },
  titleInput: {
    color: colors.ink, fontWeight: '800', fontSize: 32, letterSpacing: -0.6, height: 50, paddingHorizontal: 0,
    borderBottomWidth: 1, borderBottomColor: colors.line, flexGrow: 0, flexShrink: 0, flexBasis: 'auto',
  },
  strip: { flexGrow: 0, flexShrink: 0, marginTop: 4 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingLeft: 8, paddingRight: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line },
  tabOn: { borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.14) },
  coin: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' },
  coinText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.2 },
  tabName: { color: colors.ink, fontSize: 14, fontWeight: '700', maxWidth: 150 },
  tabAdd: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.hair, borderStyle: 'dashed' },
  tabAddText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
  cap: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  goal: { alignSelf: 'flex-start', height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.08), justifyContent: 'center', maxWidth: '100%' },
  goalText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  goalAsk: { alignSelf: 'flex-start', height: 30, justifyContent: 'center', maxWidth: '100%' },
  goalAskText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  goalBox: { gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surfaceHi },
  goalChip: { minWidth: 40, height: 34, paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  goalChipText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  goalLink: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  moveRow: { flexDirection: 'row', gap: 4 },
  moveCol: { flexDirection: 'column' },
  moveBtn: { width: 30, height: 24, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.25 },
  bar: { gap: 8, paddingVertical: 10, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.line },
  barRow: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end', alignItems: 'center' },
  barBtn: { height: 46 },
  barSave: { flexShrink: 1, minWidth: 0, paddingHorizontal: 18 },
  panelPhone: { padding: 8, borderRadius: 16 },
  panel: { gap: 14, padding: 18, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.22)', borderWidth: 1, borderColor: colors.line },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  dayInput: {
    flexGrow: 1, flexShrink: 1, flexBasis: 220, height: 48, borderRadius: 14, backgroundColor: colors.surfaceHi, color: colors.ink,
    paddingHorizontal: 14, fontWeight: '800', fontSize: 17,
  },
  swatches: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  swatch: { width: 22, height: 22, borderRadius: 11 },
  swatchOn: { borderWidth: 3, borderColor: colors.ink },
  list: { borderRadius: 16, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 12 },
  rowPhone: { gap: 8, paddingHorizontal: 8 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowNum: { width: 22, fontWeight: '800', fontSize: 16, textAlign: 'center' },
  rowName: { color: colors.ink, fontSize: 15, fontWeight: '700', lineHeight: 19 },
  rowMeta: { color: colors.muted, fontSize: 13, marginTop: 2 },
  rowBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  arrow: { color: colors.faint, fontSize: 17, fontWeight: '700' },
  addedLine: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface },
  addedText: { flex: 1, color: colors.muted, fontSize: 13.5, lineHeight: 18 },
  fill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 16, borderWidth: 1, borderColor: alpha(colors.accent, 0.6), backgroundColor: alpha(colors.accent, 0.08) },
  fillText: { color: colors.accent, fontSize: 15, fontWeight: '800' },
  outline: { borderWidth: 1, borderColor: colors.line, borderRadius: 23 },
  barCap: { flex: 1, minWidth: 0, color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  empty: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingVertical: 6 },
  nextDay: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 16, borderWidth: 1, borderColor: alpha(colors.accent, 0.6) },
  nextDayText: { color: colors.accent, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  addEx: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 16, backgroundColor: colors.surfaceHi },
  addExText: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  picker: { gap: 12 },
  search: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchInput: { flex: 1, minWidth: 0, height: 48, borderRadius: 14, backgroundColor: colors.surfaceHi, color: colors.ink, paddingHorizontal: 14, fontSize: 15 },
  done: { height: 48, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 14, backgroundColor: colors.surfaceHi },
  doneText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { height: 34, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  filterText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  results: { borderRadius: 16, backgroundColor: colors.surface, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  resultText: { color: colors.ink, fontSize: 15 },
  resultMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  addBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.hair },
  addBtnOn: { borderColor: alpha(colors.up, 0.5) },
  peek: { gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  create: { gap: 10, padding: 14, borderRadius: 16, backgroundColor: colors.surface },
  createTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  createBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 14, backgroundColor: colors.surfaceHi },
  createBtnText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  remove: { color: colors.muted, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  err: { color: colors.down, fontSize: 14, lineHeight: 20 },
});
