// Групи налаштувань: кожна міняє те, що вже працює в застосунку
import React, { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { useAccount } from '../../cloud/account';
import { APP_VERSION, FEEDBACK_EMAIL, PRIVACY_URL } from '../../cloud/config';
import { dayFull, dayMini, dayTag, dayTemplates } from '../../data/templates';
import { notify, reminderText } from '../../reminder';
import { useStore } from '../../store';
import { alpha, colors } from '../../theme';
import { BRAND } from '../../components/Glow';
import { Tap } from '../../components/ui';
import { Flag } from '../../components/Flag';
import { fmtW, fromL, fromW, getStepKg, isIn, isLb, LANGS, lUnit, num, prefs, setPrefs, toL, toWd, tr, wUnit } from '../../i18n';
import type { LengthUnit, WeightUnit } from '../../i18n';
import { ALL_PLATES, fmtClock, parseNum } from '../../utils';
import { fmtCopyDate, Said, useBackup } from './backup';
import { setStatsOff, statsOff } from '../../stats';
import { Group, p, Pill, Row, Seg, Sheet, Stepper, SURFACE_HI, SwitchRow } from './parts';
import { replayWelcome } from '../../components/Welcome';

export type GroupKey = 'train' | 'load' | 'goals' | 'units' | 'data' | 'about';
export const GROUPS: { key: GroupKey; title: string; icon: React.ComponentProps<typeof Icon>['name'] }[] = [
  { key: 'train', title: "Тренування", icon: 'timer' },
  { key: 'load', title: "Вага й снаряди", icon: 'dumbbell' },
  { key: 'goals', title: "Цілі й нагадування", icon: 'flame' },
  { key: 'units', title: "Мова й одиниці", icon: 'note' },
  { key: 'data', title: "Дані й копії", icon: 'download' },
  { key: 'about', title: "Про Virtus", icon: 'star' },
];

type G = { onLayout: (y: number) => void };
const REST_MIN = 30;
const REST_MAX = 300;
const REST_STEP = 15;

export function TrainGroup({ onLayout }: G) {
  const { settings, setSettings } = useStore();
  const rest = settings.restSec;
  return (
    <Group title={tr("Тренування")} hint={tr("Таймер і екран під час підходів")} onLayout={onLayout}>
      <Row
        icon="timer"
        label={tr("Відпочинок між підходами")}
        hint={tr("Типовий час. Для окремої вправи міняється в ній")}
        control={
          <Stepper
            label={tr("Відпочинок між підходами")}
            text={fmtClock(rest)}
            canDec={rest > REST_MIN}
            canInc={rest < REST_MAX}
            onDec={() => setSettings({ restSec: Math.max(REST_MIN, Math.ceil(rest / REST_STEP) * REST_STEP - REST_STEP) })}
            onInc={() => setSettings({ restSec: Math.min(REST_MAX, Math.floor(rest / REST_STEP) * REST_STEP + REST_STEP) })}
          />
        }
      />
      <SwitchRow icon="repeat" label={tr("Запускати таймер після підходу")} hint={tr("Стартує, щойно відмічаєш підхід")} on={settings.autoRest !== false} onChange={(v) => setSettings({ autoRest: v })} />
      <SwitchRow icon="zap" label={tr("Звук і вібрація в кінці відпочинку")} on={settings.restSound !== false} onChange={(v) => setSettings({ restSound: v })} />
      <SwitchRow icon="star" label={tr("Не гасити екран")} hint={tr("Поки тренування триває")} on={settings.keepAwake !== false} onChange={(v) => setSettings({ keepAwake: v })} />
    </Group>
  );
}

export function LoadGroup({ onLayout, onCatalog }: G & { onCatalog: () => void }) {
  const { settings, setSettings, bodyweight, exercises } = useStore();
  const steps = isLb() ? [2.5, 5, 10] : [1.25, 2.5, 5];
  const rawStep = Math.round(toWd(getStepKg()) * 4) / 4;
  // після перемикання кг ↔ фунти підсвічуємо найближчий крок зі списку
  const curStep = steps.reduce((m, x) => (Math.abs(x - rawStep) < Math.abs(m - rawStep) ? x : m), steps[0]);
  const [h, setH] = useState(settings.heightCm ? num(toL(settings.heightCm)) : '');
  const saveH = (t: string) => {
    setH(t);
    const v = parseNum(t);
    if (v === null || t.trim() === '') return setSettings({ heightCm: null });
    const cm = fromL(v);
    if (cm > 80 && cm < 260) setSettings({ heightCm: Math.round(cm * 10) / 10 });
  };
  const bw = bodyweight[0]?.kg;
  const bmi = bw && settings.heightCm ? bw / Math.pow(settings.heightCm / 100, 2) : null;
  return (
    <Group title={tr("Вага й снаряди")} hint={tr("Підказки ваги й рівні сили")} onLayout={onLayout}>
      <Row
        icon="up"
        label={tr("Крок ваги")}
        hint={tr("На скільки радити додати, коли підходи даються легко")}
        wrap
        control={<Seg label={tr("Крок ваги")} items={steps.map((x) => ({ key: x, label: `${num(x)} ${wUnit()}` }))} value={curStep} onPick={(x) => setSettings({ stepKg: fromW(x) })} />}
      />
      {isLb() ? null : (<>
      <Row
        icon="dumbbell"
        label={tr("Вага грифа")}
        hint={tr("Для підказки, які млинці вішати")}
        wrap
        control={<Seg label={tr("Вага грифа")} items={[10, 15, 20].map((x) => ({ key: x, label: `${fmtW(x)} ${wUnit()}` }))} value={settings.barKg ?? 20} onPick={(x) => setSettings({ barKg: x })} />}
      />
      <Row
        icon="layers"
        label={tr("Млинці в залі")}
        hint={tr("Підказка рахує лише з тих, що позначені")}
        below={
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ALL_PLATES.map((x) => {
              const have = settings.plates && settings.plates.length ? settings.plates : ALL_PLATES;
              const on = have.includes(x);
              return (
                <Tap
                  key={x}
                  onPress={() => { const next = on ? have.filter((y) => y !== x) : [...have, x]; if (next.length) setSettings({ plates: next }); }}
                  style={{ minWidth: 56, height: 40, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: on ? BRAND[1] : colors.hair, backgroundColor: on ? alpha(BRAND[1], 0.16) : 'transparent' }}
                  accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${fmtW(x)} ${wUnit()}`}
                >
                  <Text style={{ fontSize: 14, fontWeight: '800', color: on ? BRAND[1] : colors.muted }}>{fmtW(x)}</Text>
                </Tap>
              );
            })}
          </View>
        }
      />
      </>)}
      <Row
        icon="users"
        label={tr("Норми сили")}
        hint={tr("Для рівнів сили в «Прогресі»")}
        control={<Seg label={tr("Норми сили")} items={[{ key: 'm' as const, label: tr("Чоловічі") }, { key: 'f' as const, label: tr("Жіночі") }]} value={settings.sex ?? 'm'} onPick={(x) => setSettings({ sex: x })} />}
      />
      <Row
        icon="user"
        label={tr("Зріст")}
        hint={bmi
          ? tr("Індекс маси тіла {0} за останньою вагою {1} {2}", num(Math.round(bmi * 10) / 10), fmtW(bw!), wUnit())
          : tr("Разом з вагою тіла покаже індекс маси тіла")}
        control={
          <View style={g.field}>
            <TextInput
              value={h}
              onChangeText={saveH}
              placeholder={isIn() ? '70' : '180'}
              placeholderTextColor={colors.faint}
              keyboardType="decimal-pad"
              style={g.input}
              accessibilityLabel={tr("Зріст")}
            />
            <Text style={g.unit}>{lUnit()}</Text>
          </View>
        }
      />
      <Row icon="list" label={tr("Каталог вправ")} value={String(exercises.length)} onPress={onCatalog} go />
    </Group>
  );
}

export function GoalsGroup({ onLayout }: G) {
  const { settings, setSettings } = useStore();
  const [note, setNote] = useState<Said | null>(null);
  const goal = settings.weeklyGoal;
  const hour = settings.remindHour ?? 18;
  const after = settings.remindAfter ?? 2;
  const test = async () => {
    const t = dayTemplates[1] ?? dayTemplates[0];
    const x = reminderText(dayFull(t), 3);
    const r = await notify(x.title, x.body);
    setNote(r === 'ok' ? { text: tr("Пробне сповіщення надіслано."), ok: true } : { text: r === 'denied' ? tr("Сповіщення заборонені в налаштуваннях системи.") : tr("Тут системні сповіщення недоступні."), ok: false });
  };
  return (
    <Group title={tr("Цілі й нагадування")} hint={tr("Ритм тижня")} onLayout={onLayout}>
      <Row
        icon="flame"
        label={tr("Тренувань на тиждень")}
        hint={tr("Ціль для тижня на головній і в прогресі")}
        control={
          <Stepper label={tr("Тренувань на тиждень")} text={String(goal)} canDec={goal > 1} canInc={goal < 7} onDec={() => setSettings({ weeklyGoal: Math.max(1, goal - 1) })} onInc={() => setSettings({ weeklyGoal: Math.min(7, goal + 1) })} />
        }
      />
      <SwitchRow
        icon="message"
        label={tr("Нагадувати про тренування")}
        hint={tr("Якщо пауза затяглась, Virtus нагадає, який день наступний")}
        on={!!settings.remind}
        onChange={async (v) => {
          setSettings({ remind: v });
          setNote(null);
          if (!v) return;
          const r = await notify(tr("Нагадування увімкнено"), tr("Нагадаю, коли пора на тренування."));
          if (r !== 'ok') setNote({ text: r === 'denied' ? tr("Сповіщення заборонені в налаштуваннях системи. Картка на головній однаково показуватиметься.") : tr("Тут системні сповіщення недоступні. Картка на головній однаково показуватиметься."), ok: false });
        }}
      />
      {settings.remind ? (
        <Row
          icon="timer"
          label={tr("О котрій")}
          control={<Stepper label={tr("О котрій")} text={`${hour}:00`} onDec={() => setSettings({ remindHour: (hour + 23) % 24 })} onInc={() => setSettings({ remindHour: (hour + 1) % 24 })} />}
        />
      ) : null}
      {settings.remind ? (
        <Row
          icon="calendar"
          label={tr("Після скількох днів без тренування")}
          control={<Stepper label={tr("Після скількох днів без тренування")} text={String(after)} canDec={after > 1} canInc={after < 7} onDec={() => setSettings({ remindAfter: Math.max(1, after - 1) })} onInc={() => setSettings({ remindAfter: Math.min(7, after + 1) })} />}
        />
      ) : null}
      {settings.remind ? (
        <Row
          icon="send"
          label={tr("Пробне сповіщення")}
          hint={note ? null : tr("Покаже, як виглядатиме нагадування")}
          control={<Pill label={tr("Надіслати")} onPress={() => void test()} />}
          below={note ? <Text style={[g.note, { color: note.ok ? colors.up : colors.muted }]}>{note.text}</Text> : null}
        />
      ) : null}
      {!settings.remind && note ? <View style={{ padding: 14 }}><Text style={[g.note, { color: colors.muted }]}>{note.text}</Text></View> : null}
    </Group>
  );
}


const LANG_UK: Record<string, string> = { uk: 'Українська', en: 'Англійська', es: 'Іспанська', de: 'Німецька', pl: 'Польська', fr: 'Французька', pt: 'Португальська' };
/** Назва мови для того, хто читає: українською або англійською */
const hintOf = (l: { key: string; hint: string }) => (prefs.lang === 'uk' ? LANG_UK[l.key] : l.hint);

export function UnitsGroup({ onLayout }: G) {
  const [langOpen, setLangOpen] = useState(false);
  return (
    <Group title={tr("Мова й одиниці")} hint={tr("Перемикати можна будь-коли, записи не зміняться")} onLayout={onLayout}>
      <Row
        icon="note"
        label={tr("Мова")}
        onPress={() => setLangOpen(true)}
        role="link"
        control={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Flag lang={prefs.lang} size={24} />
            <Text style={{ color: colors.ink, fontSize: 15, fontWeight: '700' }}>{LANGS.find((l) => l.key === prefs.lang)?.label}</Text>
            <Icon name="right" size={16} color={colors.faint} />
          </View>
        }
      />
      {langOpen ? (
        <Sheet title={tr("Мова")} onClose={() => setLangOpen(false)}>
          <View accessibilityRole="radiogroup" accessibilityLabel={tr("Мова")}>
            {LANGS.map((l, i) => {
              const on = l.key === prefs.lang;
              return (
                <Tap key={l.key} onPress={() => { setLangOpen(false); if (!on) setPrefs({ lang: l.key }); }} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={`${l.label} (${l.hint})`}
                  style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 6 }, i ? p.line : null]}>
                  <Flag lang={l.key} size={38} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: colors.ink, fontSize: 17, fontWeight: '800' }}>{l.label}</Text>
                    {hintOf(l) !== l.label ? <Text style={{ color: colors.muted, fontSize: 13, marginTop: 1 }}>{hintOf(l)}</Text> : null}
                  </View>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    {on ? <Icon name="check" size={14} color={colors.onAccent} stroke={3} /> : null}
                  </View>
                </Tap>
              );
            })}
          </View>
        </Sheet>
      ) : null}
      <Row
        icon="scale"
        label={tr("Вага")}
        control={<Seg label={tr("Вага")} items={[{ key: 'kg' as WeightUnit, label: tr("Кілограми") }, { key: 'lb' as WeightUnit, label: tr("Фунти") }]} value={prefs.weight} onPick={(x) => setPrefs({ weight: x })} />}
      />
      <Row
        icon="layers"
        label={tr("Довжина")}
        control={<Seg label={tr("Довжина")} items={[{ key: 'cm' as LengthUnit, label: tr("Сантиметри") }, { key: 'in' as LengthUnit, label: tr("Дюйми") }]} value={prefs.length} onPick={(x) => setPrefs({ length: x })} />}
      />
    </Group>
  );
}

export function DataGroup({ onLayout, onData }: G & { onData: () => void }) {
  const backup = useBackup();
  const [msg, setMsg] = useState<Said | null>(null);
  const save = async () => {
    const r = await backup.saveFile();
    setMsg(r);
    setTimeout(() => setMsg(null), 4000);
  };
  return (
    <Group title={tr("Дані й копії")} hint={tr("Твої записи належать тобі")} onLayout={onLayout}>
      <Row
        icon="download"
        label={tr("Зберегти копію")}
        hint={backup.lastAt ? tr("Остання копія: {0}", fmtCopyDate(backup.lastAt)) : tr("Копії з цього пристрою ще не було")}
        control={<Pill icon="download" label={tr("Зберегти")} onPress={() => void save()} />}
        below={msg ? <Text style={[g.note, { color: msg.ok ? colors.up : colors.down }]}>{msg.text}</Text> : null}
      />
      <Row icon="copy" label={tr("Усі дії з даними")} hint={Platform.OS === 'web' ? tr("Таблиця для Excel, відновлення, стирання") : tr("Відновлення, стирання")} onPress={onData} go />
    </Group>
  );
}

const CREDITS: { what: string; who: string; url: string }[] = [
  { what: "Анімації вправ", who: '© Gym visual', url: 'https://gymvisual.com/' },
  { what: "Малюнки аватарів", who: 'game-icons.net, CC BY 3.0', url: 'https://game-icons.net/' },
  { what: "Мармурові голови", who: 'Cleveland Museum of Art, Open Access', url: 'https://www.clevelandart.org/open-access' },
];

export function AboutGroup({ onLayout }: G) {
  const acc = useAccount();
  const [credits, setCredits] = useState(false);
  const [stats, setStats] = useState(true);
  useEffect(() => { statsOff().then((off) => setStats(!off)).catch(() => {}); }, []);
  return (
    <>
      <Group title={tr("Про Virtus")} hint={tr("Версія {0}", APP_VERSION)} onLayout={onLayout}>
        <Row icon="repeat" label={tr("Показати вступ ще раз")} hint={tr("Мова, вибір програми, перші кроки")} onPress={replayWelcome} go />
        <Row icon="send" label={tr("Написати розробнику")} hint={tr("Помилка, ідея чи питання")} onPress={() => void writeToDev(acc.user?.email ?? null)} go />
        <Row icon="check" label={tr("Політика конфіденційності")} onPress={() => void Linking.openURL(PRIVACY_URL)} go role="link" />
        <SwitchRow icon="chart" label={tr("Анонімна статистика")} hint={tr("Лише лічильник: відкрив застосунок, закінчив тренування. Без імен і записів")} on={stats} onChange={(v) => { setStats(v); void setStatsOff(!v); }} />
        <Row icon="star" label={tr("Подяки й ліцензії")} hint={tr("Анімації вправ, малюнки аватарів")} onPress={() => setCredits(true)} go />
      </Group>
      {credits ? (
        <Sheet title={tr("Подяки й ліцензії")} onClose={() => setCredits(false)}>
          {CREDITS.map((x, i) => (
            <View key={x.url} style={[g.credit, i ? p.line : null]}>
              <Text style={g.creditWhat}>{tr(x.what)}</Text>
              <Text style={g.creditWho} onPress={() => void Linking.openURL(x.url)} accessibilityRole="link">{x.who}</Text>
            </View>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}

/** Лист розробнику: відкриває пошту з темою і технічними подробицями */
async function writeToDev(email: string | null) {
  const nav: any = (globalThis as any).navigator ?? {};
  const scr: any = (globalThis as any).screen ?? {};
  const standalone = (globalThis as any).matchMedia?.('(display-mode: standalone)')?.matches || nav.standalone;
  const info = [
    `Virtus ${APP_VERSION} · ${Platform.OS}${standalone ? ' · app' : ''}`,
    `${nav.userAgent ?? ''}`,
    `screen ${scr.width ?? '?'}×${scr.height ?? '?'} · ${prefs.lang} · ${prefs.weight} · ${prefs.length}`,
    email ? `account: ${email}` : 'no account',
  ].join('\n');
  const subject = tr("Virtus: відгук");
  const body = `${tr("Що сталося або що хочеш запропонувати:")}\n\n\n\n${tr("Як повторити (якщо це помилка):")}\n1.\n2.\n\n— — —\n${info}`;
  const url = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  try {
    await Linking.openURL(url);
  } catch {
    try { await nav.clipboard?.writeText(FEEDBACK_EMAIL); } catch { /* нема буфера */ }
  }
}

const g = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { width: 84, height: 42, borderRadius: 13, backgroundColor: SURFACE_HI, borderWidth: 1, borderColor: colors.hair, color: colors.ink, paddingHorizontal: 12, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  unit: { color: colors.muted, fontSize: 14, fontWeight: '700', minWidth: 22 },
  note: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  credit: { paddingVertical: 14 },
  creditWhat: { color: colors.muted, fontSize: 12.5, lineHeight: 17 },
  creditWho: { color: colors.ink, fontSize: 15, lineHeight: 21, fontWeight: '700', marginTop: 2, textDecorationLine: 'underline' },
});
