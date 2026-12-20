// «План дня» в «Моїх днях»: що було минулого разу і яка ціль на цей, по кожній вправі.
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ExerciseThumb } from '../../components/ExerciseArt';
import { Icon } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { toT, toWd, tr, tUnit, wUnit } from '../../i18n';
import { alpha, colors, groupById } from '../../theme';
import { countOf, fmtNum, fmtSet, fmtSets, formatDayShort } from '../../utils';
import { DayGoal, DayStat } from './useProgramDays';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const BAR_MAX = 36;

type Props = {
  day: DayStat;
  /** true на ширині до 1000px */
  phone: boolean;
  onOpenExercise: (id: string) => void;
  /** «Змінити вправи» */
  onEdit: () => void;
  /** лише телефон: показати перші N рядків і посилання «Ще N вправ · відкрити день»; undefined — усі */
  limit?: number;
  onOpenDay?: () => void;
};

/** Підпис кроку: «+1 повтор», «+2,5 кг», «як минулого разу»; для першого разу нічого */
function stepLabel(g: DayGoal): string | null {
  if (g.step === 'reps') return tr("+1 повтор");
  if (g.step === 'weight') return tr("+{0} {1}", fmtNum(toWd(g.plus)), wUnit());
  if (g.step === 'same') return tr("як минулого разу");
  return null;
}

const targetText = (g: DayGoal) => (g.target ? fmtSet({ weight: g.target.weight, reps: g.target.reps }, g.ex.timed) : '');

function StepPill({ g, small }: { g: DayGoal; small?: boolean }) {
  const label = stepLabel(g);
  if (!label) return null;
  const gold = g.step !== 'same';
  return (
    <View style={[s.pill, small && s.pillSmall, gold ? s.pillGold : s.pillNeutral]}>
      <Text style={[s.pillText, small && s.pillTextSmall, gold ? s.pillTextGold : s.pillTextNeutral]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Card({ g, onPress }: { g: DayGoal; onPress: () => void }) {
  const gold = g.step === 'weight' || g.step === 'reps';
  return (
    <Tap onPress={onPress} style={s.card} accessibilityRole="button" accessibilityLabel={g.ex.name}>
      <View style={s.cardTop}>
        <ExerciseThumb ex={g.ex} width={76} />
        <View style={s.cardBody}>
          <Text style={s.caps} numberOfLines={1}>{groupById(g.ex.group).name}</Text>
          <Text style={s.cardName} numberOfLines={2}>{g.ex.name}</Text>
          {g.last ? <Text style={s.was} numberOfLines={1}>{tr("було {0}", fmtSets(g.last.sets, g.ex.timed))}</Text> : null}
        </View>
      </View>
      <View style={[s.target, gold ? s.targetGold : s.targetNeutral]}>
        {g.step === 'first' || !g.target ? (
          <Text style={s.firstText} numberOfLines={1}>{tr("Перший раз: підбери вагу")}</Text>
        ) : (
          <>
            <Text style={s.targetLabel}>{tr("Ціль")}</Text>
            <StepPill g={g} />
            <Text style={[s.targetValue, !gold && s.targetValueNeutral]} numberOfLines={1}>{targetText(g)}</Text>
          </>
        )}
      </View>
    </Tap>
  );
}

function Row({ g, first, onPress }: { g: DayGoal; first: boolean; onPress: () => void }) {
  const gold = g.step === 'weight' || g.step === 'reps';
  const none = g.step === 'first' || !g.target;
  return (
    <Tap onPress={onPress} style={[s.row, !first && s.rowLine]} accessibilityRole="button" accessibilityLabel={g.ex.name}>
      <ExerciseThumb ex={g.ex} width={56} />
      <View style={s.rowBody}>
        <Text style={s.rowName} numberOfLines={2}>{g.ex.name}</Text>
        <Text style={s.rowWas} numberOfLines={1}>
          {g.last ? tr("було {0}", fmtSets(g.last.sets, g.ex.timed)) : tr("Перший раз: підбери вагу")}
        </Text>
      </View>
      {none ? null : (
        <View style={s.rowRight}>
          <Text style={[s.rowValue, !gold && s.targetValueNeutral]} numberOfLines={1}>{targetText(g)}</Text>
          <StepPill g={g} small />
        </View>
      )}
    </Tap>
  );
}

function History({ day, phone }: { day: DayStat; phone: boolean }) {
  // від старішого до новішого, щоб стовпчики читались як графік
  const items = day.history.slice(0, 6).reverse();
  const max = Math.max(...items.map((h) => h.tons), 0.001);
  const cells = items.map((h, i) => (
    <View key={h.date} style={[s.hItem, !phone && s.hItemWide]}>
      <View style={s.hBarBox}>
        <View style={[s.hBar, { height: Math.max(3, Math.round((h.tons / max) * BAR_MAX)) }, i === items.length - 1 && s.hBarLast]} />
      </View>
      <View style={s.hText}>
        <Text style={s.hDate} numberOfLines={1}>{formatDayShort(h.date)}</Text>
        <Text style={s.hNums} numberOfLines={1}>
          {`${fmtNum(toT(Math.round(h.tons * 10) / 10))} ${tUnit()}`}
          {h.min !== null ? ` · ${tr("{0} хв", h.min)}` : ''}
        </Text>
      </View>
    </View>
  ));
  return (
    <View style={s.history}>
      <Text style={s.caps}>{tr("Історія дня")}</Text>
      {phone ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hRow} style={s.hScroll}>
          {cells}
        </ScrollView>
      ) : (
        <View style={[s.hRow, s.hScroll]}>{cells}</View>
      )}
    </View>
  );
}

export function DayPlan({ day, phone, onOpenExercise, onEdit, limit, onOpenDay }: Props): React.JSX.Element {
  const title = day.t.name;
  const empty = day.goals.length === 0;
  const shown = phone && limit !== undefined ? day.goals.slice(0, Math.max(0, limit)) : day.goals;
  const rest = day.goals.length - shown.length;

  return (
    <View style={[s.panel, phone && s.panelPhone]}>
      <View style={[s.head, phone && s.headPhone]}>
        <View style={s.headText}>
          <Text style={[s.title, phone && s.titlePhone]} numberOfLines={2}>{title}</Text>
          {!phone ? <Text style={s.sub}>{tr("Було минулого разу → ціль на цей. Натисни на вправу, щоб побачити історію.")}</Text> : null}
        </View>
        {empty ? null : phone ? (
          <Tap onPress={onEdit} hitSlop={10} accessibilityRole="button">
            <Text style={s.editText}>{tr("Змінити вправи")}</Text>
          </Tap>
        ) : (
          <Tap onPress={onEdit} style={s.ghost} accessibilityRole="button">
            <Text style={s.ghostText}>{tr("Змінити вправи")}</Text>
          </Tap>
        )}
      </View>

      {empty ? (
        <View style={s.empty}>
          <Text style={s.emptyText}>{tr("У цьому дні ще нема вправ.")}</Text>
          <Tap onPress={onEdit} style={s.ghost} accessibilityRole="button">
            <Text style={s.ghostText}>{tr("Змінити вправи")}</Text>
          </Tap>
        </View>
      ) : phone ? (
        <View>
          {shown.map((g, i) => <Row key={g.ex.id} g={g} first={i === 0} onPress={() => onOpenExercise(g.ex.id)} />)}
          {rest > 0 ? (
            <Tap onPress={onOpenDay} style={[s.more, s.rowLine]} accessibilityRole="button">
              <Text style={s.moreText}>{tr("Ще {0} · відкрити день", countOf(rest, tr("вправа"), tr("вправи"), tr("вправ")))}</Text>
              <Icon name="right" size={14} color={colors.accent} />
            </Tap>
          ) : null}
        </View>
      ) : (
        <View style={s.grid}>
          {shown.map((g) => <Card key={g.ex.id} g={g} onPress={() => onOpenExercise(g.ex.id)} />)}
          {/* порожні комірки, щоб останній ряд не розтягувався на всю ширину */}
          <View style={s.filler} />
          <View style={s.filler} />
        </View>
      )}

      {day.history.length > 1 ? <History day={day} phone={phone} /> : null}

      <Text style={[s.hint, phone && s.hintPhone]}>{tr("Усі підходи по 10 повторів? Додай вагу. Якщо ні, тримай вагу й добирай повтори.")}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: alpha(colors.accent, 0.3), borderRadius: 26, padding: 28 },
  panelPhone: { borderRadius: 22, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 12 },

  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20 },
  headPhone: { paddingTop: 12, marginBottom: 6, gap: 10 },
  headText: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  titlePhone: { fontSize: 17, letterSpacing: -0.2 },
  sub: { color: colors.muted, fontSize: 13, marginTop: 4 },
  ghost: { height: 40, paddingHorizontal: 16, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.line },
  ghostText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  editText: { color: colors.accent, fontSize: 12.5, fontWeight: '700' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexGrow: 1, flexShrink: 1, flexBasis: '31%', minWidth: 300, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: colors.hair, backgroundColor: colors.surface, gap: 12 },
  filler: { flexGrow: 1, flexShrink: 1, flexBasis: '31%', minWidth: 300, height: 0 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardBody: { flex: 1, minWidth: 0 },
  caps: { color: colors.faint, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  cardName: { color: colors.ink, fontSize: 15, lineHeight: 19, fontWeight: '800', marginTop: 3, marginBottom: 8 },
  was: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },

  target: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  targetGold: { backgroundColor: alpha(colors.accent, 0.09), borderColor: alpha(colors.accent, 0.25) },
  targetNeutral: { backgroundColor: 'transparent', borderColor: colors.line },
  targetLabel: { color: colors.muted, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  targetValue: { marginLeft: 'auto', color: colors.accent, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  targetValueNeutral: { color: colors.ink },
  firstText: { color: colors.muted, fontSize: 13, fontWeight: '700' },

  pill: { height: 22, paddingHorizontal: 9, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  pillSmall: { height: 18, paddingHorizontal: 7, borderRadius: 9 },
  pillGold: { backgroundColor: colors.accent },
  pillNeutral: { backgroundColor: colors.surfaceHi },
  pillText: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pillTextSmall: { fontSize: 10 },
  pillTextGold: { color: '#1A1408' },
  pillTextNeutral: { color: colors.muted },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.hair },
  rowBody: { flex: 1, minWidth: 0 },
  rowName: { color: colors.ink, fontSize: 14, lineHeight: 18, fontWeight: '800' },
  rowWas: { color: colors.muted, fontSize: 12, marginTop: 3, fontVariant: ['tabular-nums'] },
  rowRight: { alignItems: 'flex-end', gap: 5, flexShrink: 0 },
  rowValue: { color: colors.accent, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 12, paddingBottom: 4 },
  moreText: { color: colors.accent, fontSize: 13, fontWeight: '800' },

  empty: { alignItems: 'flex-start', gap: 14, paddingVertical: 8 },
  emptyText: { color: colors.muted, fontSize: 14 },

  history: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.hair },
  hScroll: { marginTop: 10 },
  hRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 18 },
  hItem: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  hItemWide: { flex: 1, minWidth: 0 },
  hBarBox: { height: BAR_MAX, justifyContent: 'flex-end' },
  hBar: { width: 8, borderRadius: 3, backgroundColor: alpha(colors.accent, 0.45) },
  hBarLast: { backgroundColor: colors.accent },
  hText: { flexShrink: 1, minWidth: 0 },
  hDate: { color: colors.muted, fontSize: 11.5 },
  hNums: { color: colors.ink, fontSize: 12.5, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },

  hint: { color: colors.faint, fontSize: 12, marginTop: 18 },
  hintPhone: { marginTop: 12 },
});
