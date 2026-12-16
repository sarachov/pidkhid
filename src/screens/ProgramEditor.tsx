import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAccount } from '../cloud/account';
import { ExerciseArt, ExerciseHowTo, ExerciseMuscles, ExerciseThumb } from '../components/ExerciseArt';
import { TargetEdit } from '../components/TargetEdit';
import { Icon } from '../components/Icon';
import { Button, Card, Tap } from '../components/ui';
import { Exercise, presetExercises } from '../data/exercises';
import { DayTemplate, defaultTemplates, programColors } from '../data/templates';
import { colors, fonts, GroupId, groupById, groups } from '../theme';
import { tr } from '../i18n';

const clone = (d: DayTemplate[]): DayTemplate[] => JSON.parse(JSON.stringify(d));

/** Тренер складає дні тренувань для учня; учень бачить їх у своєму застосунку після синхронізації */
export function ProgramEditor({
  athleteId,
  customExercises,
  self,
}: {
  athleteId?: string;
  customExercises: Exercise[];
  /** Редагує власну програму (зберігається в записах і синхронізується), а не програму учня */
  self?: {
    program: DayTemplate[] | null;
    name: string | null;
    setProgram: (p: DayTemplate[] | null, name?: string | null) => void;
    addExercise: (name: string, group: GroupId) => Exercise;
    /** Почати з чистого аркуша, а не з поточних днів */
    blank?: boolean;
    onSaved?: () => void;
  };
}) {
  const acc = useAccount();
  const [days, setDays] = useState<DayTemplate[] | null>(null);
  const [isCustom, setIsCustom] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [adding, setAdding] = useState<{ day: number; block: number } | null>(null);
  const [q, setQ] = useState('');
  const [peek, setPeek] = useState<string | null>(null);
  const [progName, setProgName] = useState(self?.blank ? '' : self?.name ?? '');
  const [newGroup, setNewGroup] = useState<GroupId | null>(null);
  const [made, setMade] = useState<Exercise[]>([]);

  const all = useMemo(() => [...presetExercises, ...customExercises, ...made], [customExercises, made]);
  const byId = (id: string) => all.find((e) => e.id === id);

  useEffect(() => {
    if (self) {
      if (self.blank) {
        setDays([{ id: 'u' + Date.now().toString(36), short: tr("День {0}", 1), name: '', color: programColors[0], blocks: [{ title: '', ids: [] }] }]);
        setIsCustom(false);
        setDirty(true);
        return;
      }
      setDays(clone(self.program ?? defaultTemplates));
      setIsCustom(!!self.program);
      return;
    }
    let alive = true;
    acc
      .getProgram(athleteId!)
      .then((p) => {
        if (!alive) return;
        setDays(clone(p ?? defaultTemplates));
        setIsCustom(!!p);
      })
      .catch(() => alive && setMsg({ text: tr("Не вдалося завантажити програму.") }));
    return () => {
      alive = false;
    };
  }, [athleteId, acc.getProgram]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!days) return msg ? <Text style={st.err}>{msg.text}</Text> : <ActivityIndicator color={colors.muted} style={{ marginTop: 30 }} />;

  const edit = (f: (d: DayTemplate[]) => void) => {
    const next = clone(days);
    f(next);
    setDays(next);
    setDirty(true);
    setMsg(null);
  };

  const results =
    adding && q.trim().length >= 2
      ? all.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8)
      : [];

  const save = async () => {
    // назви днів за порядком; порожні блоки прибираємо
    const clean = days.map((d, i) => ({
      ...d,
      short: tr("День {0}", i + 1),
      name: d.name.trim() || tr("День {0}", i + 1),
      blocks: d.blocks.filter((b) => b.ids.length > 0).map((b) => ({ ...b, title: b.title.trim() || tr("Вправи") })),
    }));
    if (self) {
      const filled = clean.filter((d) => d.blocks.length > 0);
      if (!filled.length) {
        setMsg({ text: tr("Додай хоча б одну вправу в будь-який день.") });
        return;
      }
      self.setProgram(filled, progName.trim() || null);
      setDays(clone(filled));
      setDirty(false);
      setIsCustom(true);
      setMsg({ text: tr("Збережено. Нові дні вже в списку."), ok: true });
      self.onSaved?.();
      return;
    }
    setBusy(true);
    const e = await acc.saveProgram(athleteId!, clean);
    setBusy(false);
    if (e) setMsg({ text: e });
    else {
      setDays(clone(clean));
      setDirty(false);
      setIsCustom(true);
      setMsg({ text: tr("Програму збережено. Учень побачить її після синхронізації."), ok: true });
    }
  };

  const reset = async () => {
    if (self) {
      self.setProgram(null, null);
      setProgName('');
      setDays(clone(defaultTemplates));
      setDirty(false);
      setIsCustom(false);
      setMsg({ text: tr("Повернено стандартні дні."), ok: true });
      return;
    }
    setBusy(true);
    const e = await acc.saveProgram(athleteId!, null);
    setBusy(false);
    if (e) setMsg({ text: e });
    else {
      setDays(clone(defaultTemplates));
      setDirty(false);
      setIsCustom(false);
      setMsg({ text: tr("Повернено стандартну програму."), ok: true });
    }
  };

  const newId = () => {
    if (self) return 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
    let n = days.length + 1;
    while (days.some((d) => d.id === `d${n}`)) n++;
    return `d${n}`;
  };

  /** Своя вправа: створюємо в записах людини і одразу кладемо в блок */
  const createExercise = (di: number, bi: number) => {
    if (!self || !newGroup || q.trim().length < 2) return;
    const ex = self.addExercise(q.trim(), newGroup);
    setMade((m) => [...m, ex]);
    edit((x) => { x[di].blocks[bi].ids.push(ex.id); });
    setQ('');
    setNewGroup(null);
  };

  return (
    <View style={{ gap: 12, marginTop: 16 }}>
      <Text style={st.p}>
        {self
          ? tr("Додай, прибери або перейменуй дні й вправи в них. Збережені зміни одразу з’являться в списку днів.")
          : isCustom ? tr("Учень тренується за твоєю програмою.") : tr("Зараз у учня стандартна програма. Зміни її і збережи: учень отримає твою.")}
      </Text>

      {self ? (
        <TextInput
          value={progName}
          onChangeText={(t) => { setProgName(t); setDirty(true); setMsg(null); }}
          placeholder={tr("Назва програми, напр. Моя сушка")}
          placeholderTextColor={colors.faint}
          maxLength={60}
          style={[st.nameField, { height: 52, fontSize: 17 }]}
          accessibilityLabel={tr("Назва програми")}
        />
      ) : null}

      {days.map((d, di) => (
        <Card key={d.id} style={st.day}>
          <View style={{ flex: 1, padding: 14, gap: 10 }}>
            <View style={st.dayHead}>
              <Text style={[st.dayNum, { color: d.color }]}>{tr("День")}{' '}{di + 1}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {programColors.map((c) => (
                  <Tap
                    key={c}
                    onPress={() => edit((x) => { x[di].color = c; })}
                    style={[st.swatch, { backgroundColor: c }, d.color === c && st.swatchOn]}
                    accessibilityLabel={tr("Колір дня")}
                  />
                ))}
              </View>
            </View>
            <TextInput
              value={d.name}
              onChangeText={(t) => edit((x) => { x[di].name = t; })}
              placeholder={tr("Назва дня, напр. Груди + спина")}
              placeholderTextColor={colors.faint}
              style={st.nameField}
              accessibilityLabel={tr("Назва дня")}
            />
            {d.blocks.map((b, bi) => (
              <View key={bi} style={st.block}>
                <View style={st.blockHead}>
                  <TextInput
                    value={b.title}
                    onChangeText={(t) => edit((x) => { x[di].blocks[bi].title = t; })}
                    placeholder={tr("Група, напр. Верх грудей")}
                    placeholderTextColor={colors.faint}
                    style={st.blockField}
                    accessibilityLabel={tr("Назва блоку")}
                  />
                  <Tap onPress={() => edit((x) => { x[di].blocks.splice(bi, 1); })} hitSlop={8} accessibilityLabel={tr("Прибрати блок")}>
                    <Icon name="trash" size={18} color={colors.faint} />
                  </Tap>
                </View>
                <View style={st.chips}>
                  {b.ids.map((id) => {
                    const ex = byId(id);
                    return (
                      <View key={id} style={st.exChip}>
                        <Text style={st.exChipText} numberOfLines={1}>{ex?.name ?? id}</Text>
                        <Tap onPress={() => edit((x) => { x[di].blocks[bi].ids = x[di].blocks[bi].ids.filter((y) => y !== id); })} hitSlop={6} accessibilityLabel={tr("Прибрати вправу")}>
                          <Icon name="x" size={14} color={colors.muted} />
                        </Tap>
                      </View>
                    );
                  })}
                  <Tap
                    onPress={() => {
                      setAdding(adding?.day === di && adding.block === bi ? null : { day: di, block: bi });
                      setQ('');
                    }}
                    style={st.addChip}
                    accessibilityRole="button"
                  >
                    <Icon name="plus" size={14} color={colors.accent} />
                    <Text style={st.addChipText}>{tr("вправа")}</Text>
                  </Tap>
                </View>
                {b.ids.length > 0 ? (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {b.ids.map((id) => (
                      <View key={id} style={{ gap: 4 }}>
                        <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{byId(id)?.name ?? id}</Text>
                        <TargetEdit
                          value={d.targets?.[id]}
                          color={d.color}
                          onChange={(t) => edit((x) => { const tg = { ...(x[di].targets ?? {}) }; if (t) tg[id] = t; else delete tg[id]; x[di].targets = tg; })}
                        />
                      </View>
                    ))}
                  </View>
                ) : null}
                {adding?.day === di && adding.block === bi && (
                  <View style={{ gap: 6 }}>
                    <TextInput value={q} onChangeText={setQ} placeholder={tr("Пошук вправи")} placeholderTextColor={colors.faint} autoFocus style={[st.blockField, { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' }]} />
                    {results.map((e) => (
                      <View key={e.id} style={{ gap: 8 }}>
                        <View style={st.result}>
                          <Tap onPress={() => setPeek(peek === e.id ? null : e.id)} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="button" accessibilityLabel={tr("Як виконувати: {0}", e.name)}>
                            <ExerciseThumb ex={e} width={40} />
                            <Text style={st.resultText} numberOfLines={2}>{e.name}</Text>
                          </Tap>
                          <Tap onPress={() => edit((x) => { if (!x[di].blocks[bi].ids.includes(e.id)) x[di].blocks[bi].ids.push(e.id); })} hitSlop={6} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }} accessibilityRole="button" accessibilityLabel={tr("Додати вправу")}>
                            {b.ids.includes(e.id) ? <Icon name="check" size={16} color={colors.up} /> : <Icon name="plus" size={16} color={colors.ink} />}
                          </Tap>
                        </View>
                        {peek === e.id ? (
                          <View style={{ gap: 10, paddingHorizontal: 4, paddingBottom: 6 }}>
                            <ExerciseArt ex={e} radius={14} />
                            <ExerciseHowTo ex={e} />
                            <ExerciseMuscles ex={e} />
                          </View>
                        ) : null}
                      </View>
                    ))}
                    {q.trim().length >= 2 && results.length === 0 && !self && <Text style={st.p}>{tr("Нічого не знайдено.")}</Text>}
                    {self && q.trim().length >= 2 && !results.some((e) => e.name.toLowerCase() === q.trim().toLowerCase()) ? (
                      <View style={st.create}>
                        <Text style={st.p}>{results.length ? tr("Нема потрібної? Створи свою «{0}»:", q.trim()) : tr("Такої вправи нема. Створи свою «{0}»:", q.trim())}</Text>
                        <View style={st.chips}>
                          {groups.map((g) => (
                            <Tap key={g.id} onPress={() => setNewGroup(g.id)} style={[st.groupChip, newGroup === g.id && { backgroundColor: g.color, borderColor: g.color }]} accessibilityRole="button" accessibilityState={{ selected: newGroup === g.id }}>
                              <Text style={[st.groupChipText, { color: newGroup === g.id ? '#000' : g.color }]}>{g.name}</Text>
                            </Tap>
                          ))}
                        </View>
                        <Button label={newGroup ? tr("Створити й додати") : tr("Спершу обери групу м’язів")} onPress={() => createExercise(di, bi)} disabled={!newGroup} style={{ height: 44 }} />
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              <Tap onPress={() => edit((x) => { x[di].blocks.push({ title: '', ids: [] }); })} style={st.addChip}>
                <Icon name="plus" size={14} color={colors.accent} />
                <Text style={st.addChipText}>{tr("блок")}</Text>
              </Tap>
              {days.length > 1 && (
                <Tap onPress={() => edit((x) => { x.splice(di, 1); })} style={[st.addChip, { borderColor: colors.line }]}>
                  <Icon name="trash" size={14} color={colors.down} />
                  <Text style={[st.addChipText, { color: colors.down }]}>{tr("прибрати день")}</Text>
                </Tap>
              )}
            </View>
          </View>
        </Card>
      ))}

      {days.length < 7 && (
        <Button
          kind="ghost"
          icon="plus"
          label={tr("Додати день")}
          onPress={() =>
            edit((x) => {
              x.push({ id: newId(), short: tr("День {0}", x.length + 1), name: '', color: programColors[x.length % programColors.length], blocks: [{ title: '', ids: [] }] });
            })
          }
        />
      )}
      {msg && <Text style={[st.p, { color: msg.ok ? colors.up : colors.down }]}>{msg.text}</Text>}
      <Button label={busy ? tr("Зберігаю…") : tr("Зберегти програму")} icon="check" onPress={save} disabled={busy || (!dirty && isCustom)} />
      {isCustom && <Button kind="ghost" label={tr("Повернути стандартну програму")} onPress={reset} disabled={busy} />}
    </View>
  );
}

const st = StyleSheet.create({
  p: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  err: { color: colors.down, fontSize: 14, marginTop: 16 },
  day: { flexDirection: 'row', overflow: 'hidden' },
  stripe: { width: 5 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  dayNum: { fontFamily: fonts.display, fontSize: 13 },
  swatch: { width: 20, height: 20, borderRadius: 10 },
  swatchOn: { borderWidth: 3, borderColor: colors.ink },
  nameField: {
    height: 46, borderRadius: 12, backgroundColor: colors.surfaceHi, color: colors.ink, paddingHorizontal: 12,
    fontFamily: fonts.display, fontSize: 14,
  },
  block: { gap: 8, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  blockField: { flex: 1, height: 40, borderRadius: 10, backgroundColor: colors.surfaceHi, color: colors.ink, paddingHorizontal: 12, fontSize: 15, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  exChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: colors.surfaceHi, maxWidth: 280 },
  exChipText: { color: colors.ink, fontSize: 13, fontWeight: '600', flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(236,234,228,0.35)' },
  addChipText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  create: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  groupChip: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, justifyContent: 'center' },
  groupChipText: { fontSize: 13, fontWeight: '800' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.surfaceHi },
  resultText: { color: colors.ink, fontSize: 14, flex: 1 },
});
