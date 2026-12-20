import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseRow, RowGroup } from '../components/ExerciseRow';
import { Button, Header, SectionTitle, Tap } from '../components/ui';
import { useStore } from '../store';
import { colors, fonts, GroupId, groupById, groups } from '../theme';
import { dayFull, dayMini, dayTag, templateById } from '../data/templates';
import { fmtSets, relativeDay } from '../utils';
import { tr, locale } from '../i18n';
import { similarTo } from '../components/ExerciseArt';
import { Equip, equipList, equipName, equipOf } from '../data/exerciseInfo';
import { useFavs } from '../favorites';
import { regionsOf, type Region } from '../data/muscleRegions';

let picked: string | null = null;
/** Вправа, яку щойно додали зі списку: тренування відкриє її й скаже, що вона в кінці */
export const markPicked = (id: string) => { picked = id; };
export const takePicked = () => { const x = picked; picked = null; return x; };

export function PickerScreen({ date, onBack, onOpen, swapFor, region }: { date: string; onBack: () => void; onOpen: (exerciseId: string) => void; swapFor?: string; region?: Region }) {
  const { exercises, sessions, addExercise, workoutOn, planFor, workouts } = useStore();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [eq, setEq] = useState<Equip | null>(null);
  const [grp, setGrp] = useState<GroupId | null>(() => (region ? (Object.keys(SUB) as GroupId[]).find((g) => SUB[g]!.includes(region)) ?? null : null));
  const [reg, setReg] = useState<Region | null>(region ?? null);
  const favs = useFavs();

  const lastSession = useMemo(() => {
    const m = new Map<string, (typeof sessions)[number]>();
    for (const x of sessions) {
      const cur = m.get(x.exerciseId);
      if (!cur || x.date > cur.date) m.set(x.exerciseId, x);
    }
    return m;
  }, [sessions]);
  const lastDone = useMemo(() => new Map([...lastSession].map(([k, v]) => [k, v.date])), [lastSession]);

  const q = query.trim().toLowerCase();
  // фільтр за м'язом: група, а всередині неї — частина (верх грудей, задня дельта…), лише як основний м'яз
  const passMuscle = (id: string) => {
    if (!grp) return true;
    const e = exercises.find((x) => x.id === id);
    if (!e) return false;
    const rg = regionsOf(e);
    if (reg) return (rg[reg] ?? 0) >= 1;
    return e.group === grp || (SUB[grp] ?? []).some((x) => (rg[x] ?? 0) >= 1);
  };
  const matches = (name: string) => !q || q.split(/\s+/).every((w) => name.toLowerCase().includes(w));
  const passEq = (id: string) => (!eq || equipOf(id) === eq) && passMuscle(id);
  const exactMatch = exercises.some((e) => e.name.toLowerCase() === q);

  // Один спільний список без розбиття за групами м'язів:
  // спершу те, що вже робив (найсвіжіше зверху), далі решта за абеткою.
  const recent = exercises
    .filter((e) => lastDone.has(e.id) && matches(e.name) && passEq(e.id))
    .sort((a, b) => (lastDone.get(b.id)! > lastDone.get(a.id)! ? 1 : -1));
  const rest = exercises
    .filter((e) => !lastDone.has(e.id) && matches(e.name) && passEq(e.id))
    .sort((a, b) => a.name.localeCompare(b.name, locale()));
  const nothing = recent.length === 0 && rest.length === 0;

  // вправи з блоків цього дня, яких ще нема в плані
  const inPlan = new Set(planFor(date));
  const tpl = templateById(workoutOn(date)?.typeId ?? 'free');
  const prevW = workouts.find((w) => w.typeId === tpl.id && w.date < date && sessions.some((x) => x.date === w.date));
  const lastIds = prevW ? sessions.filter((x) => x.date === prevW.date).map((x) => x.exerciseId).filter((id) => !inPlan.has(id)) : [];
  const lastTime = q ? [] : lastIds.map((id) => exercises.find((e) => e.id === id)).filter((e): e is (typeof exercises)[number] => !!e && passEq(e.id));
  const dayIds = [...new Set(tpl.blocks.flatMap((b) => b.ids))].filter((id) => !inPlan.has(id) && !lastIds.includes(id));
  const fromDay = q ? [] : exercises.filter((e) => dayIds.includes(e.id) && passEq(e.id)).sort((a, b) => dayIds.indexOf(a.id) - dayIds.indexOf(b.id));
  // заміна: спершу схожі вправи на ті самі м'язи (коли тренажер зайнятий)
  const swapEx = swapFor ? exercises.find((e) => e.id === swapFor) : undefined;
  const similar = swapEx && !q ? similarTo(swapEx, exercises.filter((e) => passEq(e.id) && !inPlan.has(e.id))) : [];
  const favList = favs
    .map((id) => exercises.find((e) => e.id === id))
    .filter((e): e is (typeof exercises)[number] => !!e && matches(e.name) && passEq(e.id) && !inPlan.has(e.id) && !similar.includes(e));
  const favIds = new Set(favList.map((e) => e.id));
  const shownRest = rest.filter((e) => !fromDay.includes(e) && !lastTime.includes(e) && !inPlan.has(e.id) && !similar.includes(e));
  const shownRecent = recent.filter((e) => !fromDay.includes(e) && !lastTime.includes(e) && !inPlan.has(e.id) && !similar.includes(e));

  const create = (gid: GroupId) => {
    const ex = addExercise(query, gid);
    setCreating(false);
    onOpen(ex.id);
  };

  const row = (e: (typeof exercises)[number], i: number, list: unknown[]) => {
    const d = lastDone.get(e.id);
    const ls = lastSession.get(e.id);
    const g = groupById(e.group);
    return (
      <ExerciseRow
        key={e.id}
        exercise={e}
        meta={d && ls ? `${relativeDay(d)}: ${fmtSets(ls.sets, e.timed)}` : tr("ще не робив")}
        onPress={() => onOpen(e.id)}
        last={i === list.length - 1}
      />
    );
  };

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={swapEx ? tr("Заміна вправи") : tr("Вибір вправи")} />

      <View style={st.searchWrap}>
        <TextInput
          value={query}
          onChangeText={(t) => { setQuery(t); setCreating(false); }}
          placeholder={tr("Пошук серед {0} вправ, наприклад «жим»", exercises.length)}
          placeholderTextColor={colors.faint}
          style={st.search}
          autoCorrect={false}
          autoFocus={Platform.OS === 'web'}
          returnKeyType="search"
          accessibilityLabel={tr("Пошук вправи")}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={st.chipScroll} contentContainerStyle={st.eqRow}>
        <Chip label={tr("Усі м’язи")} active={!grp} onPress={() => { setGrp(null); setReg(null); }} />
        {groups.map((g) => (
          <Chip key={g.id} label={g.name} active={grp === g.id} onPress={() => { setGrp(grp === g.id ? null : g.id); setReg(null); }} />
        ))}
      </ScrollView>
      {grp && (SUB[grp] ?? []).length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={st.chipScroll} contentContainerStyle={st.eqRow}>
          {(SUB[grp] ?? []).map((x) => (
            <Chip key={x} small label={SUB_NAME[x] ?? x} active={reg === x} onPress={() => setReg(reg === x ? null : x)} />
          ))}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={st.chipScroll} contentContainerStyle={st.eqRow}>
        {equipList.map((x) => (
          <Chip key={x.id} small label={equipName(x.id)} active={eq === x.id} onPress={() => setEq(eq === x.id ? null : x.id)} />
        ))}
      </ScrollView>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {similar.length > 0 && swapEx && (
          <>
            <SectionTitle hint={`${similar.length}`}>{tr("Схожі на «{0}»", swapEx.name)}</SectionTitle>
            <RowGroup>{similar.map(row)}</RowGroup>
          </>
        )}
        {favList.length > 0 && (
          <>
            <SectionTitle hint={`${favList.length}`}>{tr("Улюблені")}</SectionTitle>
            <RowGroup>{favList.map(row)}</RowGroup>
          </>
        )}
        {lastTime.length > 0 && prevW && (
          <>
            <SectionTitle hint={`${lastTime.length}`}>{tr("Було {0}, {1}", relativeDay(prevW.date), dayTag(tpl))}</SectionTitle>
            <RowGroup>{lastTime.map(row)}</RowGroup>
          </>
        )}
        {fromDay.length > 0 && (
          <>
            <SectionTitle hint={`${fromDay.length}`}>{tpl.id === 'free' ? tr("З плану") : tr("З цього дня: {0}", dayTag(tpl))}</SectionTitle>
            <RowGroup>{fromDay.map(row)}</RowGroup>
          </>
        )}
        {shownRecent.length > 0 && (
          <>
            <SectionTitle hint={`${shownRecent.length}`}>{tr("Ти вже робив")}</SectionTitle>
            <RowGroup>{shownRecent.map(row)}</RowGroup>
          </>
        )}
        {shownRest.length > 0 && (
          <>
            <SectionTitle hint={`${shownRest.length}`}>{shownRecent.length > 0 || fromDay.length > 0 ? tr("Інші вправи") : tr("Усі вправи")}</SectionTitle>
            <RowGroup>{shownRest.map(row)}</RowGroup>
          </>
        )}

        {q.length > 1 && !exactMatch && (
          <View style={st.createBox}>
            {nothing && <Text style={st.notFound}>{tr("Такої вправи немає у списку. Можна додати свою.")}</Text>}
            {!creating ? (
              <Button kind="ghost" label={tr("Додати «{0}»", query.trim())} onPress={() => setCreating(true)} />
            ) : (
              <>
                <Text style={st.createLabel}>{tr("Яка група м'язів?")}</Text>
                <Text style={st.createHint}>{tr("Від неї залежить лише колір смужки біля назви.")}</Text>
                <View style={st.createGroups}>
                  {groups.map((g) => (
                    <Chip key={g.id} label={g.name} color={g.color} onPress={() => create(g.id)} />
                  ))}
                </View>
              </>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** Частини групи для другого рядка фільтра */
const SUB: Partial<Record<GroupId, Region[]>> = {
  chest: ['chestUpper', 'chestMid', 'chestLower'],
  back: ['lats', 'midBack', 'traps', 'lowerBack'],
  shoulders: ['deltFront', 'deltSide', 'deltRear'],
  arms: ['biceps', 'triceps', 'forearms'],
  legs: ['quads', 'hamstrings', 'glutes', 'hips', 'calves'],
  core: ['abs', 'obliques'],
};
const SUB_NAME: Partial<Record<Region, string>> = {
  chestUpper: tr("Верх грудей"), chestMid: tr("Середина грудей"), chestLower: tr("Низ грудей"),
  lats: tr("Широчайші"), midBack: tr("Середина спини"), traps: tr("Трапеції"), lowerBack: tr("Поперек"),
  deltFront: tr("Передня дельта"), deltSide: tr("Середня дельта"), deltRear: tr("Задня дельта"),
  biceps: tr("Біцепс"), triceps: tr("Трицепс"), forearms: tr("Передпліччя"),
  quads: tr("Квадрицепс"), hamstrings: tr("Біцепс стегна"), glutes: tr("Сідниці"), hips: tr("Привідні й відвідні"), calves: tr("Литки"),
  abs: tr("Прес"), obliques: tr("Косі м’язи"),
};

function Chip({ label, color, active, small, onPress }: { label: string; color?: string; active?: boolean; small?: boolean; onPress: () => void }) {
  void color;
  return (
    <Tap
      onPress={onPress}
      style={[st.chip, small && st.chipSmall, active && st.chipActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
    >
      <Text style={[st.chipText, small && st.chipTextSmall, active && { color: colors.onAccent }]}>{label}</Text>
    </Tap>
  );
}

const st = StyleSheet.create({
  chipScroll: { flexGrow: 0, flexShrink: 0 },
  eqRow: { gap: 8, paddingHorizontal: 16, paddingVertical: 5, alignItems: 'center' },
  searchWrap: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  search: {
    height: 48, borderRadius: 12, backgroundColor: colors.surface, color: colors.ink,
    paddingHorizontal: 16, fontSize: 16,
  },
  chip: {
    height: 36, borderRadius: 18, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipSmall: { height: 30, borderRadius: 15, paddingHorizontal: 12 },
  chipTextSmall: { fontSize: 13, color: colors.muted },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  createBox: { marginHorizontal: 16, marginTop: 24 },
  notFound: { color: colors.muted, fontSize: 15, marginBottom: 12 },
  createLabel: { color: colors.ink, fontFamily: fonts.displaySemi, fontSize: 14 },
  createHint: { color: colors.muted, fontSize: 14, marginTop: 4, marginBottom: 12 },
  createGroups: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
