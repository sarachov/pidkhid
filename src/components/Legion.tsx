// Шлях до Цезаря: портрет з рамкою, що росте з рангом, і драбина з десяти рангів
import React, { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, Line, RadialGradient, Stop } from 'react-native-svg';
import { Icon } from './Icon';
import { Tap } from './ui';
import { RANKS, UNLOCKS, rankOf } from './Mascot';
import { alpha, colors, fonts } from '../theme';
import { tr } from '../i18n';

const BRONZE = '#B9824A';
const SILVER = '#C9CED8';
const GOLD = '#D8B25A';
const PURPLE = '#8A3A78';
const IVORY = '#EFE4CC';
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** Що кожен ранг означав у легіоні і що він відкриває в застосунку */
export const RANK_INFO: { latin: string; desc: string; perk: string }[] = [
  { latin: 'Probatus', desc: 'Новобранець: ще без бою, але вже в таборі.', perk: 'Бронзова рамка' },
  { latin: 'Miles', desc: 'Рядовий легіону. Тебе вже бачать у строю.', perk: 'Римська цифра рангу' },
  { latin: 'Decanus', desc: 'Командир десятка: відповідає за свій намет.', perk: 'Лаврова гілка' },
  { latin: 'Optio', desc: 'Заступник центуріона: тримає стрій позаду.', perk: 'Срібна рамка' },
  { latin: 'Centurio', desc: 'Командир сотні. Його слухають без другого слова.', perk: 'Лаврові гілки з обох боків' },
  { latin: 'Primus pilus', desc: 'Старший центуріон легіону. Найвище, чого міг досягти простий воїн.', perk: 'Повний лавровий вінок' },
  { latin: 'Tribunus', desc: 'Старший офіцер легіону. Уже не просто воїн.', perk: 'Золота рамка' },
  { latin: 'Legatus', desc: 'Командир цілого легіону.', perk: 'Золотий лавр' },
  { latin: 'Consul', desc: 'Найвища посада республіки. Двоє на рік, і ти один із них.', perk: 'Пурпурна кайма' },
  { latin: 'Caesar', desc: 'Імператор. Вище нікого нема.', perk: 'Сяйво й промені' },
];

export const rankN = (k: number) => UNLOCKS.filter((u) => k >= u.at).length;
const ringOf = (n: number) => (n >= 7 ? GOLD : n >= 4 ? SILVER : n >= 1 ? BRONZE : null);
const CW = 84;
const pts = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? tr("тиждень служби") : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? tr("тижні служби") : tr("тижнів служби"));

/** Портрет Цезаря в рамці, яка міняється з рангом: бронза → срібло → золото → пурпур → сяйво */
export function RankPortrait({ k, size = 160, numeral = true }: { k: number; size?: number; numeral?: boolean }) {
  const n = rankN(k);
  const ring = ringOf(n);
  const m = n >= 6 ? 7 : n >= 5 ? 5 : n >= 3 ? 3 : 0;
  const leafFill = n >= 8 ? GOLD : IVORY;
  const d = size * 0.64;
  const leaves: React.ReactNode[] = [];
  for (let i = 0; i < m; i++) {
    const th = (30 + ((i * 115) / (m - 1))) * (Math.PI / 180);
    for (const s of [1, -1] as const) {
      const x = 100 + s * 84 * Math.sin(th);
      const y = 100 + 84 * Math.cos(th);
      const rot = s * (90 - (th * 180) / Math.PI + 20);
      leaves.push(<Ellipse key={`${i}${s}`} cx={x} cy={y} rx="5.2" ry="12" fill={leafFill} opacity={0.96} transform={`rotate(${rot} ${x} ${y})`} />);
    }
  }
  const rays: React.ReactNode[] = [];
  if (n >= 10) {
    for (let i = 0; i < 24; i++) {
      const a = (i * 15 * Math.PI) / 180;
      rays.push(<Line key={i} x1={100 + 92 * Math.sin(a)} y1={100 - 92 * Math.cos(a)} x2={100 + 99 * Math.sin(a)} y2={100 - 99 * Math.cos(a)} stroke={GOLD} strokeWidth={i % 2 ? 1.6 : 2.6} strokeLinecap="round" opacity={0.9} />);
    }
  }
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={n ? rankOf(n) : tr("Новобранець")}>
      {n >= 10 ? (
        <Svg width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0.55" stopColor={GOLD} stopOpacity="0.45" />
              <Stop offset="1" stopColor={GOLD} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="100" cy="100" r="100" fill="url(#halo)" />
          {rays}
        </Svg>
      ) : null}
      <View style={{ position: 'absolute', left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, borderRadius: d / 2, overflow: 'hidden', backgroundColor: '#E2C58C' }}>
        <Image source={require('../../assets/caesar.jpg')} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      </View>
      <Svg width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill} pointerEvents="none">
        {n >= 9 ? <Circle cx="100" cy="100" r="76" fill="none" stroke={PURPLE} strokeWidth="4" /> : null}
        {ring ? <Circle cx="100" cy="100" r="67" fill="none" stroke={ring} strokeWidth="6" /> : <Circle cx="100" cy="100" r="67" fill="none" stroke={alpha(colors.ink, 0.25)} strokeWidth="3" strokeDasharray="4 5" />}
        {leaves}
      </Svg>
      {numeral && n >= 2 ? (
        <View style={[st.chip, { bottom: size * 0.02, height: size * 0.17, minWidth: size * 0.2, borderRadius: size * 0.09, borderColor: ring ?? GOLD }]}>
          <Text style={[st.chipTxt, { fontSize: size * 0.105 }]}>{ROMAN[n]}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Драбина рангів: міні-карта шляху зверху і розгортний список «від Цезаря до Тирона» */
export function RankPath({ k }: { k: number }) {
  const n = rankN(k);
  const [open, setOpen] = useState(false);
  const scroller = useRef<any>(null);
  const left = (i: number) => Math.max(0, UNLOCKS[i].at - k);
  const rows = RANKS.map((_, i) => i).reverse();
  return (
    <View style={st.path}>
      <View style={st.pathHead}>
        <Text style={st.pathTitle}>{tr("Шлях до Цезаря")}</Text>
        <Text style={st.pathHint}>{n} / 10</Text>
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => scroller.current?.scrollTo({ x: Math.max(0, n * CW - CW * 2.4), animated: false })}
        contentContainerStyle={{ paddingVertical: 4 }}
      >
        {RANKS.map((_, i) => {
          const got = n >= i + 1, cur = n === i + 1, nxt = n === i;
          const col = ringOf(i + 1) ?? GOLD;
          return (
            <View key={i} style={{ width: CW, alignItems: 'center' }}>
              {i > 0 ? <View style={[st.seg, { left: 0, right: '50%' }, n >= i + 1 && { backgroundColor: GOLD }]} /> : null}
              {i < 9 ? <View style={[st.seg, { left: '50%', right: 0 }, n >= i + 2 && { backgroundColor: GOLD }]} /> : null}
              <View style={[st.node, got && { backgroundColor: col, borderColor: col }, cur && st.nodeCur, nxt && { borderColor: GOLD, borderStyle: 'dashed' }, i === 9 && !got && !nxt && { borderColor: PURPLE }]}>
                {got && !cur ? <Icon name="check" size={14} color="#1A1408" /> : <Text style={[st.nodeTxt, cur && { color: '#1A1408' }]}>{ROMAN[i + 1]}</Text>}
              </View>
              <Text style={[st.nodeName, got && { color: colors.ink }, cur && { color: GOLD }]} numberOfLines={2}>{tr(RANKS[i])}</Text>
              <Text style={[st.nodeSub, cur && { color: GOLD }, nxt && { color: colors.ink }]} numberOfLines={1}>
                {cur ? tr("ти тут") : got ? tr("пройдено") : nxt ? tr("ще {0} тиж.", left(n)) : tr("{0} тиж.", UNLOCKS[i].at)}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      <Text style={[st.next, { color: colors.faint, fontSize: 12 }]}>{tr("Ранг росте за тижні служби: це тижні, де ти виконав свою ціль тренувань. Вони не згорають.")}</Text>
      {n < 10 ? (
        <Text style={st.next}>
          {tr("Наступний ранг: {0}", rankOf(n + 1))} · {tr("ще {0} {1}", left(n), pts(left(n)))}
        </Text>
      ) : (
        <Text style={st.next}>{tr("Ти Цезар. Вище нікого нема.")}</Text>
      )}
      <Tap onPress={() => setOpen(!open)} style={st.toggle} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={st.toggleTxt}>{open ? tr("Згорнути ранги") : tr("Усі десять рангів")}</Text>
        <Icon name={open ? 'minus' : 'plus'} size={16} color={colors.ink} />
      </Tap>
      {open ? (
        <View style={{ marginTop: 6 }}>
          {rows.map((i) => {
            const got = n >= i + 1, cur = n === i + 1;
            const col = ringOf(i + 1) ?? GOLD;
            const info = RANK_INFO[i];
            return (
              <View key={i} style={[st.row, cur && st.rowCur, !got && { opacity: 0.62 }]}>
                <View style={[st.emb, { borderColor: got ? col : alpha(colors.ink, 0.25) }, got && { backgroundColor: col }]}>
                  <Text style={[st.embTxt, got && { color: '#1A1408' }]}>{ROMAN[i + 1]}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                    <Text style={st.rName}>{tr(RANKS[i])}</Text>
                    <Text style={st.rLatin}>{info.latin}</Text>
                  </View>
                  <Text style={st.rDesc}>{tr(info.desc)}</Text>
                  <Text style={[st.rPerk, got && { color: colors.accent }]}>{got ? '✓ ' : ''}{got ? tr(info.perk) : tr("Відкриє: {0}", tr(info.perk).toLowerCase())}</Text>
                  {cur && n < 10 ? (
                    <View style={st.track}><View style={[st.fill, { width: `${Math.max(4, ((k - UNLOCKS[i].at) / (UNLOCKS[i + 1].at - UNLOCKS[i].at)) * 100)}%` }]} /></View>
                  ) : null}
                </View>
                <Text style={st.rAt}>{tr("{0} тиж.", UNLOCKS[i].at)}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  chip: { position: 'absolute', alignSelf: 'center', backgroundColor: '#17120A', borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  chipTxt: { color: GOLD, fontFamily: fonts.display },
  path: { marginTop: 0 },
  pathHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  pathTitle: { color: colors.ink, fontSize: 13, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  pathHint: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  seg: { position: 'absolute', top: 20, height: 3, backgroundColor: alpha(colors.ink, 0.14) },
  nodeName: { color: colors.muted, fontFamily: fonts.display, fontSize: 13, textTransform: 'uppercase', marginTop: 8 },
  nodeSub: { color: colors.faint, fontSize: 11, fontWeight: '700', marginTop: 2 },
  node: { width: 28, height: 28, marginTop: 6, borderRadius: 14, borderWidth: 2, borderColor: alpha(colors.ink, 0.25), alignItems: 'center', justifyContent: 'center' },
  nodeCur: { transform: [{ scale: 1.35 }], shadowColor: GOLD, shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  nodeTxt: { color: colors.muted, fontSize: 9, fontWeight: '900' },
  next: { color: colors.ink, fontSize: 14, fontWeight: '600', marginTop: 14 },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.surfaceHi },
  toggleTxt: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowCur: { backgroundColor: alpha(colors.accent, 0.09), borderRadius: 14, paddingHorizontal: 10, borderBottomWidth: 0, marginVertical: 2 },
  emb: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  embTxt: { color: colors.muted, fontSize: 12, fontWeight: '900' },
  rName: { color: colors.ink, fontFamily: fonts.display, fontSize: 19, textTransform: 'uppercase' },
  rLatin: { color: colors.faint, fontSize: 12, fontStyle: 'italic' },
  rDesc: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  rPerk: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  rAt: { color: colors.faint, fontSize: 12, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceHi, overflow: 'hidden', marginTop: 6 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.accent },
});

/** Десять крапок шляху: пройдені залиті, поточна більша */
export function RankDots({ k, size = 14 }: { k: number; size?: number }) {
  const n = rankN(k);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.55 }}>
      {RANKS.map((_, i) => {
        const got = n >= i + 1, cur = n === i + 1;
        const col = ringOf(i + 1) ?? GOLD;
        return <View key={i} style={{ width: cur ? size * 1.5 : size, height: cur ? size * 1.5 : size, borderRadius: size, backgroundColor: got ? col : 'transparent', borderWidth: 2, borderColor: got ? col : i === 9 ? PURPLE : alpha(colors.ink, 0.3) }} />;
      })}
    </View>
  );
}
