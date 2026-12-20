import React from 'react';
import { Text, View } from 'react-native';
import { fonts } from '../theme';
import { dayTemplates } from '../data/templates';
import { Icon, IconName } from './Icon';

/** Позначка зліва від рядка: великий номер дня кольором дня або значок */
export function Mark({ color, label, icon, size = 40 }: { color: string; label?: string; icon?: IconName; size?: number }) {
  return (
    <View style={{ width: size * 0.8, alignItems: 'center', justifyContent: 'center' }}>
      {label ? (
        <Text style={{ color, fontFamily: fonts.display, fontSize: size * 0.62, letterSpacing: -1 }}>{label}</Text>
      ) : (
        <Icon name={icon ?? 'dumbbell'} size={size * 0.5} color={color} />
      )}
    </View>
  );
}

/** Що показати в плитці дня: номер дня або галочку для вільного тренування */
export const dayMark = (t: { id: string; short: string }) => {
  if (t.id === 'free') return undefined;
  const i = dayTemplates.findIndex((x) => x.id === t.id);
  return i >= 0 ? String(i + 1) : t.short.replace(/\D+/g, '') || undefined;
};
