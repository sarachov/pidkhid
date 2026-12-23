import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Platform, StyleSheet, Text, View } from 'react-native';
import type { Exercise } from '../data/exercises';
import { animOf, extraOf, musclesOfId, packOf, photosOf } from '../data/exerciseMedia';
import { howTo } from '../data/exerciseInfo';
import { CAESAR, CAESAR_THUMB, CAESAR_TONE } from '../data/exerciseCaesar';
import { colors, groupById } from '../theme';
import { bestSide, MuscleMap, musclesOfGroup } from './MuscleMap';
import { Tap } from './ui';
import { tr } from '../i18n';
import { isNative } from '../native';
// на телефоні рух у картинці вміє показувати лише ця бібліотека
import { Image as MovingImage } from 'expo-image';

export const musclesOf = (ex: Exercise) => musclesOfId(ex.id) ?? musclesOfGroup(ex.group);

const PAPER = '#FFFFFF';
/** Пергамент: ним підфарбовуємо білі малюнки, щоб стояли в одному стилі з Цезарем */
const PARCHMENT = '#D9A04E';

/** Мініатюра вправи для списків: усюди рухається, де рух є */
export function ExercisePic({ id }: { id: string }) {
  if (CAESAR[id]) return <View style={[st.fill, { backgroundColor: CAESAR_TONE[id] }]}><Image source={CAESAR_THUMB[id]} style={st.img} resizeMode="cover" /></View>;
  const pic = animOf(id) ?? packOf(id);
  if (!pic) return null;
  return <View style={[st.fill, st.parchment]}><Image source={pic} style={[st.img, st.ink]} resizeMode="contain" /></View>;
}
export const hasPic = (id: string) => !!(CAESAR[id] || animOf(id) || packOf(id));

/** Малюнок вправи: два кадри руху по черзі на білому тлі; для своїх вправ — схема м'язів */
export function ExerciseArt({ ex, radius = 22 }: { ex: Exercise; radius?: number }) {
  const anim = animOf(ex.id);
  const ph = anim ? null : photosOf(ex.id);
  // анімація руху має перевагу; якщо її нема — статичний малюнок
  const pack = anim ? anim : ph ? null : packOf(ex.id);
  const fade = useRef(new Animated.Value(0)).current;
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!ph || !playing) return;
    let on = false;
    const t = setInterval(() => {
      on = !on;
      Animated.timing(fade, { toValue: on ? 1 : 0, duration: 380, useNativeDriver: Platform.OS !== 'web' }).start();
    }, 1500);
    return () => clearInterval(t);
  }, [ph, playing, fade]);

  // наша картинка з Цезарем, якщо вона вже є, замінює чужу анімацію
  if (CAESAR[ex.id]) {
    return (
      <View style={[st.paper, st.moves, { borderRadius: radius, backgroundColor: CAESAR_TONE[ex.id] }]} accessibilityRole="image" accessibilityLabel={tr("Як виконувати: {0}", ex.name)}>
        {isNative ? <MovingImage source={CAESAR[ex.id]} style={st.img} contentFit="cover" autoplay /> : <Image source={CAESAR[ex.id]} style={st.img} resizeMode="cover" />}
      </View>
    );
  }
  if (pack) {
    return (
      <View style={[st.paper, anim ? st.animPaper : st.packPaper, st.parchment, { borderRadius: radius }]} accessibilityRole="image" accessibilityLabel={tr("Як виконувати: {0}", ex.name)}>
        <Image source={pack} style={[st.img, st.ink]} resizeMode="contain" />
      </View>
    );
  }
  // без малюнка не дублюємо схему: її й так видно в «Задіяних м’язах»
  if (!ph) return <ExtraArt ex={ex} radius={radius} />;
  return (
    <Tap
      onPress={() => setPlaying((p) => !p)}
      style={[st.paper, { borderRadius: radius }]}
      accessibilityRole="image"
      accessibilityLabel={tr("Як виконувати: {0}", ex.name)}
    >
      <Image source={ph[0]} style={st.img} resizeMode="contain" />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <Image source={ph[1]} style={st.img} resizeMode="contain" />
      </Animated.View>
      {!playing ? <Text style={st.paused}>{tr("пауза")}</Text> : null}
    </Tap>
  );
}

/** Малюнок, доданий пізніше в assets/ex-extra: показуємо, лише коли файл справді завантажився */
function ExtraArt({ ex, radius }: { ex: Exercise; radius: number }) {
  const uri = extraOf(ex.id);
  const [ok, setOk] = useState(false);
  if (!uri) return null;
  return (
    <View style={ok ? [st.paper, { borderRadius: radius }] : st.probe} accessibilityRole="image" accessibilityLabel={tr("Як виконувати: {0}", ex.name)}>
      <Image source={{ uri }} style={st.img} resizeMode="contain" onLoad={() => setOk(true)} onError={() => setOk(false)} />
    </View>
  );
}

/** Маленька картинка вправи для списків */
export function ExerciseThumb({ ex, width = 56 }: { ex: Exercise; width?: number }) {
  const ph = photosOf(ex.id);
  const h = Math.round((width * 3) / 4);
  if (hasPic(ex.id)) {
    return (
      <View style={[st.thumb, st.picThumb, { width, height: width, borderRadius: Math.max(10, Math.round(width * 0.18)) }]}>
        <ExercisePic id={ex.id} />
      </View>
    );
  }
  if (ph) {
    return (
      <View style={[st.thumb, { width, height: h }]}>
        <Image source={ph[1]} style={st.img} resizeMode="contain" />
      </View>
    );
  }
  const mu = musclesOf(ex);
  return (
    <View style={[st.thumb, { width, height: h, alignItems: 'center', justifyContent: 'center' }]}>
      <MuscleMap primary={mu.p} secondary={mu.s} color={groupById(ex.group).color} height={h - 6} side={bestSide(mu.p)} legend={false} light />
      <ExtraThumb id={ex.id} />
    </View>
  );
}

function ExtraThumb({ id }: { id: string }) {
  const uri = extraOf(id);
  const [ok, setOk] = useState(false);
  if (!uri) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: ok ? PAPER : 'transparent', opacity: ok ? 1 : 0 }]} pointerEvents="none">
      <Image source={{ uri }} style={st.img} resizeMode="contain" onLoad={() => setOk(true)} onError={() => setOk(false)} />
    </View>
  );
}

/** Покрокова техніка під анімацією */
export function ExerciseHowTo({ ex }: { ex: Exercise }) {
  const steps = howTo(ex.id);
  if (!steps.length) return null;
  return (
    <View style={st.how}>
      <Text style={st.howTitle}>{tr("Як виконувати")}</Text>
      {steps.map((x, i) => (
        <View key={i} style={st.howRow}>
          <Text style={st.howN}>{i + 1}</Text>
          <Text style={st.howText}>{x}</Text>
        </View>
      ))}
    </View>
  );
}

/** Схожі вправи на ті самі м'язи — для заміни, коли тренажер зайнятий */
export function similarTo(ex: Exercise, all: Exercise[], n = 8): Exercise[] {
  const a = musclesOf(ex);
  const score = (e: Exercise) => {
    const b = musclesOf(e);
    let x = 0;
    for (const m of b.p) x += a.p.includes(m) ? 3 : a.s.includes(m) ? 1 : 0;
    for (const m of b.s) if (a.p.includes(m)) x += 1;
    if (e.group === ex.group) x += 1;
    return x;
  };
  return all
    .filter((e) => e.id !== ex.id)
    .map((e) => [e, score(e)] as const)
    .filter(([, x]) => x >= 4)
    .sort((p, q) => q[1] - p[1])
    .slice(0, n)
    .map(([e]) => e);
}

/** Схема задіяних м'язів з підписами */
export function ExerciseMuscles({ ex }: { ex: Exercise }) {
  const mu = musclesOf(ex);
  return <MuscleMap primary={mu.p} secondary={mu.s} color={groupById(ex.group).color} height={230} />;
}

const st = StyleSheet.create({
  moves: { width: 420, maxWidth: '100%', aspectRatio: 1, borderWidth: 1, borderColor: 'rgba(226,181,90,0.28)' },
  picThumb: { borderWidth: 1, borderColor: '#4A3A1E', backgroundColor: '#17100A' },
  fill: { width: '100%', height: '100%' },
  parchment: { backgroundColor: PARCHMENT },
  // біле стає пергаментом, лінії лишаються чорнилом
  ink: { mixBlendMode: 'multiply' },
  paper: { width: '100%', maxWidth: 520, alignSelf: 'center', aspectRatio: 4 / 3, backgroundColor: PAPER, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  paused: { position: 'absolute', right: 12, bottom: 10, color: '#8A8A93', fontSize: 12, fontWeight: '700' },
  probe: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  // GIF лише 180×180: показуємо майже в рідному розмірі, щоб не розмивався
  animPaper: { aspectRatio: 1, width: 260, maxWidth: 260, padding: 8 },
  how: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 8, padding: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  howTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginBottom: 2 },
  howRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  howN: { color: colors.accent, fontSize: 14, fontWeight: '800', width: 16, lineHeight: 20 },
  howText: { color: colors.muted, fontSize: 14, lineHeight: 20, flex: 1 },
  packPaper: { aspectRatio: 1, maxWidth: 380, padding: 8 },
  thumb: { backgroundColor: PAPER, borderRadius: 10, overflow: 'hidden', flexGrow: 0, flexShrink: 0 },
});
