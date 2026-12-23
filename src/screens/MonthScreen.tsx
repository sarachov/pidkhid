import { type CardRef, MonthShareCard, shareCardNative } from '../components/ShareCard';
import { isNative } from '../native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header, Tap } from '../components/ui';
import { Icon } from '../components/Icon';
import { Grad, BRAND } from '../components/Glow';
import { useStore } from '../store';
import { colors, fonts } from '../theme';
import { toDateKey } from '../utils';
import { drawMonthCard, monthName, monthStats, saveCanvas, shareCanvas, ymOf } from '../monthCard';
import { tr } from '../i18n';
import { useService } from '../service';

/** Підсумок місяця картинкою для сторіс */
export function MonthScreen({ onBack, who }: { onBack: () => void; who?: string }) {
  const { sessions, workouts, exerciseById } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const months = useMemo(() => {
    const set = new Set(sessions.map((s) => ymOf(s.date)));
    set.add(ymOf(toDateKey()));
    return [...set].sort();
  }, [sessions]);
  const [i, setI] = useState(months.length - 1);
  const ym = months[Math.min(i, months.length - 1)];
  const st = useMemo(() => monthStats(ym, workouts, sessions, exerciseById), [ym, workouts, sessions, exerciseById]);
  const honor = useService().honors.get(ym);
  const honorText = honor === 'triumph' ? tr("Тріумф") : honor === 'ovation' ? tr("Овація") : undefined;
  const [img, setImg] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isNative) return; // на телефоні картку малює сам екран
    let alive = true;
    setImg(null);
    void drawMonthCard(st, who, honorText).then((c) => {
      if (!alive) return;
      canvas.current = c;
      setImg(c.toDataURL('image/png'));
    });
    return () => { alive = false; };
  }, [st, who, honorText]);

  const name = `virtus-${ym}.png`;
  const cardRef = useRef<CardRef>(null);
  const share = async () => {
    if (isNative) {
      const r = await shareCardNative(cardRef, name);
      setMsg(r === 'failed' ? tr("Не вийшло створити картинку.") : null);
      return;
    }
    if (!canvas.current) return;
    const r = await shareCanvas(canvas.current, name);
    setMsg(r === 'saved' ? tr("Картинку збережено в «Завантаження».") : r === 'failed' ? tr("Не вийшло створити картинку.") : null);
  };
  const save = () => {
    if (!canvas.current) return;
    saveCanvas(canvas.current, name);
    setMsg(tr("Картинку збережено в «Завантаження»."));
  };

  const w = Math.min(width - 48, 380);
  const label = `${monthName(st.year, st.month)} ${st.year}`;

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Header onBack={onBack} title={tr("Підсумок місяця")} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40, paddingHorizontal: 20, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        <View style={s.switch}>
          <Tap onPress={() => setI(Math.max(0, i - 1))} disabled={i <= 0} style={[s.arrow, i <= 0 && { opacity: 0.3 }]} accessibilityLabel={tr("Попередній місяць")}>
            <Icon name="left" size={20} color={colors.ink} />
          </Tap>
          <Text style={s.month}>{label}</Text>
          <Tap onPress={() => setI(Math.min(months.length - 1, i + 1))} disabled={i >= months.length - 1} style={[s.arrow, i >= months.length - 1 && { opacity: 0.3 }]} accessibilityLabel={tr("Наступний місяць")}>
            <Icon name="right" size={20} color={colors.ink} />
          </Tap>
        </View>

        <View style={[s.preview, { width: w, height: (w * 16) / 9 }]}>
          {isNative ? (
            <View style={{ position: 'absolute', left: 0, top: 0, transform: [{ scale: w / 360 }], transformOrigin: 'top left' }}><MonthShareCard ref={cardRef} st={st} who={who} honor={honorText} /></View>
          ) : img ? <Image source={{ uri: img }} style={{ width: w, height: (w * 16) / 9 }} accessibilityLabel={tr("Підсумок місяця {0}", label)} /> : <ActivityIndicator color={colors.muted} />}
        </View>
        {honorText ? <Text style={[s.note, { color: colors.accent, fontWeight: '800' }]}>{honor === 'triumph' ? tr("Тріумф: кожен тиждень місяця в строю.") : tr("Овація: місяць у строю з однією відпусткою.")}</Text> : null}
        {st.workouts === 0 ? <Text style={s.note}>{tr("У цьому місяці ще нема тренувань, тому картинка майже порожня.")}</Text> : null}

        <Tap onPress={share} style={s.primary} accessibilityRole="button">
          <Grad colors={BRAND} angle="right" style={StyleSheet.absoluteFill} />
          <Text style={s.primaryText}>{tr("Поділитись у сторіс")}</Text>
        </Tap>
        {isNative ? null : (
          <Tap onPress={save} style={s.ghost} accessibilityRole="button">
            <Text style={s.ghostText}>{tr("Зберегти картинку")}</Text>
          </Tap>
        )}
        {msg ? <Text style={s.msg}>{msg}</Text> : null}
        <Text style={s.note}>{tr("Розмір під сторіс Instagram: 1080 × 1920. На телефоні відкриється меню «Поділитись», звідти одразу в Instagram.")}</Text>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  switch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 16 },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  month: { color: colors.ink, fontFamily: fonts.display, textTransform: 'uppercase', fontSize: 24, letterSpacing: 0.3 },
  preview: { alignSelf: 'center', borderRadius: 24, overflow: 'hidden', backgroundColor: '#07070B', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  primary: { height: 54, borderRadius: 27, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  primaryText: { color: '#000', fontSize: 16, fontWeight: '800' },
  ghost: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginTop: 10, backgroundColor: colors.surface },
  ghostText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  msg: { color: colors.up, fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 12 },
  note: { color: colors.faint, fontSize: 13, lineHeight: 19, marginTop: 14, textAlign: 'center' },
});
