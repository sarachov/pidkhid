import { askNotifications, isNative } from '../native';
import { kv } from '../kv';

const ASKED = 'virtus-notify-asked';
import React, { useEffect, useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, View, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { programForDays, programs } from '../data/programs';
import { deviceLang, langChosen, LANGS, prefs, setPrefs, tr } from '../i18n';
import { useStore } from '../store';
import { Flag } from './Flag';
import { alpha, colors, fonts } from '../theme';
import { Button, Tap } from './ui';

const SEEN = 'virtus:welcome';
let reopen: (() => void) | null = null;
/** Показати вступ ще раз (з налаштувань) */
export const replayWelcome = () => reopen?.();

/** Знайомство для нової людини: мова, скільки днів, програма. Показується один раз, доки нема жодного запису */
export function Welcome({ onBuild, onCatalog }: { onBuild: () => void; onCatalog?: () => void }) {
  const { ready, sessions, workouts, program, setProgram, setSettings, exerciseById } = useStore();
  const [moreExp, setMoreExp] = useState(false);
  const insets = useSafeAreaInsets();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [days, setDays] = useState(3);
  const [pick, setPick] = useState<string | null>(null);
  // головний шлях — своя програма; готову беруть за бажанням
  const [way, setWay] = useState<'own' | 'ready'>('own');
  const [replay, setReplay] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (sessions.length || workouts.length || program) return;
    AsyncStorage.getItem(SEEN).then((v) => {
      if (v === 'done') return;
      // після зміни мови сторінка перезавантажується: вертаємось на той самий крок
      if (v && v.startsWith('step:')) setStep(Number(v.slice(5)) || 0);
      // нова людина бачить застосунок мовою свого пристрою, якщо ми її маємо; далі вибирає сама
      const dl = deviceLang();
      if (!langChosen() && dl !== prefs.lang) { AsyncStorage.setItem(SEEN, 'step:0').catch(() => {}); setPrefs({ lang: dl }, false); }
      setShow(true);
    }).catch(() => {});
  }, [ready]);

  useEffect(() => {
    reopen = () => { setStep(0); setReplay(true); setShow(true); };
    return () => { reopen = null; };
  }, []);

  if (!show) return null;
  const close = () => { setShow(false); AsyncStorage.setItem(SEEN, 'done').catch(() => {}); };
  const rec = programForDays(days);
  const chosen = pick ?? rec;
  // спершу те, що радимо, далі решта для новачків; програми для досвідчених згорнуті
  const sorted = [...programs].sort((a, b) => Number(b.id === rec) - Number(a.id === rec));
  const list = sorted.filter((p) => p.level === 'new' || p.id === rec || moreExp || p.id === pick);
  const hiddenExp = sorted.length - list.length;
  const finish = (build?: boolean) => {
    setSettings({ weeklyGoal: days });
    if (!build) {
      const pr = programs.find((p) => p.id === chosen);
      if (pr) setProgram(pr.days, null);
    }
    close();
    // на телефоні одразу питаємо про сповіщення: нагадування й сигнал кінця відпочинку
    if (isNative && !kv.get(ASKED)) { kv.set(ASKED, '1'); void askNotifications().then((a) => setSettings({ remind: a === 'ok' })); }
    if (build) onBuild();
  };

  return (
    <Modal visible animationType="fade" onRequestClose={close}>
      <View style={[st.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
        <View style={st.dots}>{[0, 1, 2].map((i) => <View key={i} style={[st.dot, i <= step && st.dotOn]} />)}</View>
        <ScrollView contentContainerStyle={st.body}>
          {step === 0 ? (
            <>
              <Image source={require('../../assets/caesar.jpg')} style={st.caesar} />
              <Text style={st.brand}>VIRTUS</Text>
              <Text style={st.lead}>{tr("Щоденник залу. Записуй підходи, бач прогрес і піднімайся від Рекрута до Цезаря.")}</Text>
              <Text style={st.cap}>{tr("Мова") === 'Language' ? 'Language' : `${tr("Мова")} · Language`}</Text>
              <View style={st.langs}>
                {LANGS.map((l) => {
                  const on = prefs.lang === l.key;
                  return (
                    <Tap key={l.key} onPress={() => { if (!on) { AsyncStorage.setItem(SEEN, 'step:0').catch(() => {}); setPrefs({ lang: l.key }, false); } }}
                      style={[st.lang, on && st.langOn]} accessibilityRole="button" accessibilityLabel={`${l.label} (${l.hint})`} accessibilityState={{ selected: on }}>
                      <Flag lang={l.key} size={34} />
                      <Text style={[st.langName, on && { color: colors.ink }]} numberOfLines={1}>{l.label}</Text>
                      {on ? <View style={st.tick}><Text style={st.tickText}>✓</Text></View> : null}
                    </Tap>
                  );
                })}
              </View>
            </>
          ) : step === 1 ? (
            <>
              <Text style={st.title}>{tr("Скільки разів на тиждень плануєш тренуватись?")}</Text>
              <Text style={st.lead}>{tr("Це твоя ціль на тиждень. Не знаєш — лиши 3. Змінити можна будь-коли.")}</Text>
              <View style={st.rowBtns}>
                {[2, 3, 4, 5, 6].map((n) => (
                  <Tap key={n} onPress={() => { setDays(n); setPick(null); }} style={[st.num, days === n && st.optOn]} accessibilityRole="button" accessibilityState={{ selected: days === n }}>
                    <Text style={[st.numText, days === n && st.optTextOn]}>{n}</Text>
                  </Tap>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={st.title}>{tr("З чого почнемо?")}</Text>
              <Text style={st.lead}>{tr("Програма — це твої тренувальні дні з вправами. Вона підказує, що робити сьогодні, і все можна змінити будь-коли.")}</Text>
              <Tap onPress={() => setWay('own')} style={[st.way, way === 'own' && st.progOn]} accessibilityRole="button" accessibilityState={{ selected: way === 'own' }}>
                <View style={{ flex: 1 }}>
                  <Text style={st.progName}>{tr("Скласти свою програму")}<Text style={st.rec}>{'  '}{tr("радимо")}</Text></Text>
                  <Text style={st.progTag}>{tr("Назвеш дні по-своєму («Груди + спина», «Ноги») і додаси вправи, які робиш. Три короткі кроки.")}</Text>
                </View>
                <View style={[st.radio, way === 'own' && st.radioOn]} />
              </Tap>
              <Tap onPress={() => setWay('ready')} style={[st.way, way === 'ready' && st.progOn]} accessibilityRole="button" accessibilityState={{ selected: way === 'ready' }}>
                <View style={{ flex: 1 }}>
                  <Text style={st.progName}>{tr("Взяти готову")}</Text>
                  <Text style={st.progTag}>{tr("Якщо ще не знаєш, що робити в залі. Вправи вже розкладені по днях.")}</Text>
                </View>
                <View style={[st.radio, way === 'ready' && st.radioOn]} />
              </Tap>
              {way === 'ready' ? list.map((p) => {
                const on = chosen === p.id;
                return (
                  <Tap key={p.id} onPress={() => setPick(p.id)} style={[st.prog, st.progSub, on && st.progOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={st.progName}>{p.name}{p.id === rec ? <Text style={st.rec}>{'  '}{tr("радимо під {0} на тиждень", days)}</Text> : null}</Text>
                      <Text style={st.progLevel}>{p.level === 'new' ? tr("для початку") : tr("з досвідом")}{' · '}{p.kit}</Text>
                      <Text style={st.progTag}>{p.tagline}</Text>
                      {on ? (
                        <View style={st.inside}>
                          <Text style={st.progTag}>{p.about}</Text>
                          {p.days.map((d) => (
                            <Text key={d.id} style={st.dayLine} numberOfLines={2}>
                              <Text style={st.dayName}>{d.name}</Text>{': '}{d.blocks.map((bl) => exerciseById(bl.ids[0])?.name ?? '').filter(Boolean).join(', ').toLowerCase()}
                            </Text>
                          ))}
                          <Text style={st.progTag}>{tr("Кожну вправу потім можна замінити.")}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={[st.radio, on && st.radioOn, { alignSelf: 'flex-start', marginTop: 2 }]} />
                  </Tap>
                );
              }) : null}
              {way === 'ready' && hiddenExp > 0 ? (
                <Tap onPress={() => setMoreExp(true)} style={st.moreExp} accessibilityRole="button">
                  <Text style={st.moreExpText}>{tr("Ще {0} для тих, хто вже тренувався", hiddenExp)}</Text>
                </Tap>
              ) : null}
              <Tap onPress={close} style={st.later} accessibilityRole="button">
                <Text style={st.laterText}>{tr("Пізніше, спершу подивлюсь")}</Text>
              </Tap>
            </>
          )}
        </ScrollView>
        <View style={st.foot}>
          {step > 0 ? <Button kind="ghost" label={tr("Назад")} onPress={() => setStep(step - 1)} style={{ flex: 1 }} /> : replay ? <Button kind="ghost" label={tr("Закрити")} onPress={close} style={{ flex: 1 }} /> : null}
          <Button label={step === 2 ? (way === 'own' ? tr("Скласти програму") : tr("Почати з цією")) : tr("Далі")} onPress={() => (step === 2 ? finish(way === 'own') : setStep(step + 1))} style={{ flex: 2 }} />
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 22 },
  dots: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
  dot: { width: 28, height: 4, borderRadius: 2, backgroundColor: colors.surfaceHi },
  dotOn: { backgroundColor: colors.accent },
  body: { paddingTop: 28, paddingBottom: 60, width: '100%', maxWidth: 480, alignSelf: 'center', gap: 12 },
  caesar: { width: 132, height: 132, borderRadius: 66, alignSelf: 'center', borderWidth: 2, borderColor: colors.accent },
  brand: { color: colors.accent, fontFamily: Platform.OS === 'web' ? 'PRoman' : fonts.display, fontSize: 40, letterSpacing: 8, textAlign: 'center', marginTop: 8 },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 28, lineHeight: 34, textTransform: 'uppercase' },
  lead: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: 'left' },
  cap: { color: colors.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 14 },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  lang: { flexBasis: '47%', flexGrow: 1, minWidth: 150, height: 58, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) },
  langOn: { borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.1) },
  tick: { position: 'absolute', left: 34, top: 8, width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: '#17140E', backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  tickText: { color: colors.onAccent, fontSize: 10, fontWeight: '900', lineHeight: 12 },
  langName: { flex: 1, minWidth: 0, color: colors.muted, fontSize: 15, fontWeight: '700' },
  rowBtns: { flexDirection: 'row', gap: 10, marginTop: 6 },
  opt: { flex: 1, height: 54, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  optOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  optText: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  optTextOn: { color: colors.onAccent },
  num: { flex: 1, height: 64, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  numText: { color: colors.ink, fontFamily: fonts.display, fontSize: 26 },
  prog: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  way: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  progSub: { marginLeft: 14, padding: 13 },
  progOn: { borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.1) },
  progName: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  rec: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  progTag: { color: colors.muted, fontSize: 14, marginTop: 3 },
  progLevel: { color: colors.faint, fontSize: 12, fontWeight: '700', marginTop: 3 },
  inside: { gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.hair },
  dayLine: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  dayName: { color: colors.ink, fontWeight: '700' },
  moreExp: { marginLeft: 14, height: 44, justifyContent: 'center' },
  moreExpText: { color: colors.muted, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  later: { alignSelf: 'center', height: 44, justifyContent: 'center', marginTop: 4 },
  laterText: { color: colors.faint, fontSize: 14, fontWeight: '700' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  own: { alignSelf: 'center', paddingVertical: 12 },
  ownText: { color: colors.ink, fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
  foot: { flexDirection: 'row', gap: 10, width: '100%', maxWidth: 480, alignSelf: 'center' },
});
