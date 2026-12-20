// Обсяг роботи на групи м'язів: скільки робочих підходів на тиждень, з розбивкою на частини м'язів
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, SectionTitle, Tap } from './ui';
import { Icon } from './Icon';
import { useStore } from '../store';
import { alpha, colors, fonts } from '../theme';
import { addDays, toDateKey, weekStart, workSets } from '../utils';
import { num, tr } from '../i18n';
import { Region, regionsOf, ZONES } from '../data/muscleRegions';

type Period = 'week' | 'avg';
const LOW = 10;
const HIGH = 20;
const f1 = (v: number) => num(Math.round(v * 10) / 10);

export function VolumeCard({ flat }: { flat?: boolean }) {
  const { sessions, exerciseById } = useStore();
  const [period, setPeriod] = useState<Period>('avg');
  const [open, setOpen] = useState<string | null>(null);

  const data = useMemo(() => {
    const today = toDateKey();
    const from = period === 'week' ? toDateKey(weekStart(new Date())) : toDateKey(addDays(new Date(), -27));
    const first = sessions.reduce((m, s) => (s.date < m ? s.date : m), '9999');
    const days = Math.min(28, Math.max(7, Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${first}T12:00:00`).getTime()) / 864e5) + 1));
    const div = period === 'week' ? 1 : days / 7;
    const reg = new Map<Region, number>();
    const zone = new Map<string, number>();
    const byEx = new Map<Region, Map<string, number>>();
    for (const s of sessions) {
      if (s.date < from || s.date > today) continue;
      const ex = exerciseById(s.exerciseId);
      if (!ex) continue;
      const n = workSets(s.sets).length;
      if (!n) continue;
      const r = regionsOf(ex);
      for (const [k, w] of Object.entries(r) as [Region, number][]) {
        reg.set(k, (reg.get(k) ?? 0) + n * w);
        if (w === 1) {
          const m = byEx.get(k) ?? new Map<string, number>();
          m.set(ex.name, (m.get(ex.name) ?? 0) + n);
          byEx.set(k, m);
        }
      }
      for (const z of ZONES) {
        const w = Math.max(0, ...z.regions.map((x) => r[x.id] ?? 0));
        if (w) zone.set(z.id, (zone.get(z.id) ?? 0) + n * w);
      }
    }
    return { reg, zone, div, byEx, has: zone.size > 0 };
  }, [sessions, exerciseById, period]);

  const scaleMax = Math.max(26, ...ZONES.map((z) => (data.zone.get(z.id) ?? 0) / data.div)) * 1.05;
  const tone = (v: number) => (v >= LOW && v <= HIGH ? colors.accent : v > HIGH ? '#FF8A3D' : 'rgba(255,255,255,0.55)');

  return (
    <>
      <SectionTitle style={flat ? { paddingHorizontal: 0 } : undefined}>{tr("Обсяг на м’язи")}</SectionTitle>
      <Card style={[st.card, flat && st.flat]}>
        <View style={st.seg}>
          {(['avg', 'week'] as Period[]).map((p) => (
            <Tap key={p} onPress={() => setPeriod(p)} style={[st.segItem, period === p && st.segOn]} accessibilityRole="button" accessibilityState={{ selected: period === p }}>
              <Text style={[st.segText, period === p && { color: colors.onAccent }]}>{p === 'avg' ? tr("Середнє за 4 тижні") : tr("Цей тиждень")}</Text>
            </Tap>
          ))}
        </View>
        <Text style={st.lead}>{tr("Робочі підходи на тиждень. Для росту м’язів зазвичай радять {0}–{1}.", LOW, HIGH)} {tr("М’яз, який у вправі лише допомагає, рахуємо як пів підходу.")}</Text>

        {!data.has ? (
          <Text style={st.empty}>{period === 'week' ? tr("Цього тижня ще не було тренувань.") : tr("Тут з’явиться обсяг, коли запишеш тренування.")}</Text>
        ) : (
          <View>
            {ZONES.map((z, zi) => {
              const v = (data.zone.get(z.id) ?? 0) / data.div;
              const on = open === z.id;
              const parts = z.regions.map((r) => ({ ...r, v: (data.reg.get(r.id) ?? 0) / data.div }));
              const sum = parts.reduce((n, p) => n + p.v, 0);
              const top = [...parts].sort((a, b) => b.v - a.v)[0];
              const zero = parts.filter((p) => p.v === 0 && sum > 0);
              return (
                <View key={z.id} style={[st.zone, zi > 0 && st.zoneLine]}>
                  <Tap onPress={() => setOpen(on ? null : z.id)} style={st.zoneHead} accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={tr("{0}: {1} підходів на тиждень", tr(z.name), f1(v))}>
                    <View style={{ flex: 1, gap: 8 }}>
                      <View style={st.zoneTop}>
                        <Text style={st.zoneName}>{tr(z.name)}</Text>
                        <Text style={[st.zoneVal, { color: v > 0 ? colors.ink : colors.faint }]}>{v > 0 ? f1(v) : '0'}<Text style={st.zoneUnit}> {tr("підх.")}</Text></Text>
                      </View>
                      <Text style={[st.say, { color: v >= LOW && v <= HIGH ? colors.accent : v > HIGH ? '#FF8A3D' : colors.muted }]}>
                        {period === 'week'
                          ? (v >= LOW ? tr("норму тижня зроблено") : tr("до норми тижня ще ~{0} підх.", Math.ceil(LOW - v)))
                          : v === 0 ? tr("4 тижні без роботи на цю зону")
                          : v < LOW ? tr("мало: додай ~{0} підх. на тиждень", Math.ceil(LOW - v))
                          : v <= HIGH ? tr("у нормі, так і тримай")
                          : tr("досить: більше підходів росту не додасть")}
                      </Text>
                      <View style={st.track}>
                        <View style={[st.band, { left: `${(LOW / scaleMax) * 100}%`, width: `${((HIGH - LOW) / scaleMax) * 100}%` }]} />
                        <View style={[st.fill, { width: `${Math.min(100, (v / scaleMax) * 100)}%`, backgroundColor: tone(v) }]} />
                      </View>
                    </View>
                    <View style={[st.chev, on && { transform: [{ rotate: '90deg' }] }]}><Icon name="right" size={16} color={colors.faint} /></View>
                  </Tap>
                  {on ? (
                    <View style={st.parts}>
                      {sum === 0 ? (
                        <Text style={st.empty}>{tr("За цей період роботи на цю групу не було.")}</Text>
                      ) : (
                        <>
                          {parts.map((p) => {
                            const share = sum ? p.v / sum : 0;
                            const ex = [...(data.byEx.get(p.id)?.entries() ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
                            return (
                              <View key={p.id} style={st.part}>
                                <View style={st.zoneTop}>
                                  <Text style={[st.partName, p.v === 0 && { color: colors.faint }]}>{tr(p.name)}</Text>
                                  <Text style={st.partVal}>{p.v > 0 ? `${f1(p.v)} ${tr("підх.")}` : '—'}<Text style={st.partShare}>{p.v > 0 ? `  ${Math.round(share * 100)}%` : ''}</Text></Text>
                                </View>
                                <View style={st.partTrack}><View style={[st.partFill, { width: `${Math.max(p.v > 0 ? 2 : 0, share * 100)}%` }]} /></View>
                                {ex.length ? <Text style={st.partEx} numberOfLines={1}>{ex.join(' · ')}</Text> : null}
                              </View>
                            );
                          })}
                          <Text style={st.note}>{tr("Один підхід часто працює на кілька частин одразу, тому сума частин більша за число вгорі.")}</Text>
                          <Text style={st.note}>
                            {zero.length
                              ? tr("Без прямої роботи: {0}.", zero.map((p) => tr(p.name).toLowerCase()).join(', '))
                              : tr("Найбільше навантаження: {0} ({1}%).", tr(top.name).toLowerCase(), Math.round((top.v / sum) * 100))}
                          </Text>
                        </>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
            <View style={st.legend}>
              <View style={[st.dot, { backgroundColor: 'rgba(255,255,255,0.55)' }]} /><Text style={st.legendText}>{tr("до {0}", LOW)}</Text>
              <View style={[st.dot, { backgroundColor: colors.accent }]} /><Text style={st.legendText}>{LOW}–{HIGH}</Text>
              <View style={[st.dot, { backgroundColor: '#FF8A3D' }]} /><Text style={st.legendText}>{tr("понад {0}", HIGH)}</Text>
            </View>
          </View>
        )}
      </Card>
    </>
  );
}

const st = StyleSheet.create({
  say: { fontSize: 12, fontWeight: '600', marginTop: -4 },
  card: { marginHorizontal: 16, padding: 16 },
  flat: { marginHorizontal: 0 },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, padding: 3 },
  segItem: { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  lead: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 12, marginBottom: 4 },
  empty: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingVertical: 12 },
  zone: { paddingVertical: 12 },
  zoneLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  zoneHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  zoneTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  zoneName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  zoneVal: { fontFamily: fonts.display, fontSize: 18 },
  zoneUnit: { color: colors.faint, fontSize: 12, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, backgroundColor: alpha(colors.accent, 0.14) },
  fill: { height: '100%', borderRadius: 3 },
  chev: { width: 20, alignItems: 'center' },
  parts: { marginTop: 12, marginLeft: 2, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: alpha(colors.accent, 0.35), gap: 12 },
  part: { gap: 5 },
  partName: { color: colors.ink, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  partVal: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  partShare: { color: colors.faint, fontWeight: '600' },
  partTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' },
  partFill: { height: '100%', borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)' },
  partEx: { color: colors.faint, fontSize: 12 },
  note: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, marginLeft: 6 },
  legendText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  foot: { color: colors.faint, fontSize: 12, lineHeight: 17, marginTop: 10 },
});
