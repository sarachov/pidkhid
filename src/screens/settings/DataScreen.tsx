import { isNative, pickTextFile } from '../../native';
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { useStore } from '../../store';
import { useSync } from '../../sync';
import { useAccount } from '../../cloud/account';
import { alpha, colors } from '../../theme';
import { locale, tr } from '../../i18n';
import { fmtCopyDate, Said, useBackup } from './backup';
import { Btn, Group, p, Pill, Row, Sheet, SURFACE, SURFACE_HI, useWide } from './parts';

/** Дані: копія, експорт, відновлення, старий GitHub і стирання */
export function DataScreen({ onBack }: { onBack: () => void }) {
  const acc = useAccount();
  const { importJson, resetAll, workouts, sessions } = useStore();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const backup = useBackup();
  const sync = useSync();
  const [msg, setMsg] = useState<Said | null>(null);
  const [pasted, setPasted] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [confirmImport, setConfirmImport] = useState<string | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);
  const [savedBeforeErase, setSavedBeforeErase] = useState(false);
  const demo = process.env.EXPO_PUBLIC_DEMO === '1';
  const web = Platform.OS === 'web';

  const say = (m: Said) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 4000);
  };

  const pickFile = () => {
    if (isNative) {
      void pickTextFile().then((txt) => { if (txt !== null) setConfirmImport(txt); });
      return;
    }
    if (!web) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        setConfirmImport(await f.text());
      } catch {
        say({ text: tr("Не вдалося прочитати файл."), ok: false });
      }
    };
    input.click();
  };

  const doImport = () => {
    if (confirmImport === null) return;
    const ok = importJson(confirmImport);
    setConfirmImport(null);
    setPasted('');
    setPasteOpen(false);
    say({ text: ok ? tr("Записи відновлено з копії.") : tr("Цей файл не схожий на копію Virtus."), ok });
  };

  const st0 = sync.status;
  const syncText =
    st0.state === 'syncing' ? tr("Синхронізую…")
    : st0.state === 'ok' ? tr("Усе збережено на GitHub о {0}", new Date(st0.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }))
    : st0.state === 'error' ? st0.message
    : tr("Підключено. Чекаю першої синхронізації.");

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: wide ? 30 : 12, paddingBottom: insets.bottom + 48, paddingHorizontal: wide ? 28 : 16, width: '100%', maxWidth: 720, alignSelf: 'center' }}
      >
        <Tap onPress={onBack} hitSlop={10} style={d.back} accessibilityRole="button" accessibilityLabel={tr("Назад")}>
          <Icon name="left" size={18} color={colors.ink} />
          <Text style={d.backText}>{tr("Налаштування")}</Text>
        </Tap>
        <Text style={[d.h1, wide && { fontSize: 38, lineHeight: 44 }]} accessibilityRole="header">{tr("Дані й копії")}</Text>
        <Text style={d.sub}>{tr("{0} тренувань, {1} записів вправ", workouts.length, sessions.length)}</Text>

        <View style={d.status}>
          <View style={d.statusTop}>
            <View style={[d.statusIcon, backup.lastAt ? { backgroundColor: alpha(colors.accent, 0.18) } : null]}>
              <Icon name={backup.lastAt ? 'check' : 'download'} size={18} color={backup.lastAt ? colors.accent : colors.muted} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={d.statusTitle}>
                {backup.lastAt ? tr("Остання копія: {0}", fmtCopyDate(backup.lastAt)) : tr("Копії з цього пристрою ще не було")}
              </Text>
              <Text style={d.statusText}>
                {acc.user
                  ? tr("Записи вже зберігаються на сервері. Файл копії — запасний варіант про всяк випадок.")
                  : tr("Без акаунта записи лежать лише на цьому пристрої. Раз на кілька тижнів зберігай копію, щоб нічого не втратити.")}
              </Text>
            </View>
          </View>
          <Btn icon="download" label={tr("Зберегти копію")} onPress={async () => say(await backup.saveFile())} style={{ marginTop: 16, height: 52 }} />
          {msg ? (
            <View style={d.msg} accessibilityLiveRegion="polite">
              <Icon name={msg.ok ? 'check' : 'x'} size={16} color={msg.ok ? colors.up : colors.down} />
              <Text style={[d.msgText, { color: msg.ok ? colors.up : colors.down }]}>{msg.text}</Text>
            </View>
          ) : null}
        </View>

        <Group title={tr("Експорт")}>
          {web || isNative ? (
            <Row icon="list" label={tr("Таблиця для Excel")} hint={tr("Усі підходи одним файлом .csv")} control={<Pill icon="download" label={tr("Завантажити")} onPress={async () => say(await backup.saveCsv())} />} wrap={false} />
          ) : null}
          <Row icon="copy" label={tr("Скопіювати текстом")} hint={tr("Щоб переслати собі")} control={<Pill icon="copy" label={tr("Скопіювати")} onPress={async () => say(await backup.copyText())} />} />
        </Group>

        <Group title={tr("Відновлення")} hint={tr("Теперішні записи буде замінено")}>
          {confirmImport !== null ? (
            <View style={{ padding: 16 }}>
              <Text style={p.body}>{tr("Усі теперішні записи буде замінено даними з копії. Продовжити?")}</Text>
              <View style={d.btns}>
                <Btn kind="danger" label={tr("Замінити записи")} onPress={doImport} style={d.btn} />
                <Btn kind="ghost" label={tr("Скасувати")} onPress={() => setConfirmImport(null)} style={d.btn} />
              </View>
            </View>
          ) : null}
          {confirmImport === null && (web || isNative) ? (
            <Row icon="upload" label={tr("Вибрати файл копії")} hint={tr("Файл virtus-….json")} control={<Pill icon="upload" label={tr("Вибрати")} onPress={pickFile} />} />
          ) : null}
          {confirmImport === null ? (
            <Row
              icon="note"
              label={tr("Вставити текст копії")}
              control={<Pill label={pasteOpen ? tr("Сховати") : tr("Вставити")} onPress={() => setPasteOpen((x) => !x)} />}
              below={pasteOpen ? (
                <>
                  <TextInput
                    value={pasted}
                    onChangeText={setPasted}
                    placeholder={tr("Встав сюди текст копії")}
                    placeholderTextColor={colors.faint}
                    multiline
                    style={d.paste}
                    accessibilityLabel={tr("Текст копії")}
                  />
                  <Btn kind="ghost" label={tr("Відновити з тексту")} onPress={() => setConfirmImport(pasted)} disabled={!pasted.trim()} style={{ marginTop: 10, height: 48 }} />
                </>
              ) : null}
            />
          ) : null}
        </Group>

        {sync.connected ? (
          <Group title={tr("Синхронізація з GitHub")} hint={tr("увімкнено")}>
            <View style={{ padding: 16 }}>
              <Text style={p.body}>{tr("Репозиторій:")}{' '}{sync.repo}</Text>
              <View style={d.msg}>
                <Icon name={st0.state === 'error' ? 'x' : 'check'} size={16} color={st0.state === 'error' ? colors.down : colors.up} />
                <Text style={[d.msgText, { color: st0.state === 'error' ? colors.down : colors.up }]}>{syncText}</Text>
              </View>
              <View style={d.btns}>
                <Btn kind="ghost" icon="repeat" label={tr("Синхронізувати зараз")} onPress={() => void sync.syncNow()} style={d.btn} />
                <Btn kind="ghost" label={tr("Відключити")} onPress={sync.disconnect} style={d.btn} />
              </View>
            </View>
          </Group>
        ) : null}

        {!demo ? (
          <Group title={tr("Небезпечна зона")} danger>
            <Row
              icon="trash"
              danger
              label={tr("Стерти всі записи")}
              hint={tr("Тренування, вправи й вага тіла на цьому пристрої")}
              control={<Pill danger label={tr("Стерти")} onPress={() => { setSavedBeforeErase(false); setConfirmErase(true); }} />}
            />
          </Group>
        ) : null}
      </ScrollView>

      {confirmErase ? (
        <Sheet title={tr("Стерти всі записи?")} onClose={() => setConfirmErase(false)}>
          <Text style={p.body}>{tr("Зникнуть усі тренування, вправи й вага тіла. Повернути їх можна буде тільки з копії.")}</Text>
          <Btn
            kind="ghost"
            icon={savedBeforeErase ? 'check' : 'download'}
            label={savedBeforeErase ? tr("Копію збережено") : tr("Спершу зберегти копію")}
            onPress={async () => { const r = await backup.saveFile(); setSavedBeforeErase(r.ok); }}
            style={{ marginTop: 16, height: 50 }}
          />
          <View style={d.btns}>
            <Btn kind="ghost" label={tr("Скасувати")} onPress={() => setConfirmErase(false)} style={d.btn} />
            <Btn kind="danger" label={tr("Стерти все")} onPress={() => { resetAll(); setConfirmErase(false); say({ text: tr("Усе стерто."), ok: true }); }} style={d.btn} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

const d = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', height: 36, marginBottom: 6 },
  backText: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  h1: { color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.8 },
  sub: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  status: { marginTop: 20, padding: 16, borderRadius: 22, backgroundColor: SURFACE, borderWidth: 1, borderColor: alpha(colors.accent, 0.45) },
  statusTop: { flexDirection: 'row', gap: 12 },
  statusIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: SURFACE_HI, alignItems: 'center', justifyContent: 'center' },
  statusTitle: { color: colors.ink, fontSize: 16, lineHeight: 22, fontWeight: '800' },
  statusText: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 3 },
  msg: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  msgText: { fontSize: 14, fontWeight: '600', flex: 1 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  btn: { flexGrow: 1, flexBasis: 150, height: 50 },
  paste: { minHeight: 80, maxHeight: 160, borderRadius: 12, backgroundColor: SURFACE_HI, color: colors.ink, padding: 12, fontSize: 13, textAlignVertical: 'top' },
});
