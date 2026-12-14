import React, { useMemo, useRef, useState } from 'react';
import { FlatList, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { caesarThumb, caesarTone, musclesOf } from '../components/ExerciseArt';
import { bestSide, MuscleMap } from '../components/MuscleMap';
import { Header, Tap } from '../components/ui';
import { CAESAR, CAESAR_RATIO } from '../data/exerciseCaesar';
import type { Exercise } from '../data/exercises';
import { Equip, equipList, equipName, equipOf } from '../data/exerciseInfo';
import { packOf } from '../data/exerciseMedia';
import { useFavs } from '../favorites';
import { tr } from '../i18n';
import { useStore } from '../store';
import { colors, GroupId, groupById, groups } from '../theme';

type Mine = 'all' | 'fav' | 'done';
// фільтри й місце в списку лишаються, коли повертаєшся з картки вправи
const saved = { query: '', group: null as GroupId | null, equip: null as Equip | null, mine: 'all' as Mine, offset: 0 };

export function CatalogScreen({ onBack, onOpen }: { onBack?: () => void; onOpen: (exerciseId: string) => void }) {
  const { exercises, sessions } = useStore();
  const insets = useSafeAreaInsets();
  const favs = useFavs();
  const [f, setF] = useState({ query: saved.query, group: saved.group, equip: saved.equip, mine: saved.mine });
  const [width, setWidth] = useState(0);
  const list = useRef<FlatList<Exercise>>(null);
  const restored = useRef(false);

  const change = (p: Partial<typeof f>) => {
    Object.assign(saved, p, { offset: 0 });
    setF((cur) => ({ ...cur, ...p }));
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const done = useMemo(() => new Set(sessions.map((s) => s.exerciseId)), [sessions]);
  const words = f.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // кожен фільтр рахує свої числа з урахуванням решти, щоб не було порожніх тупиків
  const pass = (e: Exercise, skip?: 'group' | 'equip') =>
    words.every((w) => e.name.toLowerCase().includes(w)) &&
    (f.mine === 'all' || (f.mine === 'fav' ? favs.includes(e.id) : done.has(e.id))) &&
    (skip === 'group' || !f.group || e.group === f.group) &&
    (skip === 'equip' || !f.equip || equipOf(e.id) === f.equip);

  const shown = exercises.filter((e) => pass(e)).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  const byGroup = exercises.filter((e) => pass(e, 'group'));
  const byEquip = exercises.filter((e) => pass(e, 'equip'));
  const cols = Math.max(2, Math.floor(width / 180));
  const cardW = width ? Math.floor((width - 32 - (cols - 1) * 10) / cols) : 0;
  const filtered = !!(f.query || f.group || f.equip || f.mine !== 'all');

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={tr("Каталог вправ")} />
      <View style={st.page} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={st.searchWrap}>
          <TextInput value={f.query} onChangeText={(query) => change({ query })} placeholder={tr("Пошук за назвою")} placeholderTextColor={colors.faint} style={st.search} autoCorrect={false} accessibilityLabel={tr("Пошук вправи")} />
        </View>
        <Chips wrap={width >= 700}>
          <Chip label={tr("Усі м’язи")} on={!f.group} onPress={() => change({ group: null })} />
          {groups.map((g) => {
            const n = byGroup.filter((e) => e.group === g.id).length;
            return n || f.group === g.id ? <Chip key={g.id} label={g.name} n={n} on={f.group === g.id} onPress={() => change({ group: f.group === g.id ? null : g.id })} /> : null;
          })}
        </Chips>
        <Chips wrap={width >= 700}>
          <Chip label={tr("Будь-який снаряд")} on={!f.equip} onPress={() => change({ equip: null })} />
          {equipList.map((x) => {
            const n = byEquip.filter((e) => equipOf(e.id) === x.id).length;
            return n || f.equip === x.id ? <Chip key={x.id} label={equipName(x.id)} n={n} on={f.equip === x.id} onPress={() => change({ equip: f.equip === x.id ? null : x.id })} /> : null;
          })}
        </Chips>
        <View style={st.bar}>
          {([['all', tr("Усі")], ['fav', tr("Улюблені")], ['done', tr("Вже робив")]] as [Mine, string][]).map(([id, label]) => (
            <Tap key={id} onPress={() => change({ mine: id })} style={[st.seg, f.mine === id && st.segOn]} accessibilityRole="button" accessibilityState={{ selected: f.mine === id }}>
              <Text style={[st.segText, f.mine === id && { color: colors.ink }]}>{label}</Text>
            </Tap>
          ))}
          <Text style={st.count}>{tr("Знайдено: {0}", shown.length)}</Text>
        </View>

        {width ? (
          <FlatList
            ref={list}
            key={cols}
            data={shown}
            numColumns={cols}
            keyExtractor={(e) => e.id}
            columnWrapperStyle={{ gap: 10, paddingHorizontal: 16 }}
            contentContainerStyle={{ gap: 10, paddingTop: 4, paddingBottom: insets.bottom + 120 }}
            initialNumToRender={cols * 5}
            windowSize={7}
            keyboardShouldPersistTaps="handled"
            onScroll={(e) => { saved.offset = e.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={100}
            onContentSizeChange={() => {
              if (restored.current) return;
              restored.current = true;
              if (saved.offset) list.current?.scrollToOffset({ offset: saved.offset, animated: false });
            }}
            renderItem={({ item }) => <ExerciseTile ex={item} width={cardW} onPress={() => onOpen(item.id)} />}
            ListEmptyComponent={
              <View style={st.empty}>
                <Text style={st.emptyText}>{tr("Нічого не знайшлось.")}</Text>
                {filtered ? <Tap onPress={() => change({ query: '', group: null, equip: null, mine: 'all' })}><Text style={st.reset}>{tr("Скинути фільтри")}</Text></Tap> : null}
              </View>
            }
          />
        ) : null}
      </View>
    </View>
  );
}

function ExerciseTile({ ex, width, onPress }: { ex: Exercise; width: number; onPress: () => void }) {
  const g = groupById(ex.group);
  const caesar = CAESAR[ex.id];
  const pic = caesar ? caesarThumb(ex.id) : packOf(ex.id);
  const e = equipOf(ex.id);
  const mu = musclesOf(ex);
  return (
    <Tap onPress={onPress} style={[st.tile, { width }]} accessibilityRole="button" accessibilityLabel={ex.name}>
      <View style={[st.pic, { height: width - 2 }, !!caesar && { backgroundColor: caesarTone(ex.id) }]}>
        {pic ? <Image source={pic} style={{ width: '100%', height: '100%' }} resizeMode={caesar && (CAESAR_RATIO[ex.id] ?? 1) > 1.15 ? 'cover' : 'contain'} />
          : <MuscleMap primary={mu.p} secondary={mu.s} color={g.color} height={width - 24} side={bestSide(mu.p)} legend={false} light />}
      </View>
      <View style={st.info}>
        <Text style={st.name} numberOfLines={2}>{ex.name}</Text>
        <Text style={[st.meta, { color: g.color }]} numberOfLines={1}>{g.name}<Text style={{ color: colors.muted }}>{e ? ` · ${equipName(e)}` : ''}</Text></Text>
      </View>
    </Tap>
  );
}

// на широкому вікні всі фільтри видно одразу, на телефоні — рядок, який гортається
const Chips = ({ wrap, children }: { wrap: boolean; children: React.ReactNode }) => wrap ? (
  <View style={[st.chips, { flexDirection: 'row', flexWrap: 'wrap' }]}>{children}</View>
) : (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={st.chips} keyboardShouldPersistTaps="handled">{children}</ScrollView>
);

function Chip({ label, n, on, onPress }: { label: string; n?: number; on: boolean; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={[st.chip, on && st.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[st.chipText, on && { color: colors.onAccent }]}>{label}</Text>
      {n !== undefined ? <Text style={[st.chipN, on && { color: colors.onAccent }]}>{n}</Text> : null}
    </Tap>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  searchWrap: { paddingHorizontal: 16, paddingBottom: 4 },
  search: { height: 46, borderRadius: 14, backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: 16, fontSize: 16, borderWidth: 1, borderColor: colors.hair },
  chips: { gap: 8, paddingHorizontal: 16, paddingVertical: 5 },
  chip: { height: 34, borderRadius: 17, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  chipN: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 6 },
  seg: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  segOn: { backgroundColor: colors.surfaceHi },
  segText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  count: { flex: 1, textAlign: 'right', color: colors.faint, fontSize: 12 },
  tile: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  pic: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  info: { padding: 10, gap: 3, minHeight: 72 },
  name: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 12, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 10, paddingTop: 50 },
  emptyText: { color: colors.muted, fontSize: 15 },
  reset: { color: colors.accent, fontSize: 15, fontWeight: '700' },
});
