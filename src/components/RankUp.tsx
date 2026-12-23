// Екран нового рангу: портрет з новою рамкою, що відкрилось, картка для сторіс
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RANK_INFO, RankDots, RankPortrait, rankN } from './Legion';
import { rankOf } from './Mascot';
import { Button } from './ui';
import { drawRankCard, shareCanvas, type RankCardData } from '../monthCard';
import { type CardRef, RankShareCard, shareCardNative } from './ShareCard';
import { isNative } from '../native';
import { alpha, colors, fonts } from '../theme';
import { tr } from '../i18n';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function RankUp({ k, replay, who, onClose }: { k: number; replay?: boolean; who?: string; onClose: () => void }) {
  const n = rankN(k);
  const pop = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const nd = Platform.OS !== 'web';
    Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: nd }),
      Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: nd }),
    ]).start();
  }, [pop, fade]);
  if (n < 1) return null;
  const info = RANK_INFO[n - 1];
  const left = 10 - n;
  const road = n >= 10 ? tr("Ти на вершині. Ave, Caesar!") : tr("Лишилось рангів до Цезаря: {0}", left);
  const cardRef = useRef<CardRef>(null);
  const cardData: RankCardData = { n, kicker: replay ? tr("Мій ранг") : tr("Новий ранг"), name: rankOf(n), latin: info.latin, desc: tr(info.desc), perk: tr(info.perk), road, roman: ROMAN[n] };
  const share = async () => {
    try {
      if (isNative) {
        const r = await shareCardNative(cardRef, `virtus-rank-${n}.png`);
        setMsg(r === 'failed' ? tr("Не вийшло створити картинку.") : null);
        return;
      }
      const c = await drawRankCard(cardData, who);
      const r = await shareCanvas(c, `virtus-rank-${n}.png`);
      setMsg(r === 'saved' ? tr("Картинку збережено в «Завантаження».") : r === 'failed' ? tr("Не вийшло створити картинку.") : null);
    } catch {
      setMsg(tr("Не вийшло створити картинку."));
    }
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.wrap}>
        {[620, 500, 380].map((d, i) => <View key={d} style={[st.glow, { width: d, height: d, borderRadius: d / 2, top: 60 + (620 - d) / 2 + 20 }]} pointerEvents="none" />)}
        <ScrollView contentContainerStyle={st.body} showsVerticalScrollIndicator={false}>
          <Animated.Text style={[st.kicker, { opacity: fade }]}>{replay ? tr("Твій ранг") : tr("Новий ранг")}</Animated.Text>
          <Animated.View style={{ transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], opacity: pop }}>
            <RankPortrait k={k} size={270} />
          </Animated.View>
          <Animated.View style={{ opacity: fade, alignItems: 'center', gap: 6 }}>
            <Text style={st.name}>{rankOf(n)}</Text>
            <Text style={st.latin}>{info.latin}</Text>
            <Text style={st.desc}>{tr(info.desc)}</Text>
            <View style={st.perk}>
              <Text style={st.perkTxt}>✓ {tr("Відкрито: {0}", tr(info.perk).toLowerCase())}</Text>
            </View>
            <View style={{ marginTop: 18, alignItems: 'center', gap: 10 }}>
              <RankDots k={k} size={13} />
              <Text style={st.road}>{road}</Text>
            </View>
          </Animated.View>
        </ScrollView>
        {isNative ? <View style={{ position: 'absolute', left: -5000, top: 0 }} pointerEvents="none"><RankShareCard ref={cardRef} d={cardData} k={k} who={who} /></View> : null}
        <View style={st.actions}>
          <Button icon="upload" label={tr("Поділитись у сторіс")} onPress={share} style={{ height: 52 }} />
          <Button kind="ghost" label={tr("Далі")} onPress={onClose} style={{ height: 48 }} />
          {msg ? <Text style={st.msg}>{msg}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#0A0806' },
  glow: { position: 'absolute', alignSelf: 'center', backgroundColor: alpha('#D8B25A', 0.045) },
  body: { alignItems: 'center', paddingTop: 70, paddingBottom: 24, paddingHorizontal: 28, gap: 16 },
  kicker: { color: '#D8B25A', fontSize: 13, fontWeight: '800', letterSpacing: 2.5, textTransform: 'uppercase' },
  name: { color: colors.ink, fontFamily: fonts.display, fontSize: 46, lineHeight: 52, textTransform: 'uppercase', textAlign: 'center' },
  latin: { color: '#D8B25A', fontSize: 16, fontStyle: 'italic' },
  desc: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'center', maxWidth: 340, marginTop: 4 },
  perk: { marginTop: 14, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 14, backgroundColor: alpha('#D8B25A', 0.12), borderWidth: 1, borderColor: alpha('#D8B25A', 0.4) },
  perkTxt: { color: '#D8B25A', fontSize: 14, fontWeight: '800' },
  road: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  actions: { paddingHorizontal: 24, paddingBottom: 28, gap: 10 },
  msg: { color: colors.muted, fontSize: 13, textAlign: 'center' },
});
