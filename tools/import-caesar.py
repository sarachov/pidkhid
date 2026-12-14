# Бере ZIP з анімаціями з ChatGPT і підключає їх у застосунок.
#   python3 -I tools/import-caesar.py ~/Downloads/CAESAR_GYM_animations.zip
# Часто замість анімації там одна картинка, порізана на сітку 3×2: такі склеюємо назад.
import io, os, re, sys, zipfile
from PIL import Image, ImageChops, ImageStat

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(R, 'assets/ex-caesar')
ids = set(re.findall(r"\{ id: '([^']+)'", open(R + '/src/data/exercises.ts').read()))

def small(im): return im.convert('L').resize((32, 32))

def is_animation(fr):
    # у справжній анімації перший і останній кадр майже однакові (рух по колу)
    return ImageStat.Stat(ImageChops.difference(small(fr[0]), small(fr[-1]))).mean[0] < 9

def poses(fr):
    # пози одного руху схожі між собою; шматки однієї порізаної картинки — зовсім різні
    d = [ImageStat.Stat(ImageChops.difference(small(fr[i]), small(fr[i + 1]))).mean[0] for i in range(len(fr) - 1)]
    return sum(d) / len(d) < 18

def corner(im):
    # колір тла з кутів: ним заливаємо поля навколо картинки
    w, h = im.size; k = max(4, w // 20)
    px = [ImageStat.Stat(im.crop(b).convert('RGB')).mean for b in ((0, 0, k, k), (w - k, 0, w, k), (0, h - k, k, h), (w - k, h - k, w, h))]
    return '#%02X%02X%02X' % tuple(int(sum(c[i] for c in px) / 4) for i in range(3))

BIG = 440
THUMB = os.path.join(OUT, 't')
os.makedirs(THUMB, exist_ok=True)
class Folder:
    def __init__(self, d): self.d = d
    def namelist(self): return [f for f in os.listdir(self.d) if os.path.isfile(os.path.join(self.d, f))]
    def read(self, n): return open(os.path.join(self.d, n), 'rb').read()

z = Folder(sys.argv[1]) if os.path.isdir(sys.argv[1]) else zipfile.ZipFile(sys.argv[1])
anim, still, skipped = [], [], []
for n in z.namelist():
    name, ext = os.path.splitext(os.path.basename(n))
    if ext.lower() not in ('.webp', '.png', '.jpg') or n.startswith(('__MACOSX', 'extra/')) or '/extra/' in n:
        continue
    if name not in ids:
        skipped.append(name); continue
    im = Image.open(io.BytesIO(z.read(n)))
    fr = []
    for k in range(getattr(im, 'n_frames', 1)):
        im.seek(k); fr.append(im.convert('RGB').copy())
    for old in ('.jpg', '.webp'):
        if os.path.exists(f'{OUT}/{name}{old}'): os.remove(f'{OUT}/{name}{old}')
    if len(fr) > 1 and poses(fr):
        if not is_animation(fr): fr = fr + fr[-2:0:-1]  # рух не замкнений: граємо туди й назад
        fr = [f.resize((BIG, round(BIG * f.height / f.width)), Image.LANCZOS) for f in fr]
        fr[0].save(f'{OUT}/{name}.webp', save_all=True, append_images=fr[1:], duration=im.info.get('duration', 220) or 220, loop=0, quality=72, method=6)
        pic = fr[0]; anim.append(name)
    else:
        if len(fr) == 6:
            w, h = fr[0].size
            pic = Image.new('RGB', (w * 3, h * 2))
            for k in range(6): pic.paste(fr[k], ((k % 3) * w, (k // 3) * h))
        else:
            pic = fr[0]
        pic.thumbnail((900, 900), Image.LANCZOS)
        pic.save(f'{OUT}/{name}.jpg', quality=84); still.append(name)
    t = pic.copy(); t.thumbnail((320, 320), Image.LANCZOS)
    t.save(f'{THUMB}/{name}.jpg', quality=78)

have = sorted(f for f in os.listdir(OUT) if f.endswith(('.jpg', '.webp')))
# старі картинки без мініатюри
for f in have:
    name = os.path.splitext(f)[0]
    if not os.path.exists(f'{THUMB}/{name}.jpg'):
        t = Image.open(f'{OUT}/{f}'); t.seek(0) if getattr(t, 'n_frames', 1) > 1 else None
        t = t.convert('RGB'); t.thumbnail((320, 320), Image.LANCZOS); t.save(f'{THUMB}/{name}.jpg', quality=78)
def ratio(f):
    w, h = Image.open(f'{OUT}/{f}').size
    return round(w / h, 3)
def bg(f):
    return corner(Image.open(f'{THUMB}/{os.path.splitext(f)[0]}.jpg'))
open(R + '/src/data/exerciseCaesar.ts', 'w').write(
    "// Картинки вправ із Цезарем. Файл пишуть tools/import-caesar.py і tools/caesar-exercises.mjs — руками не міняти.\n"
    "export const CAESAR: Record<string, number> = {\n"
    + ''.join(f"  '{os.path.splitext(f)[0]}': require('../../assets/ex-caesar/{f}'),\n" for f in have)
    + "};\n/** Маленька нерухома копія для списків */\nexport const CAESAR_THUMB: Record<string, number> = {\n"
    + ''.join(f"  '{os.path.splitext(f)[0]}': require('../../assets/ex-caesar/t/{os.path.splitext(f)[0]}.jpg'),\n" for f in have)
    + "};\n/** Ширина до висоти */\nexport const CAESAR_RATIO: Record<string, number> = {\n"
    + ''.join(f"  '{os.path.splitext(f)[0]}': {ratio(f)},\n" for f in have)
    + "};\n/** Колір тла картинки: ним заливаємо поля */\nexport const CAESAR_TONE: Record<string, string> = {\n"
    + ''.join(f"  '{os.path.splitext(f)[0]}': '{bg(f)}',\n" for f in have)
    + "};\n/** Рухається (анімація), а не одна картинка */\nexport const CAESAR_MOVES: Record<string, true> = {\n"
    + ''.join(f"  '{os.path.splitext(f)[0]}': true,\n" for f in have if f.endswith('.webp')) + "};\n")
print(f'анімацій {len(anim)}\nкартинок {len(still)}: {still}\nпропущено {skipped}\nразом у застосунку {len(have)}')
