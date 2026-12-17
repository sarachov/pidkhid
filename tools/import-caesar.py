# Збирає анімації вправ із Цезарем для застосунку.
#   python3 -I tools/import-caesar.py <папка або zip> [ще одна — її файли мають перевагу]
# Дописує нові поверх наявних: вправи, яких у джерелі нема, лишаються як були.
# Беремо лише справжні анімації. Файл, де одна картинка порізана на 6 шматків, не беремо:
# для такої вправи застосунок показує старий рух на пергаменті.
# Ручні правки (порядок кадрів, зсув кадрів, що не брати) — tools/caesar-fixes.json.
import io, json, os, re, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageChops, ImageOps, ImageStat

T = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(T, '..')
OUT = os.path.join(R, 'assets/ex-caesar'); THUMB = os.path.join(OUT, 't')
BIG, SMALL = 480, 240
ids = set(re.findall(r"\{ id: '([^']+)'", open(R + '/src/data/exercises.ts').read()))
fix = json.load(open(T + '/caesar-fixes.json'))

small = lambda im: im.convert('L').resize((32, 32))
diff = lambda a, b: ImageStat.Stat(ImageChops.difference(small(a), small(b))).mean[0]
moves = lambda fr: len(fr) > 1 and sum(diff(a, b) for a, b in zip(fr, fr[1:])) / (len(fr) - 1) < 18

def files(src):
    if os.path.isdir(src):
        for f in os.listdir(src): yield f, (lambda f=f: open(os.path.join(src, f), 'rb').read())
    else:
        z = zipfile.ZipFile(src)
        for f in z.namelist():
            if not f.startswith('__MACOSX'): yield f, (lambda f=f: z.read(f))

found = {}
for src in sys.argv[1:]:
    for f, read in files(src):
        name, ext = os.path.splitext(os.path.basename(f))
        if ext.lower() in ('.webp', '.gif'): found[name] = read

def move(im, dx, dy):
    # зсуваємо кадр; порожній край заповнюємо відбитим тлом
    if not (dx or dy): return im
    w, h = im.size; o = im.copy()
    if dx: o.paste(ImageOps.mirror(im).crop((0, 0, w, h)), (dx - w if dx > 0 else w + dx, 0))
    if dy: o.paste(ImageOps.flip(im), (0, dy - h if dy > 0 else h + dy))
    o.paste(im, (dx, dy)); return o

def tone(im):
    w, h = im.size; k = w // 20
    px = [ImageStat.Stat(im.crop(b)).mean for b in ((0, 0, k, k), (w - k, 0, w, k), (0, h - k, k, h), (w - k, h - k, w, h))]
    return '#%02X%02X%02X' % tuple(int(sum(c[i] for c in px) / 4) for i in range(3))

def save(fr, size, path, q):
    fr = [f.resize((size, size), Image.LANCZOS) for f in fr]
    # ритм: затримка на початку й у крайній точці руху, між ними швидше
    peak = max(range(len(fr)), key=lambda i: diff(fr[0], fr[i]))
    ms = [340 if i == 0 else 440 if i == peak else 180 for i in range(len(fr))]
    fr[0].save(path, save_all=True, append_images=fr[1:], duration=ms, loop=0, quality=q, method=4)

def one(job):
    name, raw = job
    im = Image.open(io.BytesIO(raw)); fr = []
    for k in range(im.n_frames): im.seek(k); fr.append(im.convert('RGB').copy())
    if not moves(fr): return name, None
    if name in fix['shift']: fr = [move(f, *d) for f, d in zip(fr, fix['shift'][name])]
    if name in fix['order']: fr = [fr[i] for i in fix['order'][name]]
    w, h = fr[0].size; s = min(w, h)
    x, y = (w - s) // 2, (h - s) // 2
    fr = [f.crop((x, y, x + s, y + s)) for f in fr]
    save(fr, BIG, f'{OUT}/{name}.webp', 76); save(fr, SMALL, f'{THUMB}/{name}.webp', 70)
    return name, tone(fr[0])

os.makedirs(THUMB, exist_ok=True)
TS = R + '/src/data/exerciseCaesar.ts'
old = dict(re.findall(r"'([^']+)': '(#[0-9A-F]{6})'", open(TS).read())) if os.path.exists(TS) else {}
skipped = sorted(n for n in found if n not in ids or n in fix['skip'])
jobs = [(n, found[n]()) for n in sorted(found) if n not in skipped]
with ThreadPoolExecutor(8) as ex: got = list(ex.map(one, jobs))
new = {n: t for n, t in got if t}; tones = dict(sorted({**old, **new}.items())); still = [n for n, t in got if not t]

rows = lambda f: ''.join(f"  '{n}': {f(n)},\n" for n in tones)
open(TS, 'w').write(
    "// Анімації вправ із Цезарем. Файл пише tools/import-caesar.py — руками не міняти.\n"
    "export const CAESAR: Record<string, number> = {\n" + rows(lambda n: f"require('../../assets/ex-caesar/{n}.webp')")
    + "};\n/** Той самий рух, легший файл для списків */\nexport const CAESAR_THUMB: Record<string, number> = {\n"
    + rows(lambda n: f"require('../../assets/ex-caesar/t/{n}.webp')")
    + "};\n/** Колір тла картинки */\nexport const CAESAR_TONE: Record<string, string> = {\n" + rows(lambda n: f"'{tones[n]}'") + "};\n")
print(f'анімацій {len(tones)}, з них замінено {len(new.keys() & old.keys())}, додано {len(new.keys() - old.keys())}\nбез руху {len(still)}: {still}\nне взято {skipped}')
