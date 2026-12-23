// Копія записів: файл, текст і таблиця. Дату останньої копії пам'ятає сам пристрій.
import { isNative, shareTextFile } from '../../native';
import { useCallback, useState } from 'react';
import { Platform, Share } from 'react-native';
import { templateById } from '../../data/templates';
import { kv } from '../../kv';
import { useStore } from '../../store';
import { locale, tr } from '../../i18n';
import { toDateKey } from '../../utils';

const LAST = 'forma-backup-at';

export type Said = { text: string; ok: boolean };

const download = (text: string, type: string, name: string) => {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/** «3 грудня» або «3 грудня 2025», якщо рік не цей */
export function fmtCopyDate(at: number): string {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(locale(), sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
}

export function useBackup() {
  const { exportJson, workouts, sessions, exerciseById, activities, bodyweight } = useStore();
  const [lastAt, setLastAt] = useState<number | null>(() => {
    const n = Number(kv.get(LAST));
    return Number.isFinite(n) && n > 0 ? n : null;
  });
  const mark = useCallback(() => {
    const now = Date.now();
    kv.set(LAST, String(now));
    setLastAt(now);
  }, []);

  /** Файл копії: з нього все відновлюється */
  const saveFile = async (): Promise<Said> => {
    const json = exportJson();
    try {
      if (Platform.OS === 'web') {
        download(json, 'application/json', `virtus-${toDateKey()}.json`);
        mark();
        return { text: tr("Файл копії збережено. Шукай його в «Завантаженнях»."), ok: true };
      }
      // на телефоні — справжній файл через «Поділитися»: у «Файли», пошту чи месенджер
      if (!(await shareTextFile(json, `virtus-${toDateKey()}.json`, 'application/json'))) {
        const r = await Share.share({ message: json });
        if (r.action === Share.dismissedAction) return { text: tr("Копію не збережено."), ok: false };
      }
      mark();
      return { text: tr("Копію збережено."), ok: true };
    } catch {
      return { text: tr("Не вдалося зберегти файл. Спробуй скопіювати текстом."), ok: false };
    }
  };

  const copyText = async (): Promise<Said> => {
    try {
      if (Platform.OS === 'web') await (navigator as any).clipboard.writeText(exportJson());
      else await Share.share({ message: exportJson() });
      return { text: tr("Копію скопійовано. Встав її кудись у безпечне місце."), ok: true };
    } catch {
      return { text: tr("Не вдалося скопіювати."), ok: false };
    }
  };

  /** Таблиця для Excel чи Google Sheets: один рядок на підхід, далі кардіо й вага тіла */
  const saveCsv = async (): Promise<Said> => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [[tr("Дата"), tr("Тренування"), tr("Вправа"), tr("Підхід"), tr("Вага, кг"), tr("Повтори"), tr("Тип"), tr("Як далося")].map(q).join(';')];
    const typeOf = new Map(workouts.map((w) => [w.date, templateById(w.typeId)?.name ?? '']));
    for (const x of [...sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
      const name = exerciseById(x.exerciseId)?.name ?? x.exerciseId;
      x.sets.forEach((s, i) => {
        const kind = s.warm ? tr("розминка") : s.kind === 'drop' ? tr("дроп-сет") : s.kind === 'fail' ? tr("до відмови") : '';
        const feel = s.feel === 1 ? tr("легко") : s.feel === 2 ? tr("норм") : s.feel === 3 ? tr("на межі") : '';
        rows.push([x.date, typeOf.get(x.date) ?? '', name, i + 1, String(s.weight).replace('.', ','), s.reps, kind, feel].map(q).join(';'));
      });
    }
    for (const a of activities) rows.push([a.date, tr("Кардіо"), a.kind, '', a.km ? String(a.km).replace('.', ',') + ' km' : '', a.minutes + ' min', '', ''].map(q).join(';'));
    for (const b of bodyweight) rows.push([b.date, tr("Вага тіла"), '', '', String(b.kg).replace('.', ','), '', '', ''].map(q).join(';'));
    try {
      // мітка на початку, щоб Excel прочитав кирилицю
      if (isNative) return (await shareTextFile('\ufeff' + rows.join('\r\n'), `virtus-${toDateKey()}.csv`, 'text/csv')) ? { text: tr("Таблицю збережено."), ok: true } : { text: tr("Не вдалося зберегти таблицю."), ok: false };
      download('﻿' + rows.join('\r\n'), 'text/csv;charset=utf-8', `virtus-${toDateKey()}.csv`);
      return { text: tr("Таблицю збережено. Шукай її в «Завантаженнях»."), ok: true };
    } catch {
      return { text: tr("Не вдалося зберегти таблицю."), ok: false };
    }
  };

  return { saveFile, copyText, saveCsv, lastAt };
}
