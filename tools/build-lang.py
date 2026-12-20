# Збирає переклади застосунку з частин у src/lang/<мова>.ts.
#   python3 -I tools/build-lang.py tools/lang-src <мова>...
# Перевіряє, що в перекладі ті самі {0}, {1}; рядок із загубленою підстановкою не беремо (покажеться англійською).
import glob, json, os, re, sys
src, langs = sys.argv[1], sys.argv[2:]
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
keys = json.load(open(src + '/keys.json'))
fixes = json.load(open(os.path.join(R, 'tools/lang-fixes.json')))
ph = lambda s: sorted(re.findall(r'\{\d+\}', s))
for l in langs:
    ui, how, bad = {}, {}, []
    for f in sorted(glob.glob(f'{src}/out/{l}/ui-*.json')):
        for i, v in json.load(open(f)).items():
            k = keys[int(i)]
            if not isinstance(v, str) or ph(v) != ph(k) or (k.strip() and not v.strip()): bad.append(k); continue
            # пробіли по краях як в оригіналі
            lead, tail = k[:len(k) - len(k.lstrip(' '))], k[len(k.rstrip(' ')):]
            ui[k] = lead + v.strip(' ') + tail
    for f in sorted(glob.glob(f'{src}/out/{l}/how-*.json')):
        for i, v in json.load(open(f)).items():
            if isinstance(v, list) and v and all(isinstance(x, str) and x.strip() for x in v): how[i] = v
    ui.update({k: v for k, v in fixes.get(l, {}).items() if k in keys})  # ручні правки: tools/lang-fixes.json
    row = lambda k, v: f'  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)},\n'
    open(f'{R}/src/lang/{l}.ts', 'w').write(
        f"// Переклад: {l}. Файл пише tools/build-lang.py — руками не міняти. Ключ: український текст.\n"
        f"export const {l}: Record<string, string> = {{\n" + ''.join(row(k, ui[k]) for k in keys if k in ui) + "};\n"
        f"/** Як виконувати вправу, кроки */\nexport const {l}How: Record<string, string[]> = {{\n" + ''.join(row(k, how[k]) for k in how) + "};\n")
    print(l, 'рядків', len(ui), 'з', len(keys), '· не взято', len(bad), '· вправ з описом', len(how)); [print('   ', b[:90]) for b in bad[:12]]
