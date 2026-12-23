import { isNative, pickPhotoNative } from '../native';
import React from 'react';
import { Image, Platform, Text } from 'react-native';
import { fonts, textOn } from '../theme';
import { Grad, gradOf } from './Glow';

const AV = ['#D8B25A', '#EFE4CC', '#D9764A', '#C8452F', '#B07BC0', '#8E8E93'];
export const avColor = (seed: string) => AV[[...seed].reduce((n, ch) => n + ch.charCodeAt(0), 0) % AV.length];

/** Кругла аватарка: фото, якщо є, інакше перша літера на кольоровому градієнті */
export function Avatar({ name, uri, seed, size }: { name: string; uri?: string | null; seed: string; size: number }) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityLabel={name} />;
  const c = avColor(seed);
  return (
    <Grad colors={gradOf(c)} style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: textOn(gradOf(c)[0]), fontWeight: '800', fontSize: size * 0.4 }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </Grad>
  );
}

/** Вибір фото з комп'ютера: обрізає по центру в квадрат 320×320 і стискає в JPEG */
export function pickPhoto(): Promise<string | null> {
  if (isNative) return pickPhotoNative(320, true);
  if (Platform.OS !== 'web' || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      const rd = new FileReader();
      rd.onload = () => {
        const img = new window.Image();
        img.onload = () => {
          const S = 320;
          const c = document.createElement('canvas');
          c.width = S;
          c.height = S;
          const k = Math.max(S / img.width, S / img.height);
          const w = img.width * k;
          const h = img.height * k;
          c.getContext('2d')!.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
          resolve(c.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => resolve(null);
        img.src = String(rd.result);
      };
      rd.onerror = () => resolve(null);
      rd.readAsDataURL(f);
    };
    input.click();
  });
}

/** Фото прогресу: зберігаємо пропорції, довша сторона до maxSide, JPEG */
export function pickImage(maxSide = 900): Promise<string | null> {
  if (isNative) return pickPhotoNative(maxSide, false);
  if (Platform.OS !== 'web' || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      const rd = new FileReader();
      rd.onload = () => {
        const img = new window.Image();
        img.onload = () => {
          const k = Math.min(1, maxSide / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k);
          c.height = Math.round(img.height * k);
          c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.78));
        };
        img.onerror = () => resolve(null);
        img.src = String(rd.result);
      };
      rd.onerror = () => resolve(null);
      rd.readAsDataURL(f);
    };
    input.click();
  });
}
