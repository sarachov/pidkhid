// Fira Sans Condensed: вузький шрифт з українською кирилицею. Підключаємо лише 3 накреслення з 18.
import { FiraSansCondensed_500Medium } from '@expo-google-fonts/fira-sans-condensed/500Medium';
import { FiraSansCondensed_600SemiBold } from '@expo-google-fonts/fira-sans-condensed/600SemiBold';
import { FiraSansCondensed_700Bold } from '@expo-google-fonts/fira-sans-condensed/700Bold';
import { useFonts } from 'expo-font';
import { loadDisplayFont } from './src/displayFont';
import { StatusBar } from 'expo-status-bar';
import { ProHost } from './src/pro';
import { setupNotifications } from './src/native';
import { pingOpen, reportError } from './src/stats';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Image, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { CoachScreen } from './src/screens/CoachScreen';
import { ClientModeCtx } from './src/clientMode';
import { Avatar } from './src/components/Avatar';
import type { Client } from './src/cloud/account';
import { MainScreen } from './src/screens/MainScreen';
import { ExerciseScreen, ProgressScreen } from './src/screens/ProgressScreen';
import { ProgramScreen } from './src/screens/ProgramScreen';
import { Icon, IconName } from './src/components/Icon';
import { Tap } from './src/components/ui';
import { RestBar, RestProvider } from './src/rest';
import { DataScreen, SettingsScreen } from './src/screens/SettingsScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { MonthScreen } from './src/screens/MonthScreen';
import { PhotosScreen } from './src/screens/PhotosScreen';
import { ReminderLoop } from './src/reminder';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { SummaryScreen } from './src/screens/SummaryScreen';
import { LogScreen } from './src/screens/LogScreen';
import { markPicked, PickerScreen } from './src/screens/PickerScreen';
import { Data, StoreProvider, useStore } from './src/store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { consumeAuthRedirect, loadSession, onAuthChange } from './src/cloud/api';
import { SyncProvider } from './src/sync';
import { AccountProvider, useAccount } from './src/cloud/account';
import { AccountScreen, AuthOverlay } from './src/screens/AccountScreen';
import { toDateKey } from './src/utils';
import { BackGlow } from './src/components/Glow';
import { MedalGate, RankUpGate } from './src/components/Achievements';
import { Welcome } from './src/components/Welcome';
import { alpha, colors, fonts } from './src/theme';
import { onPrefsChange, tr } from './src/i18n';
import { kvLoad } from './src/kv';
import type { Region } from './src/data/muscleRegions';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.body.style.backgroundColor = colors.bg;
  // темні смуги прокрутки й без синього підсвічування при кліку
  const css = document.createElement('style');
  css.textContent = `
    * { scrollbar-width: thin; scrollbar-color: ${colors.line} transparent; -webkit-tap-highlight-color: transparent; }
    ::-webkit-scrollbar { width: 10px; height: 10px; }
    ::-webkit-scrollbar-thumb { background: ${colors.line}; border-radius: 5px; border: 2px solid ${colors.bg}; }
    input:focus { outline: none; }
  `;
  document.head.appendChild(css);
}

type Route =
  | { name: 'main' }
  | { name: 'calendar' }
  | { name: 'progress' }
  | { name: 'program'; create?: boolean; catalog?: boolean }
  | { name: 'settings' }
  | { name: 'catalog' }
  | { name: 'athletes' }
  | { name: 'account' }
  | { name: 'data' }
  | { name: 'month' }
  | { name: 'photos' }
  | { name: 'exercise'; exerciseId: string }
  | { name: 'day'; date: string }
  | { name: 'pick'; date: string; swap?: string; region?: Region }
  | { name: 'summary'; date: string }
  | { name: 'log'; date: string; exerciseId: string };

type Nav = {
  push: (r: Route) => void;
  back: () => void;
  replace: (r: Route) => void;
  /** Чи є куди повертатися: на кореневих екранах комп'ютера кнопки "Назад" немає */
  canBack: boolean;
  wide: boolean;
};

/** Від цієї ширини (комп'ютер, планшет) показуємо бокове меню */
const WIDE = 900;

/** Для перевірки екранів: EXPO_PUBLIC_START=calendar|progress|program|athletes|settings|day */
function startRoute(): Route {
  // після зміни мови чи одиниць сторінка перезавантажується: повертаємо в налаштування
  try {
    const ss = (globalThis as any).sessionStorage;
    if (ss?.getItem('nextset:back') === 'settings') { ss.removeItem('nextset:back'); return { name: 'settings' }; }
  } catch { /* сховища нема */ }
  const st = process.env.EXPO_PUBLIC_START;
  if (st === 'day') return { name: 'day', date: toDateKey() } as Route;
  if (st === 'calendar' || st === 'progress' || st === 'program' || st === 'athletes' || st === 'settings') return { name: st } as Route;
  return { name: 'main' };
}

type ClientNav = { id: string; name: string; avatar: string | null; onExit: () => void };

function Navigator({ client }: { client?: ClientNav } = {}) {
  const { ready, addToPlan, swapExercise } = useStore();
  const { profile } = useAccount();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const secs = client
    ? sections.filter(([id]) => id === 'calendar' || id === 'progress' || id === 'program')
    : sections.filter(([id]) => id !== 'athletes' || !!profile?.is_coach || process.env.EXPO_PUBLIC_DEMO_COACH === '1');
  const [stack, setStack] = useState<Route[]>(() => [client ? { name: 'calendar' } : startRoute()]);
  const route = stack[stack.length - 1];

  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);

  // Android: системна кнопка "назад"
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, back]);

  // Комп'ютер: Esc повертає на крок назад, N відкриває список вправ на сторінці дня
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA';
      if (e.key === 'Escape') setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
      else if (!typing && (e.key === 'n' || e.key === 'т') && !e.metaKey && !e.ctrlKey) {
        setStack((s) => {
          const top = s[s.length - 1];
          if (top.name !== 'day') return s;
          e.preventDefault();
          return [...s, { name: 'pick', date: top.date }];
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!ready) return null;
  const nav: Nav = { push, back, replace, canBack: stack.length > 1, wide };
  const go = (r: Route) => setStack([r]);
  const screen = <Fade key={JSON.stringify(route)}>{renderRoute(route, nav, go, { addToPlan, swapExercise }, client?.name)}</Fade>;
  const section = stack[0].name;

  if (!wide) {
    return (
      <View style={{ flex: 1 }}>
        {client ? (
          <View style={[styles.clientBar, { paddingTop: insets.top + 8 }]}>
            <Tap onPress={client.onExit} style={styles.exit} accessibilityRole="button"><Icon name="left" size={16} color={colors.ink} /><Text style={styles.exitText}>{tr("Учні")}</Text></Tap>
            <Avatar name={client.name} uri={client.avatar} seed={client.id} size={28} />
            <Text style={styles.clientName} numberOfLines={1}>{client.name}</Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }}>{screen}</View>
        <SaveWarning />
        <RankUpGate />
        <MedalGate />
        {client ? null : <Welcome onBuild={() => go({ name: 'program', create: true })} onCatalog={() => go({ name: 'program', catalog: true })} />}
        <RestBar bottomInset={stack.length > 1 ? insets.bottom : 0} />
        {stack.length === 1 && <TabBar items={secs} section={section} onGo={(id) => go({ name: id })} />}
      </View>
    );
  }

  return (
    <View style={styles.wide}>
      <View style={styles.topbar}>
        {client ? (
          <View style={[styles.topBrand, { width: 260 }]}>
            <Tap onPress={client.onExit} style={styles.exit} accessibilityRole="button" accessibilityLabel={tr("Назад до учнів")}>
              <Icon name="left" size={16} color={colors.ink} />
              <Text style={styles.exitText}>{tr("Учні")}</Text>
            </Tap>
            <Avatar name={client.name} uri={client.avatar} seed={client.id} size={34} />
            <Text style={styles.clientName} numberOfLines={1}>{client.name}</Text>
          </View>
        ) : (
          <View style={styles.topBrand}>
            <Image source={require('./assets/logo-mark.png')} style={styles.sideIcon} />
            <Image source={require('./assets/wordmark.png')} style={styles.wordmark} accessibilityLabel="Virtus" />
          </View>
        )}
        <View style={styles.topNav}>
          <View style={styles.navPill}>
            {secs.map(([id, label, icon]) => {
              const on = section === id;
              return (
                <Tap key={id} onPress={() => go({ name: id })} style={[styles.topItem, on && styles.topItemOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Icon name={icon} size={16} color={on ? '#0B0B10' : colors.muted} />
                  <Text style={[styles.sideLabel, on && { color: '#0B0B10' }]}>{label}</Text>
                </Tap>
              );
            })}
          </View>
        </View>
        <View style={{ width: client ? 260 : 170 }} />
      </View>
      <View style={styles.main}>
        <View style={[styles.mainInner, (section === 'main' || section === 'program' || section === 'progress' || section === 'calendar' || section === 'athletes' || section === 'settings') && stack.length === 1 && { maxWidth: 1200 }]}>
          <View style={{ flex: 1 }}>{screen}</View>
          <SaveWarning />
        <RankUpGate />
        <MedalGate />
        {client ? null : <Welcome onBuild={() => go({ name: 'program', create: true })} onCatalog={() => go({ name: 'program', catalog: true })} />}
          <RestBar />
        </View>
      </View>
    </View>
  );
}

/** Смужка-попередження, коли пристрій не зміг зберегти записи чи фото (закінчилося місце) */
function SaveWarning() {
  const { saveError } = useStore();
  if (!saveError) return null;
  return (
    <View style={{ backgroundColor: '#B3261E', paddingVertical: 8, paddingHorizontal: 14 }} accessibilityRole="alert">
      <Text style={{ color: '#fff', fontSize: 13, lineHeight: 18, textAlign: 'center' }}>
        {saveError === 'photos'
          ? tr("Фото не зберігаються: на пристрої закінчилося місце. Тренування записуються як завжди. Видали кілька старих фото.")
          : tr("Записи не зберігаються: на пристрої закінчилося місце. Зроби запасну копію в налаштуваннях.")}
      </Text>
    </View>
  );
}

type SectionId = 'main' | 'calendar' | 'progress' | 'program' | 'athletes' | 'settings';
const sections: readonly (readonly [SectionId, string, IconName])[] = [
  ['main', tr("Головна"), 'home'],
  ['calendar', tr("Календар"), 'calendar'],
  ['progress', tr("Прогрес"), 'chart'],
  ['program', tr("Мої дні"), 'list'],
  ['athletes', tr("Тренер"), 'users'],
  ['settings', tr("Налаштування"), 'sliders'],
];

const tabLabels: Record<string, string> = { main: tr("Головна"), calendar: tr("Календар"), progress: tr("Прогрес"), program: tr("Мої дні"), athletes: tr("Тренер"), settings: tr("Ще") };

/** Нижнє меню на телефоні: видно лише на головних екранах */
function TabBar({ items, section, onGo }: { items: typeof sections; section: string; onGo: (id: SectionId) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabsWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
    <View style={styles.tabs}>
      {items.map(([id, , icon]) => {
        const on = section === id;
        return (
          <Tap key={id} onPress={() => onGo(id)} style={styles.tab} accessibilityRole="button" accessibilityLabel={tabLabels[id]} accessibilityState={{ selected: on }}>
            <View style={[styles.tabPill, on && { backgroundColor: colors.accent }]}>
              <Icon name={icon} size={20} color={on ? '#0B0B10' : colors.muted} />
            </View>
            <Text style={[styles.tabLabel, on && { color: colors.ink }]} numberOfLines={1}>{tabLabels[id]}</Text>
          </Tap>
        );
      })}
    </View>
    </View>
  );
}

/** Плавна поява екрана */
function Fade({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [v]);
  return (
    <Animated.View style={{ flex: 1, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

function renderRoute(
  r: Route,
  nav: Nav,
  go: (r: Route) => void,
  plan: { addToPlan: (date: string, id: string) => void; swapExercise: (date: string, oldId: string, newId: string) => void },
  clientName?: string,
) {
  const { push, back, replace, canBack } = nav;
  const openDay = (date: string) => push({ name: 'day', date });
  switch (r.name) {
    case 'main':
      return (
        <MainScreen
          onOpenDay={openDay}
          onSummary={(date) => push({ name: 'summary', date })}
          onSection={(s) => go({ name: s })}
          onOpenExercise={(id) => push({ name: 'exercise', exerciseId: id })}
          onCreateProgram={() => go({ name: 'program', create: true })}
          onCatalog={() => go({ name: 'program', catalog: true })}
        />
      );
    case 'calendar':
      return <CalendarScreen onBack={canBack ? back : undefined} onOpenDay={openDay} />;
    case 'progress':
      return <ProgressScreen onStart={() => openDay(toDateKey())} onBack={canBack ? back : undefined} onOpenExercise={(id) => push({ name: 'exercise', exerciseId: id })} onMonth={Platform.OS === 'web' ? () => push({ name: 'month' }) : undefined} onPhotos={() => push({ name: 'photos' })} />;
    case 'month':
      return <MonthScreen onBack={back} who={clientName} />;
    case 'photos':
      return <PhotosScreen onBack={back} />;
    case 'program':
      return <ProgramScreen onExercises={() => push({ name: 'catalog' })} key={r.create ? 'create' : r.catalog ? 'catalog' : 'program'} startCreate={!!r.create} startCatalog={!!r.catalog} onBack={canBack ? back : undefined} onOpenDay={openDay} onOpenExercise={(id) => push({ name: 'exercise', exerciseId: id })} />;
    case 'settings':
      return <SettingsScreen onBack={canBack ? back : undefined} onAccount={() => push({ name: 'account' })} onData={() => push({ name: 'data' })} onCatalog={() => push({ name: 'catalog' })} />;
    case 'catalog':
      return <CatalogScreen onBack={back} onOpen={(id) => push({ name: 'exercise', exerciseId: id })} />;
    case 'data':
      return <DataScreen onBack={back} />;
    case 'account':
      return <AccountScreen onBack={canBack ? back : undefined} onAthletes={() => go({ name: 'athletes' })} />;
    case 'athletes':
      return <CoachScreen onAccount={() => push({ name: 'account' })} />;
    case 'exercise':
      return <ExerciseScreen key={r.exerciseId} exerciseId={r.exerciseId} onBack={back} onOpenDay={openDay} />;
    case 'day':
      return (
        <WorkoutScreen
          key={r.date}
          date={r.date}
          onBack={back}
          onOpenExercise={(id) => push({ name: 'log', date: r.date, exerciseId: id })}
          onPick={() => push({ name: 'pick', date: r.date })}
          onPickRegion={(region) => push({ name: 'pick', date: r.date, region })}
          onSwap={(id) => push({ name: 'pick', date: r.date, swap: id })}
          onSummary={() => push({ name: 'summary', date: r.date })}
        />
      );
    case 'summary':
      return <SummaryScreen date={r.date} onBack={back} onDone={() => go({ name: 'main' })} />;
    case 'pick':
      return (
        <PickerScreen
          date={r.date}
          swapFor={r.swap}
          region={r.region}
          onBack={back}
          onOpen={(id) => {
            if (r.swap) plan.swapExercise(r.date, r.swap, id);
            else { markPicked(id); plan.addToPlan(r.date, id); }
            back();
          }}
        />
      );
    case 'log':
      return <LogScreen key={r.date + r.exerciseId} exerciseId={r.exerciseId} date={r.date} onBack={back} />;
  }
}

/** Тренер веде учня без акаунта: окремі записи учня, ті самі екрани */
function ClientWorkspace({ client, onExit }: { client: Client; onExit: () => void }) {
  const acc = useAccount();
  const { program } = useStore();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<Data | null>(null);
  const first = useRef(true);
  const accRef = useRef(acc);
  accRef.current = acc;
  const flush = () => {
    if (!pending.current) return;
    const d = pending.current;
    pending.current = null;
    void accRef.current.updateClient(client.id, { data: d });
  };
  const onChange = (d: Data) => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = d;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1200);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      flush();
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}>
      <BackGlow />
      <StoreProvider storageKey={`pidkhid:client:${client.id}`} initialData={client.data} onChange={onChange} parentProgram={program}>
        <Navigator client={{ id: client.id, name: client.name, avatar: client.avatar, onExit: () => { flush(); onExit(); } }} />
      </StoreProvider>
    </View>
  );
}

/** Раз на день повідомляє анонімну статистику, що застосунок відкрили */
function StatsPing() {
  const { ready, user } = useAccount();
  useEffect(() => { if (ready) pingOpen(!!user); }, [ready, user]);
  return null;
}

/** Якщо екран упав, людина бачить пояснення й кнопку, а не білий аркуш. Записи при цьому цілі */
class Crash extends React.Component<{ children: React.ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  componentDidCatch(e: unknown) { reportError(e); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#0C0A07', alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
        <Text style={{ color: '#F3EADB', fontSize: 20, fontWeight: '800', textAlign: 'center' }}>{tr("Щось пішло не так")}</Text>
        <Text style={{ color: '#B5A98F', fontSize: 15, lineHeight: 21, textAlign: 'center' }}>{tr("Твої записи на місці. Відкрий застосунок ще раз.")}</Text>
        <Text
          onPress={() => (Platform.OS === 'web' && typeof location !== 'undefined' ? location.reload() : this.setState({ err: false }))}
          accessibilityRole="button"
          style={{ color: '#0C0A07', backgroundColor: '#D8B25A', fontSize: 16, fontWeight: '800', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14, overflow: 'hidden' }}
        >{tr("Відкрити знову")}</Text>
      </View>
    );
  }
}

setupNotifications();

function Root() {
  const [client, setClient] = useState<Client | null>(null);
  const ctx = useMemo(() => ({ open: (c: Client) => setClient(c) }), []);
  return (
    <ClientModeCtx.Provider value={ctx}>
      <Crash><Navigator /></Crash>
      <ReminderLoop />
      <AuthOverlay />
      <ProHost />
      <StatsPing />
      {client ? <ClientWorkspace key={client.id} client={client} onExit={() => setClient(null)} /> : null}
    </ClientModeCtx.Provider>
  );
}

const GUEST_KEY = 'pidkhid:data:v1';

/**
 * Записи окремо для кожного акаунта на цьому пристрої: після виходу інша людина не побачить чужого,
 * а записи без акаунта переходять у перший акаунт, у який увійшли.
 */
function AccountStore({ children }: { children: React.ReactNode }) {
  const [key, setKey] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    let seq = 0;
    const apply = async (uid: string | null) => {
      const my = ++seq;
      const k = uid ? `pidkhid:data:u:${uid}` : GUEST_KEY;
      if (uid) {
        try {
          const has = await AsyncStorage.getItem(k);
          if (!has) {
            const guest = await AsyncStorage.getItem(GUEST_KEY);
            if (guest) {
              await AsyncStorage.setItem(k, guest);
              await AsyncStorage.removeItem(GUEST_KEY);
            }
          }
        } catch {
          // сховище недоступне: просто відкриваємо ключ акаунта
        }
      }
      if (alive && my === seq) setKey(k);
    };
    consumeAuthRedirect()
      .catch(() => null)
      .then(() => loadSession())
      .then((s) => apply(s?.user.id ?? null))
      .catch(() => apply(null));
    const off = onAuthChange((s) => void apply(s?.user.id ?? null));
    return () => {
      alive = false;
      off();
    };
  }, []);
  if (!key) return null;
  return <StoreProvider key={key} storageKey={key}>{children}</StoreProvider>;
}

export default function App() {
  const [fontsLoaded] = useFonts({ FiraSansCondensed_500Medium, FiraSansCondensed_600SemiBold, FiraSansCondensed_700Bold });
  const [displayReady, setDisplayReady] = React.useState(typeof document === 'undefined');
  const [kvReady, setKvReady] = React.useState(Platform.OS === 'web');
  const [langVer, setLangVer] = React.useState(0);
  React.useEffect(() => { void kvLoad().then(() => setKvReady(true)); return onPrefsChange(() => setLangVer((n) => n + 1)); }, []);
  React.useEffect(() => {
    loadDisplayFont().finally(() => setDisplayReady(true));
  }, []);

  return (
    <SafeAreaProvider>
      <AccountStore>
        <SyncProvider>
        <AccountProvider>
        <RestProvider>
          <View style={styles.root}>
            <BackGlow />
            <StatusBar style="light" />
            {fontsLoaded && displayReady && kvReady ? <Root key={langVer} /> : null}
          </View>
        </RestProvider>
        </AccountProvider>
        </SyncProvider>
      </AccountStore>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    width: '100%',
  },
  wide: { flex: 1 },
  topbar: { height: 84, flexDirection: 'row', alignItems: 'center', gap: 24, paddingHorizontal: 28 },
  navPill: {
    flexDirection: 'row', gap: 2, padding: 5, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: colors.hair,
  },
  topBrand: { flexDirection: 'row', alignItems: 'center', gap: 11, width: 170 },
  topNav: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  topItem: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 40, paddingHorizontal: 16, borderRadius: 20 },
  topItemOn: { backgroundColor: colors.accent },
  topHint: { color: colors.faint, fontSize: 12, fontWeight: '600', width: 160, textAlign: 'right' },
  side: { width: 256, paddingTop: 26, paddingHorizontal: 14, backgroundColor: 'rgba(7,7,11,0.55)', borderRightWidth: 1, borderRightColor: colors.hair, gap: 4 },
  sideBrand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, marginBottom: 26 },
  exit: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surfaceHi },
  exitText: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  clientName: { color: colors.ink, fontFamily: fonts.display, fontSize: 17, letterSpacing: -0.4, flexShrink: 1 },
  clientBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 8 },
  sideIcon: { width: 36, height: 36, borderRadius: 10 },
  wordmark: { height: 26, width: 114, resizeMode: 'contain' },
  sideTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, letterSpacing: -1, lineHeight: 28 },
  sideSub: { color: colors.faint, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: 13, height: 48, paddingHorizontal: 14, borderRadius: 14, overflow: 'hidden' },
  sideBar: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 2, backgroundColor: colors.accent },
  tabsWrap: { paddingHorizontal: 12, paddingTop: 6 },
  tabs: {
    flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 4, borderRadius: 30,
    backgroundColor: 'rgba(28,28,34,0.94)', borderWidth: 1, borderColor: colors.hair,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 8 },
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabPill: { width: 46, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { color: colors.faint, fontSize: 10, fontWeight: '700', marginTop: 2 },
  sideItemOn: { backgroundColor: colors.surface },
  sideLabel: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  sideHint: { color: colors.faint, fontSize: 12, lineHeight: 18, paddingHorizontal: 12, marginTop: 'auto', marginBottom: 18 },
  main: { flex: 1, minWidth: 0, alignItems: 'center' },
  mainInner: { flex: 1, width: '100%', maxWidth: 860, paddingTop: 8 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 48 },
  emptyTitle: { color: colors.ink, fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8 },
  emptyText: { color: colors.muted, fontSize: 16, lineHeight: 24, marginTop: 10, maxWidth: 460 },
});

