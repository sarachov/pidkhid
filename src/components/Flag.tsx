import React from 'react';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import type { Lang } from '../i18n';

/** Круглий прапор мови, мальований (емодзі-прапори не всюди показуються) */
export function Flag({ lang, size = 36 }: { lang: Lang; size?: number }) {
  const id = `fl-${lang}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 60 60">
      <Defs><ClipPath id={id}><Circle cx={30} cy={30} r={30} /></ClipPath></Defs>
      <G clipPath={`url(#${id})`}>
        {lang === 'uk' ? (
          <><Rect width={60} height={30} fill="#0057B7" /><Rect y={30} width={60} height={30} fill="#FFD700" /></>
        ) : lang === 'en' ? (
          <>
            <Rect width={60} height={60} fill="#012169" />
            <Path d="M0 0L60 60M60 0L0 60" stroke="#FFFFFF" strokeWidth={12} />
            <Path d="M0 0L60 60M60 0L0 60" stroke="#C8102E" strokeWidth={5} />
            <Path d="M30 0V60M0 30H60" stroke="#FFFFFF" strokeWidth={18} />
            <Path d="M30 0V60M0 30H60" stroke="#C8102E" strokeWidth={10} />
          </>
        ) : lang === 'es' ? (
          <><Rect width={60} height={60} fill="#AA151B" /><Rect y={15} width={60} height={30} fill="#F1BF00" /></>
        ) : lang === 'de' ? (
          <><Rect width={60} height={20} fill="#000000" /><Rect y={20} width={60} height={20} fill="#DD0000" /><Rect y={40} width={60} height={20} fill="#FFCE00" /></>
        ) : lang === 'pl' ? (
          <><Rect width={60} height={30} fill="#FFFFFF" /><Rect y={30} width={60} height={30} fill="#DC143C" /></>
        ) : lang === 'fr' ? (
          <><Rect width={20} height={60} fill="#0055A4" /><Rect x={20} width={20} height={60} fill="#FFFFFF" /><Rect x={40} width={20} height={60} fill="#EF4135" /></>
        ) : (
          <>
            <Rect width={60} height={60} fill="#009C3B" />
            <Path d="M30 9L54 30L30 51L6 30Z" fill="#FFDF00" />
            <Circle cx={30} cy={30} r={11} fill="#002776" />
            <Path d="M19.5 27.5C26 25.5 35 27 40.5 32.5" stroke="#FFFFFF" strokeWidth={2} fill="none" />
          </>
        )}
      </G>
      <Circle cx={30} cy={30} r={29.25} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={1.5} />
    </Svg>
  );
}
