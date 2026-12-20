// Бібліотека програм: готові програми картками, фільтр за кількістю днів на тиждень,
// деталі розкриваються на місці, заміна програми — лише після підтвердження.
import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { ExerciseThumb } from '../../components/ExerciseArt';
import { BRAND, Grad } from '../../components/Glow';
import { Icon } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { Program, programs } from '../../data/programs';
import { DayTemplate, focusOf } from '../../data/templates';
import { tr } from '../../i18n';
import { Exercise } from '../../data/exercises';
import { useStore } from '../../store';
import { alpha, colors } from '../../theme';
import { countOf } from '../../utils';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (n: number) => ROMAN[n] ?? String(n + 1);
const SERIF = Platform.select({ web: 'Georgia', default: undefined });
const ON_GOLD = '#1A1408';
const THUMBS = 6;

function Coin({ n }: { n: number }) {
  return (
    <View style={s.coin}>
      <Text style={s.coinText}>{roman(n)}</Text>
    </View>
  );
}

function GoldButton({ label, onPress, style }: { label: string; onPress: () => void; style?: object }) {
  return (
    <Tap onPress={onPress} style={[s.btn, style]} accessibilityRole="button">
      <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
      <Text style={s.btnText} numberOfLines={1}>{label}</Text>
    </Tap>
  );
}

function DayRow({ day, n, exerciseById }: { day: DayTemplate; n: number; exerciseById: (id: string) => Exercise | undefined }) {
  const all = day.blocks
    .map((b) => b.ids[0])
    .filter((id, i, a) => !!id && a.indexOf(id) === i)
    .map((id) => exerciseById(id))
    .filter((e): e is Exercise => !!e);
  const shown = all.slice(0, THUMBS);
  return (
    <View style={s.dayRow}>
      <Coin n={n} />
      <View style={s.dayBody}>
        <Text style={s.dayName}>{day.name}</Text>
        {shown.length ? (
          <View style={s.thumbs}>
            {shown.map((ex) => <ExerciseThumb key={ex.id} ex={ex} width={40} />)}
            {all.length > shown.length ? <Text style={s.more}>+{all.length - shown.length}</Text> : null}
          </View>
        ) : null}
        <Text style={s.focus}>{focusOf(day)}</Text>
      </View>
    </View>
  );
}

export function ProgramCatalog({
  phone, currentId, currentName, hasOwn, recommendDays, onPick, onCreate,
}: {
  phone: boolean;
  currentId: string | null;
  currentName: string;
  hasOwn: boolean;
  recommendDays?: number;
  onPick: (programId: string) => void;
  onCreate: () => void;
}) {
  const { exerciseById } = useStore();
  const counts = useMemo(() => [...new Set(programs.map((p) => p.days.length))].sort((a, b) => a - b), []);
  // без попереднього фільтра: інакше програма на 2–3 рази ховалась під «3»
  const [filter, setFilter] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const list = filter == null ? programs : programs.filter((p) => p.days.length === filter);
  const pickFilter = (n: number | null) => { setFilter(n); setOpenId(null); setConfirmId(null); };
  const toggle = (id: string) => { setOpenId(openId === id ? null : id); setConfirmId(null); };

  const chip = (key: string, label: string, n: number | null) => {
    const on = filter === n;
    return (
      <Tap key={key} onPress={() => pickFilter(n)} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
        <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
      </Tap>
    );
  };

  const card = (pr: Program) => {
    const cur = currentId === pr.id;
    const open = openId === pr.id;
    const asking = confirmId === pr.id;
    return (
      <View key={pr.id} style={[s.card, phone ? s.cardPhone : s.cardDesk, cur && s.cardCur, open && s.cardOpen]}>
        <Tap onPress={() => toggle(pr.id)} style={s.cardHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <View style={s.nameRow}>
            <Text style={s.name}>{pr.name}</Text>
            {cur ? (
              <View style={s.badge}><Text style={s.badgeText}>{tr("Твоя зараз")}</Text></View>
            ) : null}
            <View style={s.chev}><Icon name={open ? 'up' : 'down'} size={16} color={colors.muted} /></View>
          </View>
          <Text style={s.perWeek}>{pr.level === 'new' ? tr("для початку") : tr("з досвідом")}{' · '}{pr.kit}</Text>
          <Text style={s.about}>{pr.tagline}</Text>
          {open ? null : (
            <View style={s.coins}>
              {pr.days.map((d, n) => <Coin key={d.id} n={n} />)}
            </View>
          )}
          <Text style={s.about} numberOfLines={open ? undefined : 3}>{pr.about}</Text>
        </Tap>
        {open ? (
          <View style={s.detail}>
            <View style={s.days}>
              {pr.days.map((d, n) => <DayRow key={d.id} day={d} n={n} exerciseById={exerciseById} />)}
            </View>
            {cur ? (
              <View style={s.curNote}>
                <Icon name="check" size={16} color={colors.accent} />
                <Text style={s.curNoteText}>{tr("Це твоя програма зараз")}</Text>
              </View>
            ) : asking ? (
              <View style={s.confirm} accessibilityRole="alert">
                <Text style={s.confirmTitle}>{tr("Замінити програму?")}</Text>
                <Text style={s.confirmText}>
                  {tr("«{0}» стане замість «{1}». Історія тренувань і ваги залишаться.", pr.name, currentName)}
                  {hasOwn ? ' ' + tr("Свою програму можна буде скласти знову.") : ''}
                </Text>
                <View style={s.confirmBtns}>
                  <GoldButton label={tr("Замінити")} onPress={() => { setConfirmId(null); onPick(pr.id); }} style={s.confirmBtn} />
                  <Tap onPress={() => setConfirmId(null)} style={[s.btn, s.ghost, s.confirmBtn]} accessibilityRole="button">
                    <Text style={s.ghostText} numberOfLines={1}>{tr("Залишити як є")}</Text>
                  </Tap>
                </View>
              </View>
            ) : (
              <GoldButton label={tr("Обрати цю програму")} onPress={() => setConfirmId(pr.id)} />
            )}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={s.root}>
      <View style={s.head}>
        <Text style={[s.title, phone && s.titlePhone]} accessibilityRole="header">{tr("Готові програми")}</Text>
        <Text style={s.sub}>{tr("Обери під те, скільки разів на тиждень ходиш у зал. Історія тренувань і ваги залишаться.")}</Text>
      </View>

      <View style={s.chips}>
        {chip('all', tr("Усі"), null)}
        {counts.map((n) => chip(String(n), countOf(n, 'день', 'дні', 'днів'), n))}
      </View>

      <View style={[s.grid, phone && s.gridPhone, !phone && openId != null && s.gridOpen]}>
        <Tap onPress={onCreate} style={[s.card, phone ? s.cardPhone : s.cardDesk, s.own]} accessibilityRole="button">
          <View style={s.ownTop}>
            <View style={s.ownPlus}><Icon name="plus" size={22} color="#1A1408" /></View>
            <View style={s.ownTag}><Text style={s.ownTagText}>{tr("Своя програма")}</Text></View>
          </View>
          <Text style={s.name}>{tr("Скласти свою програму")}</Text>
          <Text style={s.about}>{tr("Вже знаєш, що робиш у залі? Збери свої дні й вправи за пару хвилин.")}</Text>
          <View style={s.ownBtn}><Text style={s.ownBtnText}>{tr("Створити")}</Text></View>
        </Tap>
        {list.map(card)}
      </View>
    </View>
  );
}

const SURFACE = '#14130F';
const SURFACE_HI = '#24211B';

const s = StyleSheet.create({
  root: { gap: 18, minWidth: 0 },
  head: { gap: 6 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  titlePhone: { fontSize: 22 },
  sub: { fontSize: 14, lineHeight: 20, color: colors.muted },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 36, paddingHorizontal: 16, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: alpha(BRAND[1], 0.07), borderWidth: 1, borderColor: colors.hair,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  chipTextOn: { color: ON_GOLD, fontWeight: '800' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'stretch' },
  gridOpen: { alignItems: 'flex-start' },
  gridPhone: { flexDirection: 'column', flexWrap: 'nowrap', gap: 12 },

  card: {
    backgroundColor: SURFACE, borderRadius: 22, borderWidth: 1, borderColor: colors.hair,
    padding: 20, minWidth: 0, overflow: 'hidden',
  },
  cardDesk: { flexBasis: '31%', flexGrow: 1, flexShrink: 1, minWidth: 300, maxWidth: 380 },
  cardPhone: { alignSelf: 'stretch', padding: 16 },
  cardCur: { borderColor: alpha(colors.accent, 0.45) },
  cardOpen: { borderColor: alpha(colors.accent, 0.6) },
  cardHead: { gap: 10 },

  own: { borderWidth: 1.5, borderColor: alpha(BRAND[1], 0.75), backgroundColor: alpha(BRAND[1], 0.1), gap: 10 },
  ownTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ownPlus: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: BRAND[1],
  },
  ownTag: { height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: 'center', backgroundColor: alpha(BRAND[1], 0.18) },
  ownTagText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase', color: BRAND[1] },
  ownBtn: { marginTop: 6, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND[1] },
  ownBtnText: { fontSize: 15, fontWeight: '800', color: '#1A1408' },

  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flexShrink: 1, fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  badge: {
    height: 22, paddingHorizontal: 9, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: alpha(colors.accent, 0.6),
  },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3, color: colors.accent },
  chev: { marginLeft: 'auto' },
  perWeek: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.accent },

  coins: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  coin: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: alpha(colors.accent, 0.5), backgroundColor: '#17140D',
  },
  coinText: { fontFamily: SERIF, fontSize: 13, letterSpacing: 0.4, color: BRAND[1] },
  about: { fontSize: 13.5, lineHeight: 19, color: colors.muted },

  detail: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.hair, gap: 18 },
  days: { gap: 16 },
  dayRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dayBody: { flex: 1, minWidth: 0, gap: 8 },
  dayName: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 20, marginTop: 6 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  more: { fontSize: 12, fontWeight: '800', color: colors.muted, marginLeft: 2 },
  focus: { fontSize: 12, lineHeight: 17, color: colors.muted },

  btn: {
    height: 48, borderRadius: 24, paddingHorizontal: 22, overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
  },
  btnText: { fontSize: 15, fontWeight: '800', color: ON_GOLD },
  ghost: { backgroundColor: SURFACE_HI, borderWidth: 1, borderColor: colors.hair },
  ghostText: { fontSize: 15, fontWeight: '700', color: colors.ink },

  curNote: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  curNoteText: { fontSize: 14, fontWeight: '700', color: colors.ink },

  confirm: {
    gap: 8, padding: 16, borderRadius: 18,
    backgroundColor: alpha(colors.accent, 0.08), borderWidth: 1, borderColor: alpha(colors.accent, 0.35),
  },
  confirmTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3, color: colors.ink },
  confirmText: { fontSize: 13.5, lineHeight: 19, color: colors.muted },
  confirmBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  confirmBtn: { flexGrow: 1, flexBasis: 130 },
});
