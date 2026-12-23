// Картинка підсумку тренування для сторіс на телефоні: малюємо звичайним екраном поза видимістю
// і знімаємо його в PNG 1080×1920. У браузері ту саму картку малює monthCard.ts.
import React, { forwardRef } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { fmtW, num, pluralTr, toT, tr, tUnit, wUnit } from '../i18n';
import { monthName, type MonthStats, type RankCardData, type WorkoutCardData } from '../monthCard';
import { RankDots, RankPortrait } from './Legion';
import { fonts } from '../theme';

const W = 360;
const H = 640;
const GOLD = '#D8B25A';
const INK = '#F5F0E4';
const MUTED = '#A79E8C';

export type CardRef = React.ComponentRef<typeof View>;

export const WorkoutShareCard = forwardRef<CardRef, { d: WorkoutCardData; who?: string }>(({ d, who }, ref) => {
  const col = d.color.startsWith('#') ? d.color : GOLD;
  const tons = num(Math.round(toT(d.kg / 1000) * 10) / 10);
  const stats: [string, string, string][] = [
    ...(d.duration ? [[d.duration, tr("тривалість"), INK] as [string, string, string]] : []),
    [String(d.sets), pluralTr(d.sets, 'підхід', 'підходи', 'підходів'), INK],
    [String(d.records), pluralTr(d.records, 'рекорд', 'рекорди', 'рекордів'), GOLD],
  ];
  const shown = d.items.slice(0, 5);
  return (
    <View ref={ref} collapsable={false} style={s.card}>
      <View style={[s.bar, { backgroundColor: col }]} />
      <View style={s.top}>
        <Image source={require('../../assets/wordmark.png')} style={s.wordmark} resizeMode="contain" />
        <Text style={s.who} numberOfLines={1}>{who || d.date}</Text>
      </View>
      <Text style={[s.kicker, { color: col }]} numberOfLines={1}>{d.kicker}</Text>
      <Text style={s.title} numberOfLines={2}>{d.title}</Text>
      {who ? <Text style={s.date}>{d.date}</Text> : null}
      <View style={s.tonsRow}>
        <Text style={s.tons} numberOfLines={1}>{tons}</Text>
        <Text style={s.tonsUnit}>{tUnit()}</Text>
      </View>
      <Text style={s.tonsNote} numberOfLines={2}>{d.like ? `${tr("піднято за тренування")} · ${d.like}` : tr("піднято за тренування")}</Text>
      <View style={s.stats}>
        {stats.map(([n, l, c]) => (
          <View key={l} style={{ marginRight: 26, flexShrink: 0 }}>
            <Text style={[s.statN, { color: c }]} numberOfLines={1}>{n}</Text>
            <Text style={s.statL} numberOfLines={1}>{l}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 5, marginTop: 14 }}>
        {shown.map((it, i) => (
          <View key={i} style={s.item}>
            <Text style={s.itemName} numberOfLines={1}>{it.pr ? '★ ' : ''}{it.name}</Text>
            <Text style={[s.itemSets, it.pr && { color: GOLD }]} numberOfLines={1}>{it.sets}</Text>
          </View>
        ))}
        {d.items.length > shown.length ? <Text style={s.more}>{tr("і ще {0}", d.items.length - shown.length)}</Text> : null}
      </View>
    </View>
  );
});

/** Картка нового рангу для сторіс */
export const RankShareCard = forwardRef<CardRef, { d: RankCardData; k: number; who?: string }>(({ d, k, who }, ref) => (
  <View ref={ref} collapsable={false} style={[s.card, { alignItems: 'center' }]}>
    <View style={[s.bar, { backgroundColor: GOLD }]} />
    <View style={[s.top, { alignSelf: 'stretch' }]}>
      <Image source={require('../../assets/wordmark.png')} style={s.wordmark} resizeMode="contain" />
      {who ? <Text style={s.who} numberOfLines={1}>{who}</Text> : null}
    </View>
    <Text style={s.rankKicker}>{d.kicker}</Text>
    <View style={{ marginTop: 14 }}><RankPortrait k={k} size={210} /></View>
    <Text style={s.rankName} numberOfLines={1}>{d.name}</Text>
    <Text style={s.rankLatin}>{d.latin}</Text>
    <Text style={s.rankDesc} numberOfLines={3}>{d.desc}</Text>
    <View style={{ marginTop: 18 }}><RankDots k={k} size={10} /></View>
    <Text style={s.rankRoad} numberOfLines={1}>{d.road}</Text>
  </View>
));

/** Картка підсумку місяця для сторіс */
export const MonthShareCard = forwardRef<CardRef, { st: MonthStats; who?: string; honor?: string }>(({ st, who, honor }, ref) => {
  const stats: [string, string][] = [
    [String(st.workouts), pluralTr(st.workouts, 'тренування', 'тренування', 'тренувань')],
    [String(st.sets), pluralTr(st.sets, 'підхід', 'підходи', 'підходів')],
    [String(st.prCount), pluralTr(st.prCount, 'рекорд', 'рекорди', 'рекордів')],
  ];
  const first = new Date(st.year, st.month, 1);
  const lead = (first.getDay() + 6) % 7;
  const total = new Date(st.year, st.month + 1, 0).getDate();
  const byDay = new Map(st.days.map((x) => [Number(x.date.slice(8, 10)), x.color]));
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  return (
    <View ref={ref} collapsable={false} style={s.card}>
      <View style={[s.bar, { backgroundColor: GOLD }]} />
      <View style={s.top}>
        <Image source={require('../../assets/wordmark.png')} style={s.wordmark} resizeMode="contain" />
        {who ? <Text style={s.who} numberOfLines={1}>{who}</Text> : null}
      </View>
      <Text style={[s.kicker, { color: GOLD, marginTop: 34 }]}>{honor ? `${st.year} · ${honor}` : String(st.year)}</Text>
      <Text style={[s.title, { textTransform: 'uppercase' }]} numberOfLines={1}>{monthName(st.year, st.month)}</Text>
      <View style={[s.tonsRow, { marginTop: 22 }]}>
        <Text style={s.tons} numberOfLines={1}>{num(Math.round(toT(st.tons) * 10) / 10)}</Text>
        <Text style={s.tonsUnit}>{tUnit()}</Text>
      </View>
      <Text style={s.tonsNote} numberOfLines={1}>{tr("піднято за місяць")}</Text>
      <View style={[s.stats, { marginTop: 20 }]}>
        {stats.map(([n, l]) => (
          <View key={l} style={{ marginRight: 24, flexShrink: 0 }}>
            <Text style={[s.statN, { color: INK }]} numberOfLines={1}>{n}</Text>
            <Text style={s.statL} numberOfLines={1}>{l}</Text>
          </View>
        ))}
      </View>
      <View style={s.cal}>
        {cells.map((dn, i) => (
          <View key={i} style={s.calCell}>
            {dn ? <View style={[s.calDot, byDay.has(dn) ? { backgroundColor: byDay.get(dn)!.startsWith('#') ? byDay.get(dn) : GOLD } : null]}><Text style={[s.calN, byDay.has(dn) && { color: '#0C0A07', fontWeight: '800' }]}>{dn}</Text></View> : null}
          </View>
        ))}
      </View>
      {st.records.slice(0, 3).map((r) => (
        <View key={r.name} style={[s.item, { marginTop: 5, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
          <Text style={[s.itemName, { flex: 1 }]} numberOfLines={1}>★ {r.name}</Text>
          <Text style={[s.itemName, { color: GOLD, marginLeft: 8 }]}>{fmtW(r.value)} {wUnit()}</Text>
        </View>
      ))}
    </View>
  );
});

/** Знімає картку в PNG і відкриває системне «Поділитися» */
export async function shareCardNative(ref: React.RefObject<CardRef | null>, name: string): Promise<'shared' | 'failed'> {
  try {
    const V: typeof import('react-native-view-shot') = require('react-native-view-shot');
    const S: typeof import('expo-sharing') = require('expo-sharing');
    const uri = await V.captureRef(ref as any, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1920, fileName: name.replace(/\.png$/, '') });
    if (!(await S.isAvailableAsync())) return 'failed';
    await S.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    return 'shared';
  } catch {
    return 'failed';
  }
}

export const shareCardSize = { width: W, height: H };

const s = StyleSheet.create({
  card: { width: W, height: H, backgroundColor: '#0C0A07', paddingHorizontal: 30, paddingTop: 26, overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, width: W, height: 4 },
  top: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { width: 92, height: 18 },
  who: { color: MUTED, fontSize: 11, fontWeight: '700', maxWidth: 160 },
  kicker: { flexShrink: 0, fontSize: 13, fontWeight: '800', marginTop: 44 },
  title: { flexShrink: 0, color: INK, fontFamily: fonts.display, fontSize: 31, lineHeight: 34, marginTop: 4 },
  date: { flexShrink: 0, color: MUTED, fontSize: 11.5, fontWeight: '700', marginTop: 6 },
  tonsRow: { flexShrink: 0, flexDirection: 'row', alignItems: 'flex-end', marginTop: 34, gap: 6 },
  tons: { color: GOLD, fontFamily: fonts.display, fontSize: 72, lineHeight: 76 },
  tonsUnit: { color: INK, fontFamily: fonts.display, fontSize: 22, marginBottom: 12 },
  tonsNote: { flexShrink: 0, color: MUTED, fontSize: 12, fontWeight: '700', marginTop: 2 },
  stats: { flexShrink: 0, flexDirection: 'row', marginTop: 28 },
  statN: { fontFamily: fonts.display, fontSize: 23 },
  statL: { color: MUTED, fontSize: 10.5, fontWeight: '700', marginTop: 1 },
  item: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 6 },
  itemName: { color: INK, fontSize: 11.5, fontWeight: '700' },
  itemSets: { color: MUTED, fontSize: 9.5, fontWeight: '500', marginTop: 1 },
  rankKicker: { flexShrink: 0, color: GOLD, fontSize: 11, fontWeight: '800', letterSpacing: 2.2, textTransform: 'uppercase', marginTop: 40 },
  rankName: { flexShrink: 0, color: INK, fontFamily: fonts.display, fontSize: 40, lineHeight: 44, textTransform: 'uppercase', marginTop: 16 },
  rankLatin: { flexShrink: 0, color: GOLD, fontSize: 13, fontWeight: '700', fontStyle: 'italic', marginTop: 2 },
  rankDesc: { flexShrink: 0, color: MUTED, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 10 },
  rankRoad: { flexShrink: 0, color: MUTED, fontSize: 11, fontWeight: '700', marginTop: 10 },
  cal: { flexShrink: 0, flexDirection: 'row', flexWrap: 'wrap', marginTop: 20, marginBottom: 8 },
  calCell: { width: 300 / 7, height: 27, alignItems: 'center', justifyContent: 'center' },
  calDot: { width: 23, height: 23, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  calN: { color: MUTED, fontSize: 9.5, fontWeight: '600' },
  more: { color: MUTED, fontSize: 10.5, fontWeight: '700', marginTop: 4 },
});
