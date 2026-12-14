import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Platform, StyleSheet, Text, View } from 'react-native';
import type { Exercise } from '../data/exercises';
import { animOf, extraOf, musclesOfId, packOf, photosOf } from '../data/exerciseMedia';
import { howTo } from '../data/exerciseInfo';
import { CAESAR, CAESAR_MOVES, CAESAR_RATIO, CAESAR_THUMB, CAESAR_TONE } from '../data/exerciseCaesar';
import { colors, groupById } from '../theme';
import { bestSide, MuscleMap, musclesOfGroup } from './MuscleMap';
import { Tap } from './ui';
import { tr } from '../i18n';

export const musclesOf = (ex: Exercise) => musclesOfId(ex.id) ?? musclesOfGroup(ex.group);

const PAPER = '#FFFFFF';
/** Тло пергаменту на картинках із Цезарем: ним заливаємо поля навколо */
export const CAESAR_BG = '#D99A3E';
/** Тло саме цієї картинки: темне бордо чи золотий пергамент */
export const caesarTone = (id: string) => CAESAR_TONE[id] ?? CAESAR_BG;
/** Маленька нерухома копія картинки */
export const caesarThumb = (id: string) => CAESAR_THUMB[id] ?? CAESAR[id];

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
    const ratio = CAESAR_RATIO[ex.id] ?? 1;
    // рух — квадрат помірного розміру (щоб лишався чітким), картинка — на свою ширину
    const box = CAESAR_MOVES[ex.id] ? st.moves : ratio < 0.9 ? st.tall : null;
    return (
      <View style={[st.paper, st.caesar, { borderRadius: radius, aspectRatio: ratio, backgroundColor: caesarTone(ex.id) }, box]} accessibilityRole="image" accessibilityLabel={tr("Як виконувати: {0}", ex.name)}>
        <Image source={CAESAR[ex.id]} style={st.img} resizeMode="contain" />
      </View>
    );
  }
  if (pack) {
    return (
      <View style={[st.paper, anim ? st.animPaper : st.packPaper, { borderRadius: radius }]} accessibilityRole="image" accessibilityLabel={tr("Як виконувати: {0}", ex.name)}>
        <Image source={pack} style={st.img} resizeMode="contain" />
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
export function ExerciseThumb({ ex, width = 56, animated = false }: { ex: Exercise; width?: number; animated?: boolean }) {
  // у картках тренування мініатюра рухається (GIF), у довгих списках — статична
  const pack = (animated && animOf(ex.id)) || packOf(ex.id);
  const ph = photosOf(ex.id);
  const h = Math.round((width * 3) / 4);
  if (CAESAR[ex.id]) {
    // у списках — легка нерухома копія; рух лише там, де просять (картка вправи в тренуванні)
    const moving = animated && CAESAR_MOVES[ex.id];
    const wide = (CAESAR_RATIO[ex.id] ?? 1) > 1.15;
    return (
      <View style={[st.thumb, st.caesarThumb, { width, height: width, backgroundColor: caesarTone(ex.id), borderRadius: Math.max(10, Math.round(width * 0.18)) }]}>
        <Image source={moving ? CAESAR[ex.id] : CAESAR_THUMB[ex.id] ?? CAESAR[ex.id]} style={st.img} resizeMode={wide ? 'cover' : 'contain'} />
      </View>
    );
  }
  if (pack) {
    // як у списках вправ: висока біла картка, малюнок на весь розмір
    const ph2 = Math.round(width * 1.2);
    return (
      <View style={[st.thumb, st.packThumb, { width, height: ph2, borderRadius: Math.max(10, Math.round(width * 0.18)) }]}>
        <Image source={pack} style={st.img} resizeMode="contain" />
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
  // вертикальну картинку обмежуємо по висоті, щоб техніка під нею не тікала з екрана
  tall: { width: 420 * 0.66, maxWidth: '100%', alignSelf: 'center' },
  caesar: { backgroundColor: CAESAR_BG, width: '100%', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226,181,90,0.28)' },
  moves: { width: 400, maxWidth: '100%', alignSelf: 'center' },
  caesarThumb: { overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(226,181,90,0.22)' },
  paper: { width: '100%', maxWidth: 520, alignSelf: 'center', aspectRatio: 4 / 3, backgroundColor: PAPER, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  paused: { position: 'absolute', right: 12, bottom: 10, color: '#8A8A93', fontSize: 12, fontWeight: '700' },
  probe: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  // GIF лише 180×180: показуємо майже в рідному розмірі, щоб не розмивався
  animPaper: { aspectRatio: 1, width: 220, maxWidth: 220, padding: 6 },
  how: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 8, padding: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hair },
  howTitle: { color: colors.ink, fontSize: 15, fontWeight: '800', marginBottom: 2 },
  howRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  howN: { color: colors.accent, fontSize: 14, fontWeight: '800', width: 16, lineHeight: 20 },
  howText: { color: colors.muted, fontSize: 14, lineHeight: 20, flex: 1 },
  packPaper: { aspectRatio: 1, maxWidth: 380, padding: 8 },
  packThumb: { padding: 3 },
  thumb: { backgroundColor: PAPER, borderRadius: 10, overflow: 'hidden', flexGrow: 0, flexShrink: 0 },
});
