import { Exercise } from './data/exercises';
import { templateById } from './data/templates';
import { Session, Workout, workoutMs } from './store';
import { computePRs, fromDateKey, volume, workSets, toDateKey } from './utils';
import { fmtW, locale, num, prefs, toT, tr, tUnit, wUnit, pluralTr } from './i18n';

export type MonthStats = {
  ym: string; // 2026-11
  /** місяць ще триває */
  running?: boolean;
  year: number;
  month: number; // 0..11
  workouts: number;
  sets: number;
  tons: number;
  prevTons: number;
  minutes: number;
  days: { date: string; color: string }[];
  records: { name: string; value: number }[];
  prCount: number;
  topExercise: string | null;
};

export const ymOf = (date: string) => date.slice(0, 7);

/** Підсумки місяця з записів */
export function monthStats(ym: string, workouts: Workout[], sessions: Session[], exerciseById: (id: string) => Exercise | undefined): MonthStats {
  const [y, m] = ym.split('-').map(Number);
  const prevYm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const inM = sessions.filter((s) => ymOf(s.date) === ym);
  const trained = new Set(inM.map((s) => s.date));
  const ws = workouts.filter((w) => trained.has(w.date));
  const tons = inM.reduce((n, s) => n + volume(s.sets), 0) / 1000;
  const prevTons = sessions.filter((s) => ymOf(s.date) === prevYm).reduce((n, s) => n + volume(s.sets), 0) / 1000;
  const prs = computePRs(sessions).filter((p) => ymOf(p.date) === ym);
  const best = new Map<string, number>();
  for (const p of prs) if (p.kind === 'weight') best.set(p.exerciseId, Math.max(best.get(p.exerciseId) ?? 0, p.value));
  const records = [...best.entries()]
    .map(([id, value]) => ({ name: exerciseById(id)?.name ?? id, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  const freq = new Map<string, number>();
  for (const s of inM) freq.set(s.exerciseId, (freq.get(s.exerciseId) ?? 0) + 1);
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
  const minutes = ws.reduce((n, w) => n + workoutMs(w) / 60000, 0);
  return {
    running: ym === ymOf(toDateKey()),
    ym, year: y, month: m - 1,
    workouts: ws.length,
    sets: inM.reduce((n, s) => n + workSets(s.sets).length, 0),
    tons, prevTons, minutes,
    days: ws.map((w) => ({ date: w.date, color: templateById(w.typeId).color })),
    records,
    prCount: prs.length,
    topExercise: top ? exerciseById(top[0])?.name ?? null : null,
  };
}

export function monthName(year: number, month: number) {
  const s = new Date(year, month, 1).toLocaleString(locale(), { month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const W = 1080;
const H = 1920;
const BG = '#07070B';
const INK = '#F5F5F7';
const MUTED = '#A1A1AA';
const FAINT = '#55555F';

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('rgb(', 'rgba(').replace(')', `,${a})`));
  g.addColorStop(1, color.replace('rgb(', 'rgba(').replace(')', ',0)'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

const hexRgb = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return `rgb(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`;
};
const withA = (h: string, a: number) => hexRgb(h).replace('rgb(', 'rgba(').replace(')', `,${a})`);

/** Малює картинку для сторіс 1080×1920 і повертає canvas */
/** Напис VIRTUS картинкою: той самий, що в шапці застосунку */
async function drawWordmark(ctx: CanvasRenderingContext2D, x: number, y: number, h: number) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const m: any = require('../assets/wordmark.png');
    const src = typeof m === 'string' ? m : m?.uri ?? m?.default ?? '';
    const img = new Image();
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(); img.src = src; });
    ctx.drawImage(img, x, y, (h * img.width) / img.height, h);
  } catch {
    ctx.fillStyle = '#F4F4F2';
    ctx.fillText('VIRTUS', x, y + h);
  }
}

const P_INK = '#17120B';
const P_RED = '#8E1512';
const P_MUTED = '#5A4A32';
const GOLD = '#D8B25A';
const L_INK = '#F3EADB';
const L_MUTED = '#B5A98F';

async function loadAsset(m: any): Promise<HTMLImageElement | null> {
  try {
    const src = typeof m === 'string' ? m : m?.uri ?? m?.default ?? '';
    const img = new Image();
    await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(); img.src = src; });
    return img;
  } catch { return null; }
}

/** Тло карток: Цезар на пергаменті, знизу темна панель під цифри і смуга з назвою */
async function caesarBg(ctx: CanvasRenderingContext2D, panelTop: number) {
  ctx.fillStyle = '#E2C58C';
  ctx.fillRect(0, 0, W, H);
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const img = await loadAsset(require('../assets/caesar-card.jpg'));
  if (img) ctx.drawImage(img, 0, 0, W, (W * img.height) / img.width);
  const g = ctx.createLinearGradient(0, panelTop - 170, 0, panelTop + 40);
  g.addColorStop(0, 'rgba(12,10,7,0)');
  g.addColorStop(1, 'rgba(12,10,7,0.97)');
  ctx.fillStyle = g;
  ctx.fillRect(0, panelTop - 170, W, 211);
  ctx.fillStyle = 'rgba(12,10,7,0.97)';
  ctx.fillRect(0, panelTop + 40, W, H - panelTop - 40);
  ctx.fillStyle = '#070503';
  ctx.fillRect(0, H - 112, W, 112);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, H - 112, W, 3);
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const wm = await loadAsset(require('../assets/wordmark.png'));
  if (wm) {
    const h = 58;
    const w = (h * wm.width) / wm.height;
    ctx.drawImage(wm, (W - w) / 2, H - 112 + 29, w, h);
  }
}

/** Найбільший кегль, з яким напис влазить у ширину */
function fitPx(ctx: CanvasRenderingContext2D, text: string, max: number, px: number, mk: (px: number) => string) {
  for (; px > 60; px -= 6) {
    ctx.font = mk(px);
    if (ctx.measureText(text).width <= max) break;
  }
  ctx.font = mk(px);
  return px;
}

function goldFill(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const g = ctx.createLinearGradient(x, y - 200, x + 520, y);
  g.addColorStop(0, '#F1DDA0');
  g.addColorStop(1, GOLD);
  return g;
}

export async function drawMonthCard(s: MonthStats, who?: string, honor?: string): Promise<HTMLCanvasElement> {
  try {
    await Promise.all(['800 100px PDisplay', '700 40px PDisplaySemi', '700 40px PBody', '500 40px PBody'].map((f) => (document as any).fonts?.load(f, 'Аа0')));
  } catch { /* без шрифту теж намалюємо */ }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const D = (w: number, px: number) => `${w} ${px}px PDisplay, -apple-system, system-ui, sans-serif`;
  const B = (w: number, px: number) => `${w} ${px}px PBody, -apple-system, system-ui, sans-serif`;
  const X = 90;

  await caesarBg(ctx, 1000);
  ctx.textBaseline = 'alphabetic';

  // Угорі на пергаменті: місяць і рік
  ctx.font = B(700, 30);
  ctx.fillStyle = P_MUTED;
  ctx.textAlign = 'right';
  ctx.fillText(who ? fit(ctx, who, 460) : tr("Підсумок місяця"), W - X, 124);
  ctx.textAlign = 'left';
  const mName = monthName(s.year, s.month).toUpperCase();
  fitPx(ctx, mName, W - 2 * X, 168, (px) => D(800, px));
  ctx.fillStyle = P_INK;
  ctx.fillText(mName, X - 6, 300);
  ctx.font = D(800, 76);
  ctx.fillStyle = P_RED;
  ctx.fillText(String(s.year), X, 392);
  if (honor) {
    const yw = ctx.measureText(String(s.year)).width;
    ctx.font = D(800, 54);
    ctx.fillStyle = P_INK;
    ctx.fillText(`· ${honor.toUpperCase()}`, X + yw + 22, 392);
  }

  // Панель: тоннаж ліворуч, календар праворуч
  const cell = 50;
  const gap = 8;
  const calW = 7 * cell + 6 * gap;
  const gx = W - X - calW;
  const tons = num(Math.round(toT(s.tons) * 10) / 10);
  const unit = tUnit();
  const leftW = gx - X - 40;
  ctx.font = D(800, 56);
  const uw = ctx.measureText(unit).width;
  fitPx(ctx, tons, leftW - uw - 14, 190, (px) => D(800, px));
  ctx.fillStyle = goldFill(ctx, X, 1250);
  ctx.fillText(tons, X - 6, 1250);
  const tw = ctx.measureText(tons).width;
  ctx.font = D(800, 56);
  ctx.fillStyle = L_INK;
  ctx.fillText(unit, X + tw + 8, 1250);
  ctx.font = B(700, 32);
  ctx.fillStyle = L_MUTED;
  ctx.fillText(tr("піднято за місяць"), X, 1304);
  if (s.prevTons > 0 && !s.running) {
    const d = Math.round(((s.tons - s.prevTons) / s.prevTons) * 100);
    ctx.font = B(800, 30);
    ctx.fillStyle = d >= 0 ? GOLD : '#FF6A5A';
    const line = tr("{0}{1}% проти минулого місяця", d >= 0 ? '+' : '−', Math.abs(d));
    const cut = line.lastIndexOf(' ', Math.floor(line.length * 0.62));
    if (ctx.measureText(line).width > leftW && cut > 0) {
      ctx.fillText(line.slice(0, cut), X, 1356);
      ctx.fillText(line.slice(cut + 1), X, 1396);
    } else ctx.fillText(line, X, 1356);
  }

  const top = 1076;
  const first = new Date(s.year, s.month, 1);
  const lead = (first.getDay() + 6) % 7;
  const nDays = new Date(s.year, s.month + 1, 0).getDate();
  const colorOf = new Map(s.days.map((d) => [d.date, d.color]));
  const wk = ({ en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], de: ['M', 'D', 'M', 'D', 'F', 'S', 'S'], pl: ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'], fr: ['L', 'M', 'M', 'J', 'V', 'S', 'D'], pt: ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] } as Record<string, string[]>)[prefs.lang] ?? ['П', 'В', 'С', 'Ч', 'П', 'С', 'Н'];
  ctx.font = B(700, 22);
  ctx.textAlign = 'center';
  wk.forEach((l, i) => { ctx.fillStyle = L_MUTED; ctx.fillText(l, gx + i * (cell + gap) + cell / 2, top + 22); });
  for (let d = 1; d <= nDays; d++) {
    const idx = lead + d - 1;
    const x = gx + (idx % 7) * (cell + gap);
    const y = top + 40 + Math.floor(idx / 7) * (cell + gap);
    const key = `${s.ym}-${String(d).padStart(2, '0')}`;
    const col = colorOf.get(key);
    rr(ctx, x, y, cell, cell, 13);
    ctx.fillStyle = col ? GOLD : 'rgba(243,234,219,0.07)';
    ctx.fill();
    ctx.font = D(800, 21);
    ctx.fillStyle = col ? '#120E08' : 'rgba(243,234,219,0.34)';
    ctx.fillText(String(d), x + cell / 2, y + cell / 2 + 8);
  }
  ctx.textAlign = 'left';

  // Цифри в ряд
  const stats: [string, string][] = [
    [String(s.workouts), pluralTr(s.workouts, 'тренування', 'тренування', 'тренувань')],
    [String(s.sets), pluralTr(s.sets, 'підхід', 'підходи', 'підходів')],
    [String(s.prCount), pluralTr(s.prCount, 'рекорд', 'рекорди', 'рекордів')],
  ];
  const cw = (W - 2 * X) / 3;
  stats.forEach(([n, l], i) => {
    ctx.font = D(800, 88);
    ctx.fillStyle = i === 2 ? GOLD : L_INK;
    ctx.fillText(n, X + i * cw, 1560);
    ctx.font = B(700, 28);
    ctx.fillStyle = L_MUTED;
    ctx.fillText(tr(l), X + i * cw, 1602);
  });
  ctx.fillStyle = 'rgba(216,178,90,0.28)';
  ctx.fillRect(X, 1636, W - 2 * X, 2);

  // Рекорди
  if (s.records.length) {
    ctx.font = B(800, 24);
    ctx.fillStyle = GOLD;
    ctx.fillText(tr("Найважчі рекорди").toUpperCase(), X, 1682);
    s.records.slice(0, 2).forEach((r, i) => {
      const y = 1734 + i * 54;
      const val = `${fmtW(r.value)} ${wUnit()}`;
      ctx.font = D(800, 40);
      const vw = ctx.measureText(val).width;
      ctx.fillStyle = GOLD;
      ctx.textAlign = 'right';
      ctx.fillText(val, W - X, y);
      ctx.textAlign = 'left';
      ctx.font = B(700, 32);
      ctx.fillStyle = L_INK;
      ctx.fillText(fit(ctx, r.name, W - 2 * X - vw - 40), X, y);
    });
  } else if (s.topExercise) {
    ctx.font = B(700, 32);
    ctx.fillStyle = L_MUTED;
    ctx.fillText(tr("Найчастіше: {0}", fit(ctx, s.topExercise, 700)), X, 1720);
  }
  return c;
}

/** Картка тренування: Цезар на пергаменті, цифри на темній панелі */
async function drawWorkoutParchment(d: WorkoutCardData, who?: string): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const D = (w: number, px: number) => `${w} ${px}px PDisplay, -apple-system, system-ui, sans-serif`;
  const B = (w: number, px: number) => `${w} ${px}px PBody, -apple-system, system-ui, sans-serif`;
  const X = 90;
  await caesarBg(ctx, 940);
  ctx.textBaseline = 'alphabetic';

  ctx.font = B(700, 30);
  ctx.fillStyle = P_MUTED;
  ctx.textAlign = 'right';
  ctx.fillText(who ? fit(ctx, `${who} · ${d.date}`, 700) : d.date, W - X, 124);
  ctx.textAlign = 'left';
  ctx.font = B(800, 36);
  ctx.fillStyle = P_RED;
  ctx.fillText(fit(ctx, d.kicker.toUpperCase(), W - 2 * X), X, 222);
  ctx.font = D(800, 96);
  ctx.fillStyle = P_INK;
  const lines: string[] = [];
  let cur = '';
  for (const w of d.title.toUpperCase().split(' ')) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > W - 2 * X && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(fit(ctx, l, W - 2 * X), X - 4, 326 + i * 100));

  const tons = num(Math.round(toT(d.kg / 1000) * 10) / 10);
  const unit = tUnit();
  ctx.font = D(800, 64);
  const uw = ctx.measureText(unit).width;
  fitPx(ctx, tons, W - 2 * X - uw - 16, 220, (px) => D(800, px));
  ctx.fillStyle = goldFill(ctx, X, 1170);
  ctx.fillText(tons, X - 8, 1170);
  const tw = ctx.measureText(tons).width;
  ctx.font = D(800, 64);
  ctx.fillStyle = L_INK;
  ctx.fillText(unit, X + tw + 12, 1170);
  ctx.font = B(700, 34);
  ctx.fillStyle = L_MUTED;
  ctx.fillText(fit(ctx, d.like ? `${tr("піднято за тренування")} · ${d.like}` : tr("піднято за тренування"), W - 2 * X), X, 1224);

  const stats: [string, string, string][] = [
    ...(d.duration ? [[d.duration, tr("тривалість"), L_INK] as [string, string, string]] : []),
    [String(d.sets), pluralTr(d.sets, 'підхід', 'підходи', 'підходів'), L_INK],
    [String(d.records), pluralTr(d.records, 'рекорд', 'рекорди', 'рекордів'), GOLD],
  ];
  const cw = (W - 2 * X) / stats.length;
  stats.forEach(([n, l, cl], i) => {
    ctx.font = D(800, 76);
    ctx.fillStyle = cl;
    ctx.fillText(fit(ctx, n, cw - 20), X + i * cw, 1356);
    ctx.font = B(700, 28);
    ctx.fillStyle = L_MUTED;
    ctx.fillText(tr(l), X + i * cw, 1398);
  });
  ctx.fillStyle = 'rgba(216,178,90,0.28)';
  ctx.fillRect(X, 1432, W - 2 * X, 2);

  const rows = 5;
  const more = d.items.length > rows;
  const shown = d.items.slice(0, more ? rows - 1 : rows);
  let y = 1494;
  shown.forEach((it) => {
    ctx.font = B(500, 28);
    ctx.fillStyle = it.pr ? GOLD : L_MUTED;
    const sets = fit(ctx, it.sets, 380);
    const sw = ctx.measureText(sets).width;
    ctx.textAlign = 'right';
    ctx.fillText(sets, W - X, y);
    ctx.textAlign = 'left';
    ctx.font = B(700, 32);
    ctx.fillStyle = L_INK;
    ctx.fillText(fit(ctx, (it.pr ? '★ ' : '') + it.name, W - 2 * X - sw - 30), X, y);
    y += 68;
  });
  if (more) {
    ctx.font = B(700, 28);
    ctx.fillStyle = L_MUTED;
    ctx.fillText(tr("і ще {0}", d.items.length - shown.length), X, y);
  }
  return c;
}

export type RankCardData = { n: number; kicker: string; name: string; latin: string; desc: string; perk: string; road: string; roman: string };

/** Картка нового рангу для сторіс: Цезар на пергаменті, ранг, шлях з десяти крапок */
export async function drawRankCard(d: RankCardData, who?: string): Promise<HTMLCanvasElement> {
  try {
    await Promise.all(['800 100px PDisplay', '700 40px PBody', '500 40px PBody'].map((f) => (document as any).fonts?.load(f, 'Аа0')));
  } catch { /* без шрифту теж намалюємо */ }
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const D = (w: number, px: number) => `${w} ${px}px PDisplay, -apple-system, system-ui, sans-serif`;
  const B = (w: number, px: number) => `${w} ${px}px PBody, -apple-system, system-ui, sans-serif`;
  const X = 90;
  await caesarBg(ctx, 980);
  ctx.textBaseline = 'alphabetic';
  ctx.font = B(700, 30);
  ctx.fillStyle = P_MUTED;
  ctx.textAlign = 'right';
  if (who) ctx.fillText(fit(ctx, who, 460), W - X, 124);
  ctx.textAlign = 'left';
  ctx.font = B(800, 34);
  ctx.fillStyle = P_RED;
  ctx.fillText(d.kicker.toUpperCase(), X, 196);
  const nm = d.name.toUpperCase();
  fitPx(ctx, nm, W - 2 * X, 190, (px) => D(800, px));
  ctx.fillStyle = P_INK;
  ctx.fillText(nm, X - 6, 400);
  ctx.font = `italic 700 50px ${'PBody, Georgia, serif'}`;
  ctx.fillStyle = P_RED;
  ctx.fillText(d.latin, X, 470);

  // великий римський знак рангу на панелі
  ctx.font = D(800, 230);
  ctx.fillStyle = goldFill(ctx, X, 1210);
  fitPx(ctx, d.roman, 360, 230, (px) => D(800, px));
  ctx.fillText(d.roman, X - 4, 1210);
  ctx.font = B(700, 34);
  ctx.fillStyle = L_INK;
  // опис у два рядки
  const words = d.desc.split(' ');
  const lines: string[] = [];
  let cur = '';
  const maxW = W - 2 * X;
  ctx.font = B(700, 36);
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, X, 1290 + i * 48));
  ctx.font = B(800, 32);
  ctx.fillStyle = GOLD;
  ctx.fillText(fit(ctx, `✓ ${d.perk}`, W - 2 * X), X, 1450);

  // шлях з десяти крапок
  const y = 1580;
  const x0 = X + 22;
  const x1 = W - X - 22;
  const step = (x1 - x0) / 9;
  ctx.fillStyle = 'rgba(243,234,219,0.18)';
  ctx.fillRect(x0, y - 2, x1 - x0, 4);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x0, y - 2, step * (d.n - 1), 4);
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  ctx.textAlign = 'center';
  for (let i = 0; i < 10; i++) {
    const x = x0 + i * step;
    const got = d.n >= i + 1;
    const now = d.n === i + 1;
    const r = now ? 26 : 19;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = got ? GOLD : '#0C0A07';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = got ? GOLD : i === 9 ? '#8A3A78' : 'rgba(243,234,219,0.35)';
    ctx.stroke();
    ctx.font = D(800, now ? 20 : 15);
    ctx.fillStyle = got ? '#1A1408' : L_MUTED;
    ctx.fillText(romans[i], x, y + (now ? 7 : 5));
  }
  ctx.textAlign = 'left';
  ctx.font = B(700, 30);
  ctx.fillStyle = L_MUTED;
  ctx.fillText(d.road, X, 1690);
  return c;
}

export type WorkoutCardData = {
  kicker: string;
  title: string;
  date: string;
  color: string;
  duration: string | null;
  sets: number;
  kg: number;
  records: number;
  items: { name: string; sets: string; pr: boolean }[];
  /** Жартівливе порівняння тоннажу: «Це як підняти слона» */
  like?: string | null;
  /** Без тла: щоб накласти на своє фото в сторіс */
  transparent?: boolean;
};

/** Картинка підсумку тренування для сторіс 1080×1920 */
export async function drawWorkoutCard(d: WorkoutCardData, who?: string): Promise<HTMLCanvasElement> {
  try {
    await Promise.all(['800 100px PDisplay', '700 40px PBody', '500 40px PBody'].map((f) => (document as any).fonts?.load(f, 'Аа0')));
  } catch { /* без шрифту теж намалюємо */ }
  if (!d.transparent) return drawWorkoutParchment(d, who);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const D = (w: number, px: number) => `${w} ${px}px PDisplay, -apple-system, system-ui, sans-serif`;
  const B = (w: number, px: number) => `${w} ${px}px PBody, -apple-system, system-ui, sans-serif`;
  const X = 90;
  const col = d.color.startsWith('#') ? d.color : '#FF8A3D';

  if (!d.transparent) {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    glow(ctx, 980, 140, 900, hexRgb(col), 0.36);
    glow(ctx, 60, 1600, 900, hexRgb('#FFFFFF'), 0.05);
  } else {
    // на чужому фото текст має читатися: легка тінь під усім написаним
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 2;
  }
  ctx.textBaseline = 'alphabetic';

  ctx.font = D(800, 54);
  await drawWordmark(ctx, X, 106, 48);
  ctx.font = B(700, 32);
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'right';
  ctx.fillText(who ? fit(ctx, who, 460) : d.date, W - X, 148);
  ctx.textAlign = 'left';

  ctx.font = B(800, 40);
  ctx.fillStyle = col;
  ctx.fillText(fit(ctx, d.kicker, W - 2 * X), X, 300);
  ctx.font = D(800, 92);
  ctx.fillStyle = INK;
  // назва в 1-2 рядки
  const words = d.title.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > W - 2 * X && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(fit(ctx, l, W - 2 * X), X - 4, 400 + i * 100));
  let y = 400 + Math.min(2, lines.length) * 100 - 20;
  if (who) {
    ctx.font = B(700, 34);
    ctx.fillStyle = MUTED;
    ctx.fillText(d.date, X, y + 10);
    y += 40;
  }

  // тоннаж
  y += 230;
  const tons = num(Math.round(toT(d.kg / 1000) * 10) / 10);
  ctx.font = D(800, 230);
  const g = ctx.createLinearGradient(X, y - 200, X + 700, y);
  g.addColorStop(0, '#D8B25A');
  g.addColorStop(1, '#F1DDA0');
  ctx.fillStyle = g;
  ctx.fillText(tons, X - 8, y);
  const tw = ctx.measureText(tons).width;
  ctx.font = D(800, 64);
  ctx.fillStyle = INK;
  ctx.fillText(tUnit(), X + tw + 14, y);
  ctx.font = B(700, 36);
  ctx.fillStyle = MUTED;
  ctx.fillText(fit(ctx, d.like ? `${tr("піднято за тренування")} · ${d.like}` : tr("піднято за тренування"), W - 2 * X), X, y + 56);

  // цифри
  y += 190;
  const stats: [string, string, string][] = [
    ...(d.duration ? [[d.duration, tr("тривалість"), INK] as [string, string, string]] : []),
    [String(d.sets), pluralTr(d.sets, 'підхід', 'підходи', 'підходів'), INK],
    [String(d.records), pluralTr(d.records, 'рекорд', 'рекорди', 'рекордів'), '#D8B25A'],
  ];
  const cw = (W - 2 * X) / stats.length;
  stats.forEach(([n, l, cl], i) => {
    ctx.font = D(800, 74);
    ctx.fillStyle = cl;
    ctx.fillText(fit(ctx, n, cw - 20), X + i * cw, y);
    ctx.font = B(700, 30);
    ctx.fillStyle = MUTED;
    ctx.fillText(tr(l), X + i * cw, y + 44);
  });

  // вправи
  y += 120;
  const maxItems = Math.max(1, Math.floor((H - 90 - y) / 108));
  const shown = d.items.slice(0, maxItems);
  shown.forEach((it) => {
    rr(ctx, X - 20, y, W - 2 * X + 40, 92, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.font = B(700, 34);
    ctx.fillStyle = INK;
    const star = it.pr ? '★ ' : '';
    ctx.fillText(fit(ctx, star + it.name, W - 2 * X - 20), X + 6, y + 42);
    ctx.font = B(500, 28);
    ctx.fillStyle = it.pr ? '#D8B25A' : MUTED;
    ctx.fillText(fit(ctx, it.sets, W - 2 * X - 20), X + 6, y + 78);
    y += 108;
  });
  if (d.items.length > shown.length) {
    ctx.font = B(700, 30);
    ctx.fillStyle = MUTED;
    ctx.fillText(tr("і ще {0}", d.items.length - shown.length), X, y + 20);
  }
  return c;
}

export async function shareCanvas(c: HTMLCanvasElement, name: string): Promise<'shared' | 'saved' | 'failed'> {
  const blob: Blob | null = await new Promise((res) => c.toBlob(res, 'image/png'));
  if (!blob) return 'failed';
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as any;
  try {
    if (nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file] });
      return 'shared';
    }
  } catch (e: any) {
    if (e?.name === 'AbortError') return 'shared';
  }
  return saveCanvas(c, name, blob);
}

export function saveCanvas(c: HTMLCanvasElement, name: string, blob?: Blob): 'saved' {
  const url = blob ? URL.createObjectURL(blob) : c.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (blob) setTimeout(() => URL.revokeObjectURL(url), 3000);
  return 'saved';
}

export { fromDateKey };
