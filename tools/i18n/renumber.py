"""Çeviri dosyalarının sıra numaralarını yeniden eşler (birleştirmede src_en.json sırası kayınca).

Her `<lang>/<etiket>.txt` dosyasındaki `sıra|çeviri` satırları, `<etiket>.en.txt` yan dosyasındaki
`sıra|İngilizce` kaydıyla İngilizce metne bağlanır; metnin src_en.json içindeki YENİ yeri bulunur ve
tüm dillerde sıra numarası güncellenir. Yan dosya da yeni numaralarla yeniden yazılır (tekrar çalıştırmak güvenli).

Kullanım (birleştirmeden sonra):
  python3 tools/i18n/extract.py && python3 tools/i18n/build.py   # yeni metinler src_en.json'a eklenir
  python3 tools/i18n/renumber.py zz_v40                         # numaraları düzelt
  python3 tools/i18n/build.py                                    # çevirilerle yeniden üret
"""
import json, os, sys

D = os.path.dirname(os.path.abspath(__file__)) + '/'
tag = sys.argv[1] if len(sys.argv) > 1 else 'zz_v40'
side = D + tag + '.en.txt'
src = json.load(open(D + 'src_en.json', encoding='utf-8'))
pos = {}
for i, s in enumerate(src):
    pos.setdefault(s, i)

old2en = {}
for line in open(side, encoding='utf-8'):
    line = line.rstrip('\n')
    if '|' in line:
        i, t = line.split('|', 1)
        old2en[int(i)] = t
remap, missing = {}, []
for i, en in old2en.items():
    if en in pos: remap[i] = pos[en]
    else: missing.append(en)
if missing:
    print('src_en.json içinde yok (önce extract.py + build.py çalıştır):', *missing[:10], sep='\n  ')
    sys.exit(1)

changed = 0
for lang in sorted(os.listdir(D)):
    f = D + lang + '/' + tag + '.txt'
    if not os.path.isfile(f): continue
    out = []
    for line in open(f, encoding='utf-8'):
        line = line.rstrip('\n')
        if '|' in line:
            i, t = line.split('|', 1)
            if i.strip().isdigit():
                n = remap.get(int(i))
                if n is None: print('eşlenemedi', lang, i); sys.exit(1)
                if n != int(i): changed += 1
                line = f'{n}|{t}'
        out.append(line)
    open(f, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
with open(side, 'w', encoding='utf-8') as fh:
    for i, en in sorted(old2en.items(), key=lambda kv: remap[kv[0]]):
        fh.write(f'{remap[i]}|{en}\n')
print(f'{tag}: {len(remap)} metin, {changed} satır yeniden numaralandı')
