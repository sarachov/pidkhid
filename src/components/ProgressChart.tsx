import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { colors, fonts } from '../theme';
import { fmtNum, formatDay } from '../utils';
import { tr } from '../i18n';

export type ChartPoint = { date: string; value: number; note?: string; mark?: boolean };

/**
 * Лінійний графік прогресу. Відстань між точками відповідає датам, тож перерву видно.
 * Точки з рекордом обведені золотом, пунктир показує найкращий результат за весь час.
 * Натиск на точку (на компі досить навести) показує дату і сам підхід.
 */
export function ProgressChart({
  points,
  color,
  unit,
  height = 120,
  best,
  trend,
  neutral,
}: {
  points: ChartPoint[];
  color: string;
  unit: string;
  height?: number;
  /** найкращий результат за весь час, якщо він за межами показаного періоду */
  best?: number;
  /** згладжена лінія поверх точок (вага тіла): тоді самі точки бліднуть */
  trend?: number[];
  /** вага тіла: більше не означає краще, тож без «рекорду» й без червоного */
  neutral?: boolean;
}) {
  const [w, setW] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const h = height;
  const padX = 12;
  const padY = 16;

  const vals = points.map((p) => p.value);
  const top = Math.max(...vals, best ?? -Infinity);
  const min = Math.min(...vals);
  const span = top - min || 1;
  const t0 = new Date(`${points[0].date}T12:00:00`).getTime();
  const t1 = new Date(`${points[points.length - 1].date}T12:00:00`).getTime();
  const x = (i: number) => {
    if (points.length === 1 || t1 === t0) return w / 2;
    return padX + ((new Date(`${points[i].date}T12:00:00`).getTime() - t0) / (t1 - t0)) * (w - 2 * padX);
  };
  const y = (v: number) => padY + (1 - (v - min) / span) * (h - 2 * padY);

  const first = points[0];
  const last = points[points.length - 1];
  const change = last.value - first.value;
  const sel = pick !== null && points[pick] ? points[pick] : null;
  const mid = min + span / 2;

  return (
    <View>
      <View style={st.head}>
        <Text style={st.big}>
          {fmtNum((sel ?? last).value)}
          <Text style={st.unit}> {unit}</Text>
        </Text>
        {sel ? (
          <Text style={st.picked} numberOfLines={1}>{formatDay(sel.date)}{sel.note ? ` · ${sel.note}` : ''}</Text>
        ) : (
          <Text style={[st.change, { color: neutral ? colors.muted : change > 0 ? colors.up : change < 0 ? colors.down : colors.muted }]}>
            {change > 0 ? '+' : change < 0 ? '−' : ''}
            {fmtNum(Math.abs(Math.round(change * 10) / 10))} {unit}{' '}{tr("з")}{' '}{formatDay(first.date)}
          </Text>
        )}
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h }}>
        {w > 0 && (
          <>
            <Svg width={w} height={h}>
              <Line x1={0} x2={w} y1={y(top)} y2={y(top)} stroke={neutral ? colors.line : colors.gold} strokeOpacity={neutral ? 1 : 0.55} strokeWidth={1} strokeDasharray="4,5" />
              <Line x1={0} x2={w} y1={y(mid)} y2={y(mid)} stroke={colors.line} strokeWidth={1} strokeDasharray="2,6" />
              <Line x1={0} x2={w} y1={y(min)} y2={y(min)} stroke={colors.line} strokeWidth={1} strokeDasharray="2,6" />
              <Polyline
                points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}
                fill="none"
                stroke={color}
                strokeOpacity={trend ? 0.3 : 1}
                strokeWidth={trend ? 1.5 : 2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {trend ? (
                <Polyline points={trend.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
              ) : null}
              {points.map((p, i) => {
                const on = pick === i;
                const end = i === points.length - 1;
                return (
                  <Circle
                    key={`${p.date}${i}`}
                    cx={x(i)}
                    cy={y(p.value)}
                    r={on ? 6 : end ? 5 : p.mark ? 4.5 : trend ? 2 : 3}
                    fill={on ? colors.ink : end ? color : p.mark ? colors.gold : colors.bg}
                    stroke={p.mark ? colors.gold : color}
                    strokeOpacity={trend && !end && !on ? 0.45 : 1}
                    strokeWidth={2}
                  />
                );
              })}
            </Svg>
            {[top, mid, min].map((v, k) => (
              <Text key={k} style={[st.yTick, { top: y(v) - 15 }]}>{fmtNum(Math.round(v * 10) / 10)}</Text>
            ))}
            {points.map((p, i) => {
              const a = i === 0 ? 0 : (x(i - 1) + x(i)) / 2;
              const b = i === points.length - 1 ? w : (x(i) + x(i + 1)) / 2;
              return (
                <Pressable
                  key={`${p.date}${i}`}
                  onPress={() => setPick(i)}
                  // @ts-ignore на компі точку показуємо вже під курсором
                  onHoverIn={() => setPick(i)}
                  onHoverOut={() => setPick(null)}
                  accessibilityLabel={`${formatDay(p.date)}: ${fmtNum(p.value)} ${unit}`}
                  style={{ position: 'absolute', top: 0, bottom: 0, left: a, width: Math.max(1, b - a) }}
                />
              );
            })}
          </>
        )}
      </View>
      <View style={st.axis}>
        <Text style={st.axisText}>{formatDay(first.date)}</Text>
        <Text style={[st.axisText, !neutral && { color: colors.gold }]}>{neutral ? tr("макс.") : tr("рекорд")}{' '}{fmtNum(Math.round(top * 10) / 10)} {unit}</Text>
        <Text style={st.axisText}>{formatDay(last.date)}</Text>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 6 },
  big: { color: colors.ink, fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.6 },
  unit: { fontSize: 13, color: colors.muted, fontFamily: fonts.displayMedium },
  change: { fontSize: 14, fontWeight: '600' },
  picked: { fontSize: 14, color: colors.ink, fontWeight: '600', flexShrink: 1 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { color: colors.faint, fontSize: 12 },
  yTick: { position: 'absolute', left: 0, color: colors.faint, fontSize: 10 },
});
