#!/usr/bin/env python3
"""App Store Connect mağaza bilgilerini store/asc/metadata.json'dan doldurur.

Her dil için: ad, alt başlık, gizlilik URL'si (uygulama bilgisi) ve açıklama, anahtar kelimeler,
tanıtım metni, yenilikler, destek/pazarlama URL'si (düzenlenebilir sürüm). İstenirse ekran görüntüsü yükler.

Ortam değişkenleri: ASC_KEY_P8 (.p8 içeriği), ASC_KEY_ID, ASC_ISSUER_ID
Seçenekler: --version 1.0.6 (düzenlenebilir sürüm yoksa oluşturur), --screens (boş setlere görsel yükle),
            --replace-screens (mevcut görselleri silip yeniden yükle), --dry-run
"""
import argparse, hashlib, json, os, re, sys, time
from pathlib import Path

import jwt
import requests

BUNDLE = 'app.vercel.starfoot.twa'
API = 'https://api.appstoreconnect.apple.com'
ROOT = Path(__file__).resolve().parents[2]
EDITABLE = {'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'}
# ekran görüntüsü setleri: App Store görüntü türü -> klasör
SCREENS = {'APP_IPHONE_67': 'store/premium/ios', 'APP_IPHONE_61': 'store/premium/ios-1206x2622',
           'APP_IPAD_PRO_3GEN_129': 'store/premium/ipad'}
# dil -> görsel dosya öneki (yoksa İngilizce)
# kendi dilinde görseli olan diller; diğerleri (en-US, en-GB, nl-NL) İngilizce görseller
SHOT_PREFIX = {'tr': 'tr', 'es-ES': 'es', 'es-MX': 'es', 'de-DE': 'de', 'fr-FR': 'fr', 'pt-BR': 'pt', 'pt-PT': 'pt', 'ja': 'ja', 'zh-Hans': 'zh'}


def shot_files(folder, pre):
    # PNG ya da JPEG (App Store ikisini de kabul eder); dosya adına göre sıralı
    d = ROOT / folder
    return sorted([*d.glob(f'{pre}-*.png'), *d.glob(f'{pre}-*.jpg')], key=lambda f: f.name)


class ASC:
    def __init__(self, dry):
        self.dry = dry
        self.key = os.environ['ASC_KEY_P8']
        self.kid = os.environ['ASC_KEY_ID']
        self.iss = os.environ['ASC_ISSUER_ID']
        self._tok, self._exp = None, 0

    def token(self):
        if time.time() > self._exp - 60:
            self._exp = int(time.time()) + 15 * 60
            self._tok = jwt.encode({'iss': self.iss, 'exp': self._exp, 'aud': 'appstoreconnect-v1'}, self.key,
                                   algorithm='ES256', headers={'kid': self.kid, 'typ': 'JWT'})
        return self._tok

    def req(self, method, path, body=None, params=None, write=False):
        if write and self.dry:
            print(f'   [deneme] {method} {path} {json.dumps(body, ensure_ascii=False)[:160] if body else ""}')
            return {'data': {'id': 'DRY', 'attributes': {}}}
        # Apple'ın sunucusu zaman zaman bir dakikadan uzun yanıtsız kalıyor: birkaç kez yeniden dene
        # Apple'ın sunucusu zaman zaman yanıtsız kalıyor ya da 5xx dönüyor: artan aralıklarla yeniden dene
        for i in range(6):
            wait = 15 * (i + 1)
            try:
                r = requests.request(method, API + path, params=params, json=body, timeout=120,
                                     headers={'Authorization': 'Bearer ' + self.token(), 'Content-Type': 'application/json'})
            except (requests.Timeout, requests.ConnectionError) as err:
                if i == 5:
                    raise RuntimeError(f'{method} {path} -> yanıt yok ({err.__class__.__name__})')
                print(f'   … {method} yanıt vermedi, {wait} sn sonra yeniden deneniyor')
                time.sleep(wait)
                continue
            if r.status_code < 500 or i == 5:
                break
            print(f'   … {method} sunucu hatası {r.status_code}, {wait} sn sonra yeniden deneniyor')
            time.sleep(wait)
        if r.status_code >= 400:
            try:
                errs = r.json().get('errors', [])
                msg = '; '.join(f"{e.get('title')}: {e.get('detail')}" for e in errs)
                # Apple asıl nedeni meta.associatedErrors içinde verir (ör. eksik yaş derecelendirmesi)
                for e in errs:
                    for k, lst in ((e.get('meta') or {}).get('associatedErrors') or {}).items():
                        msg += ' || ' + k.split('/')[-1] + ': ' + '; '.join(f"{x.get('code')} {x.get('detail') or x.get('title')}" for x in lst)[:600]
            except Exception:
                msg = r.text[:500]
            raise RuntimeError(f'{method} {path} -> {r.status_code} {msg}')
        return r.json() if r.content else {}

    def get(self, path, **params):
        return self.req('GET', path, params=params)


# ---------- Yayın: inceleme bekleyen eski sürümü geri çek, derlemeyi bağla, kademeli yayın, incelemeye gönder ----------
PENDING = {'WAITING_FOR_REVIEW', 'IN_REVIEW', 'READY_FOR_REVIEW'}


def cancel_pending(asc, app_id, want, build_no=''):
    """Başka numaralı bir sürüm inceleme bekliyorsa başvurusunu geri çeker (sürüm yeniden düzenlenebilir olur)."""
    import time
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 20})['data']
    def stale(v):
        # başka numaralı sürüm ya da aynı sürüm ama farklı derlemeyle incelemede
        if v['attributes']['appStoreState'] not in PENDING:
            return False
        if v['attributes']['versionString'] != want:
            return True
        if not build_no:
            return False
        try:
            b = asc.get(f"/v1/appStoreVersions/{v['id']}/build").get('data')
        except RuntimeError:
            return False
        cur = b and b['attributes'].get('version')
        if cur and str(cur) != str(build_no):
            print(f"   {want} incelemede derleme {cur} ile; {build_no} ile yeniden gönderilecek")
            return True
        return False
    pend = [v for v in vs if stale(v)]
    if not pend:
        return
    ids = {v['id'] for v in pend}
    for v in pend:
        print(f"   {v['attributes']['versionString']} incelemede ({v['attributes']['appStoreState']}): başvuru geri çekiliyor")
    subs = asc.get('/v1/reviewSubmissions', **{'filter[app]': app_id, 'filter[platform]': 'IOS', 'limit': 10})['data']
    for sub in subs:
        if sub['attributes'].get('state') in ('WAITING_FOR_REVIEW', 'IN_REVIEW', 'READY_FOR_REVIEW'):
            asc.req('PATCH', f"/v1/reviewSubmissions/{sub['id']}", write=True, body={'data': {
                'type': 'reviewSubmissions', 'id': sub['id'], 'attributes': {'canceled': True}}})
            print(f"   başvuru {sub['id'][:8]} geri çekildi")
    for _ in range(24):
        time.sleep(10)
        vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 20})['data']
        if not any(v['attributes']['appStoreState'] in PENDING and v['id'] in ids for v in vs):
            print('   eski sürüm yeniden düzenlenebilir'); return
    sys.exit('Geri çekilen sürüm hâlâ düzenlenebilir değil; birkaç dakika sonra yeniden çalıştır.')


def gc_attach(asc, app_id, ver):
    """Game Center'ı sürüme bağlar ve henüz yayınlanmamış başarım/liderlik tablolarını bu sürümle incelemeye hazırlar."""
    try:
        det = asc.get(f'/v1/apps/{app_id}/gameCenterDetail').get('data')
    except RuntimeError:
        det = None
    if not det:
        print('   Game Center kaydı yok, atlandı'); return
    gid = det['id']
    try:
        cur = asc.get(f"/v1/appStoreVersions/{ver['id']}/gameCenterAppVersion").get('data')
    except RuntimeError:
        cur = None
    if not cur:
        try:
            asc.req('POST', '/v1/gameCenterAppVersions', write=True, body={'data': {'type': 'gameCenterAppVersions',
                'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver['id']}}}}})
            print('   Game Center sürüme bağlandı')
        except RuntimeError as err:
            print(f'   ! Game Center sürüme bağlanamadı: {err}')
    for kind, rel, typ in (('achievement', 'gameCenterAchievements', 'gameCenterAchievementReleases'), ('leaderboard', 'gameCenterLeaderboards', 'gameCenterLeaderboardReleases')):
        try:
            items = _all(asc, f'/v1/gameCenterDetails/{gid}/{rel}')
            done = {r['relationships'][rel[:-1]]['data']['id'] for r in _all(asc, f'/v1/gameCenterDetails/{gid}/{kind}Releases', include=rel[:-1]) if r.get('relationships', {}).get(rel[:-1], {}).get('data')}
        except RuntimeError as err:
            print(f'   ! {kind} listesi okunamadı: {err}'); continue
        n = 0
        for it in items:
            if it['id'] in done:
                continue
            try:
                asc.req('POST', f'/v1/{typ}', write=True, body={'data': {'type': typ, 'relationships': {
                    'gameCenterDetail': {'data': {'type': 'gameCenterDetails', 'id': gid}},
                    rel[:-1]: {'data': {'type': rel, 'id': it['id']}}}}})
                n += 1
            except RuntimeError as err:
                print(f'   ! {kind} {it["attributes"].get("referenceName", it["id"])}: {str(err)[:140]}')
        print(f'   Game Center {kind}: {n} yeni yayın kaydı ({len(items)} toplam)')


def release(asc, app_id, ver, build_no, prepare_only=False):
    """Sürüme derlemeyi bağlar, kademeli yayını açar ve incelemeye gönderir."""
    vs = ver['attributes'].get('versionString')
    bl = asc.get('/v1/builds', **{'filter[app]': app_id, 'filter[version]': str(build_no), 'filter[preReleaseVersion.version]': vs, 'limit': 5})['data']
    if not bl:
        sys.exit(f'{vs} için {build_no} numaralı derleme bulunamadı (TestFlight işlemesi bitmemiş olabilir).')
    b = bl[0]
    st = b['attributes'].get('processingState')
    print(f"• derleme {build_no}: {st}")
    if st != 'VALID':
        sys.exit('Derleme henüz işlenmedi; birkaç dakika sonra yeniden çalıştır.')
    if b['attributes'].get('usesNonExemptEncryption') is None:
        asc.req('PATCH', f"/v1/builds/{b['id']}", write=True, body={'data': {'type': 'builds', 'id': b['id'], 'attributes': {'usesNonExemptEncryption': False}}})
        print('   şifreleme beyanı: standart (muaf)')
    asc.req('PATCH', f"/v1/appStoreVersions/{ver['id']}/relationships/build", write=True, body={'data': {'type': 'builds', 'id': b['id']}})
    print('   derleme sürüme bağlandı')
    try:
        ph = asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionPhasedRelease").get('data')
    except RuntimeError:
        ph = None
    if not ph:
        asc.req('POST', '/v1/appStoreVersionPhasedReleases', write=True, body={'data': {'type': 'appStoreVersionPhasedReleases',
            'attributes': {'phasedReleaseState': 'ACTIVE'}, 'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver['id']}}}}})
        print('   kademeli yayın açıldı (7 gün)')
    else:
        print('   kademeli yayın zaten açık')
    gc_attach(asc, app_id, ver)
    if prepare_only:
        print(f'   {vs} ({build_no}) hazır: derleme bağlı, bilgiler dolu. İncelemeye gönderme ve satın alma ürünlerini seçme sana kaldı.')
        return
    # yeni satın alma ürünleri (ilk kez) sürümle birlikte incelemeye gider
    try:
        for it in asc.get(f'/v1/apps/{app_id}/inAppPurchasesV2', limit=50)['data']:
            if it['attributes'].get('state') == 'READY_TO_SUBMIT':
                try:
                    asc.req('POST', '/v1/inAppPurchaseSubmissions', write=True, body={'data': {'type': 'inAppPurchaseSubmissions',
                        'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': it['id']}}}}})
                    print(f"   satın alma ürünü incelemeye eklendi: {it['attributes'].get('productId')}")
                except RuntimeError as err:
                    print(f"   ! {it['attributes'].get('productId')} eklenemedi: {str(err)[:160]}")
            elif it['attributes'].get('state') == 'MISSING_METADATA':
                print(f"   ! {it['attributes'].get('productId')}: bilgi eksik, bu sürümle gönderilemiyor")
    except RuntimeError as err:
        print(f'   ! satın alma ürünleri okunamadı: {err}')
    subs = asc.get('/v1/reviewSubmissions', **{'filter[app]': app_id, 'filter[platform]': 'IOS', 'filter[state]': 'READY_FOR_REVIEW', 'limit': 5})['data']
    sub = subs[0] if subs else asc.req('POST', '/v1/reviewSubmissions', write=True, body={'data': {'type': 'reviewSubmissions',
        'attributes': {'platform': 'IOS'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']
    # yeni yüklenen ekran görüntüleri Apple'da işlenirken sürüm eklenemez (409): bekleyip yeniden dene
    for i in range(16):
        try:
            asc.req('POST', '/v1/reviewSubmissionItems', write=True, body={'data': {'type': 'reviewSubmissionItems', 'relationships': {
                'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sub['id']}},
                'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver['id']}}}}})
            break
        except RuntimeError as err:
            items = asc.get(f"/v1/reviewSubmissions/{sub['id']}/items").get('data', [])
            if items:
                print('   sürüm zaten başvuruda')
                break
            print(f'   sürüm henüz eklenemedi ({i + 1}/16): {err if i == 0 else str(err)[:160]}')
            if i == 15:
                sys.exit('Sürüm incelemeye eklenemedi; App Store Connect sayfasındaki uyarıyı kontrol et.')
            time.sleep(45)
    # hazır (taslağı tamamlanmış) uygulama içi etkinlikler de aynı başvuruyla incelemeye gider
    try:
        for e in asc.get(f'/v1/apps/{app_id}/appEvents', limit=50)['data']:
            if e['attributes'].get('eventState') not in ('READY_FOR_REVIEW',):
                continue
            try:
                asc.req('POST', '/v1/reviewSubmissionItems', write=True, body={'data': {'type': 'reviewSubmissionItems', 'relationships': {
                    'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sub['id']}},
                    'appEvent': {'data': {'type': 'appEvents', 'id': e['id']}}}}})
                print(f"   etkinlik incelemeye eklendi: {e['attributes'].get('referenceName')}")
            except RuntimeError as err:
                print(f"   ! etkinlik eklenemedi ({e['attributes'].get('referenceName')}): {str(err)[:160]}")
    except RuntimeError as err:
        print(f'   ! etkinlikler okunamadı: {err}')
    asc.req('PATCH', f"/v1/reviewSubmissions/{sub['id']}", write=True, body={'data': {'type': 'reviewSubmissions', 'id': sub['id'], 'attributes': {'submitted': True}}})
    print(f'   {vs} ({build_no}) incelemeye gönderildi')


def pick_version(asc, app_id, want):
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 20})['data']
    for v in vs:
        print(f"   sürüm {v['attributes']['versionString']}: {v['attributes']['appStoreState']}")
    ed = [v for v in vs if v['attributes']['appStoreState'] in EDITABLE]
    if ed:
        v = ed[0]
        # hiç yayınlanmamış düzenlenebilir sürüm farklı numaradaysa (ör. geri çekilen 1.0.7), istenen numaraya çevir
        if want and v['attributes']['versionString'] != want:
            print(f"   sürüm numarası değişiyor: {v['attributes']['versionString']} -> {want}")
            v = asc.req('PATCH', f"/v1/appStoreVersions/{v['id']}", write=True, body={'data': {
                'type': 'appStoreVersions', 'id': v['id'], 'attributes': {'versionString': want}}}).get('data', v)
        return v
    if not want:
        # uygulamadaki sürüm numarası (Xcode projesi): App Store sürümü bununla aynı olmalı
        m = re.search(r'MARKETING_VERSION = ([\d.]+);', (ROOT / 'app/ios/App/App.xcodeproj/project.pbxproj').read_text())
        want = m.group(1) if m else ''
    if any(v['attributes']['versionString'] == want for v in vs):
        sys.exit(f'{want} sürümü düzenlenebilir durumda değil (inceleniyor ya da yayında). Yeni bir sürüm numarasıyla çalıştır: --version 1.0.6')
    if not want:
        sys.exit('Düzenlenebilir sürüm yok; --version ile bir sürüm numarası ver.')
    print(f'   yeni sürüm oluşturuluyor: {want}')
    return asc.req('POST', '/v1/appStoreVersions', write=True, body={'data': {
        'type': 'appStoreVersions', 'attributes': {'platform': 'IOS', 'versionString': want},
        'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']


def pick_appinfo(asc, app_id):
    infos = asc.get(f'/v1/apps/{app_id}/appInfos')['data']
    for i in infos:
        st = i['attributes'].get('state') or i['attributes'].get('appStoreState')
        print(f"   uygulama bilgisi {i['id']}: {st}")
    live = {'READY_FOR_DISTRIBUTION', 'READY_FOR_SALE', 'REPLACED_WITH_NEW_INFO'}
    ed = [i for i in infos if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) not in live]
    return (ed or infos)[0]


def upsert(asc, kind, parent_rel, parent_type, parent_id, existing, loc, attrs):
    if loc in existing:
        asc.req('PATCH', f'/v1/{kind}/{existing[loc]}', write=True,
                body={'data': {'type': kind, 'id': existing[loc], 'attributes': attrs}})
        return existing[loc], 'güncellendi'
    d = asc.req('POST', f'/v1/{kind}', write=True, body={'data': {
        'type': kind, 'attributes': dict(attrs, locale=loc),
        'relationships': {parent_rel: {'data': {'type': parent_type, 'id': parent_id}}}}})['data']
    return d['id'], 'eklendi'


def upload_shots(asc, vloc_id, loc, replace):
    sets = {s['attributes']['screenshotDisplayType']: s for s in
            asc.get(f'/v1/appStoreVersionLocalizations/{vloc_id}/appScreenshotSets', limit=50)['data']} if vloc_id != 'DRY' else {}
    pre = SHOT_PREFIX.get(loc, 'en')
    for dtype, folder in SCREENS.items():
        files = shot_files(folder, pre) or shot_files(folder, 'en')
        if not files:
            continue
        s = sets.get(dtype)
        if s:
            cur = asc.get(f"/v1/appScreenshotSets/{s['id']}/appScreenshots", limit=20)['data']
            # yarıda kalmış yükleme (eksik sayı ya da yüklenmemiş/başarısız görsel) varsa seti baştan yükle
            bad = [c for c in cur if ((c['attributes'].get('assetDeliveryState') or {}).get('state')) in ('AWAITING_UPLOAD', 'FAILED', None)]
            # mağazadaki görseller yereldekilerden farklıysa (dil değişti ya da görsel yenilendi) seti değiştir
            local = sorted(hashlib.md5(f.read_bytes()).hexdigest() for f in files)
            remote = sorted((c['attributes'].get('sourceFileChecksum') or '') for c in cur)
            rep = replace
            # aynı görseller, farklı sıra (yerelde dosya adları değişti): yeniden yüklemeden yalnız sırayı düzelt
            lord = [hashlib.md5(f.read_bytes()).hexdigest() for f in files]
            rord = [(c['attributes'].get('sourceFileChecksum') or '') for c in cur]
            if cur and not rep and not bad and local == remote and lord != rord and len(set(lord)) == len(lord):
                ids = {(c['attributes'].get('sourceFileChecksum') or ''): c['id'] for c in cur}
                print(f'      {dtype}: sıra değişiyor -> ' + ', '.join(f.name for f in files))
                asc.req('PATCH', f"/v1/appScreenshotSets/{s['id']}/relationships/appScreenshots", write=True,
                        body={'data': [{'type': 'appScreenshots', 'id': ids[h]} for h in lord]})
                continue
            if cur and not rep and not bad and len(cur) == len(files) and local != remote:
                print(f'      {dtype}: görseller değişmiş, yenileniyor')
                rep = True
            if cur and not rep and not bad and len(cur) >= len(files):
                print(f'      {dtype}: {len(cur)} görsel zaten var, atlandı')
                continue
            if cur and not rep:
                print(f'      {dtype}: yarım kalmış ({len(cur)}/{len(files)}, {len(bad)} sorunlu), yeniden yükleniyor')
            for c in cur:
                asc.req('DELETE', f"/v1/appScreenshots/{c['id']}", write=True)
            set_id = s['id']
        else:
            set_id = asc.req('POST', '/v1/appScreenshotSets', write=True, body={'data': {
                'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': dtype},
                'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': vloc_id}}}}})['data']['id']
        for f in files:
            blob = f.read_bytes()
            d = asc.req('POST', '/v1/appScreenshots', write=True, body={'data': {
                'type': 'appScreenshots', 'attributes': {'fileName': f.name, 'fileSize': len(blob)},
                'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': set_id}}}}})['data']
            if asc.dry:
                continue
            for op in d['attributes']['uploadOperations']:
                part = blob[op['offset']:op['offset'] + op['length']]
                r = requests.request(op['method'], op['url'], data=part, timeout=120,
                                     headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
                r.raise_for_status()
            asc.req('PATCH', f"/v1/appScreenshots/{d['id']}", write=True, body={'data': {
                'type': 'appScreenshots', 'id': d['id'],
                'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(blob).hexdigest()}}})
        print(f'      {dtype}: {len(files)} görsel yüklendi ({files[0].name[:3]}…)')


def _upload_files(asc, set_id, files):
    for f in files:
        blob = f.read_bytes()
        d = asc.req('POST', '/v1/appScreenshots', write=True, body={'data': {
            'type': 'appScreenshots', 'attributes': {'fileName': f.name, 'fileSize': len(blob)},
            'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': set_id}}}}})['data']
        if asc.dry:
            continue
        for op in d['attributes']['uploadOperations']:
            part = blob[op['offset']:op['offset'] + op['length']]
            r = requests.request(op['method'], op['url'], data=part, timeout=120,
                                 headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
            r.raise_for_status()
        asc.req('PATCH', f"/v1/appScreenshots/{d['id']}", write=True, body={'data': {
            'type': 'appScreenshots', 'id': d['id'],
            'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(blob).hexdigest()}}})


# Ürün sayfası A/B testi (Product Page Optimization)
# list = mevcut testleri göster; shots = hikaye sırası ekran görüntüleri (store/premium/ios-story); icons = alternatif ikonlar (derlemede olmalı)
PPO_SHOTS = {'APP_IPHONE_67': 'store/premium/ios-story', 'APP_IPHONE_61': 'store/premium/ios-story-1206x2622'}
PPO_LOCALES = {'tr': 'tr', 'en-US': 'en', 'en-GB': 'en'}
PPO_ICONS = [('Kupali oyuncu', 'AppIcon-Hero'), ('Altin Yildiz', 'AppIcon-Star')]


def ppo(asc, app_id, kind):
    def safe(path, **params):
        try:
            return asc.get(path, **params)
        except RuntimeError as err:
            print(f'   ! {str(err)[:300]}')
            return {'data': []}
    exps = safe(f'/v1/apps/{app_id}/appStoreVersionExperimentsV2', limit=20).get('data', [])
    print(f'Mevcut A/B testleri: {len(exps)}')
    for e in exps:
        at = e['attributes']
        print(f"• {at.get('name')} | durum {at.get('state')} | trafik %{at.get('trafficProportion')} | başlangıç {at.get('startDate')} | bitiş {at.get('endDate')}")
        for t in safe(f"/v2/appStoreVersionExperiments/{e['id']}/appStoreVersionExperimentTreatments", limit=10).get('data', []):
            print(f"   - {t['attributes'].get('name')} ikon={t['attributes'].get('appIconName')}")
    if kind == 'list':
        return
    open_states = {'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'APPROVED', 'IN_PROGRESS'}
    name = {'shots': 'Ekran goruntusu: hikaye sirasi', 'icons': 'Ikon testi'}[kind]
    # Yarım kalan taslak (aynı adlı, henüz gönderilmemiş) varsa onu tamamla; başka açık test varsa dokunma
    mine = [e for e in exps if e['attributes'].get('name') == name and e['attributes'].get('state') == 'PREPARE_FOR_SUBMISSION']
    if mine:
        exp = mine[0]['id']
        print(f'Taslak test sürdürülüyor: {name} ({exp})')
    elif any(e['attributes'].get('state') in open_states for e in exps):
        print('Açık bir test zaten var; yenisi oluşturulmadı (Apple aynı anda tek test çalıştırır).')
        return
    else:
        exp = asc.req('POST', '/v2/appStoreVersionExperiments', write=True, body={'data': {
            'type': 'appStoreVersionExperiments', 'attributes': {'name': name, 'platform': 'IOS', 'trafficProportion': 50 if kind == 'shots' else 66},
            'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']['id']
        print(f'Test oluşturuldu: {name} ({exp})')
    have_t = {t['attributes'].get('name'): t['id'] for t in safe(f'/v2/appStoreVersionExperiments/{exp}/appStoreVersionExperimentTreatments', limit=10).get('data', [])} if exp != 'DRY' else {}
    treatments = [('Hikaye', None)] if kind == 'shots' else PPO_ICONS
    for tname, icon in treatments:
        tid = have_t.get(tname)
        if not tid:
            attrs = {'name': tname}
            if icon:
                attrs['appIconName'] = icon
            tid = asc.req('POST', '/v1/appStoreVersionExperimentTreatments', write=True, body={'data': {
                'type': 'appStoreVersionExperimentTreatments', 'attributes': attrs,
                'relationships': {'appStoreVersionExperimentV2': {'data': {'type': 'appStoreVersionExperiments', 'id': exp}}}}})['data']['id']
        print(f'   varyant: {tname}')
        if kind != 'shots':
            continue
        have_l = {l['attributes'].get('locale'): l['id'] for l in safe(f'/v1/appStoreVersionExperimentTreatments/{tid}/appStoreVersionExperimentTreatmentLocalizations', limit=50).get('data', [])} if tid != 'DRY' else {}
        for loc, pre in PPO_LOCALES.items():
            lid = have_l.get(loc) or asc.req('POST', '/v1/appStoreVersionExperimentTreatmentLocalizations', write=True, body={'data': {
                'type': 'appStoreVersionExperimentTreatmentLocalizations', 'attributes': {'locale': loc},
                'relationships': {'appStoreVersionExperimentTreatment': {'data': {'type': 'appStoreVersionExperimentTreatments', 'id': tid}}}}})['data']['id']
            # Apple yeni varyant diline mevcut görselleri kopyalıyor: o set varsa içini boşaltıp yeni sırayı yükle
            sets = {x['attributes']['screenshotDisplayType']: x['id'] for x in safe(f'/v1/appStoreVersionExperimentTreatmentLocalizations/{lid}/appScreenshotSets', limit=50).get('data', [])} if lid != 'DRY' else {}
            for dtype, folder in PPO_SHOTS.items():
                files = sorted((ROOT / folder).glob(f'{pre}-*.png'))
                if not files:
                    continue
                set_id = sets.get(dtype)
                if not set_id:
                    try:
                        set_id = asc.req('POST', '/v1/appScreenshotSets', write=True, body={'data': {
                            'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': dtype},
                            'relationships': {'appStoreVersionExperimentTreatmentLocalization': {'data': {'type': 'appStoreVersionExperimentTreatmentLocalizations', 'id': lid}}}}})['data']['id']
                    except RuntimeError as err:
                        m = re.search(r'already exists[^:]*: ([0-9a-f-]{36})', str(err))
                        if not m:
                            raise
                        set_id = m.group(1)
                if set_id == 'DRY':
                    print(f'      {loc} {dtype}: {len(files)} görsel (deneme)')
                    continue
                # Apple'ın kopyaladığı eski görseller arka planda gelebiliyor: set boş ve sabit kalana kadar temizle
                empty = 0
                for _ in range(20):
                    old = safe(f'/v1/appScreenshotSets/{set_id}/appScreenshots', limit=20).get('data', [])
                    for c in old:
                        asc.req('DELETE', f"/v1/appScreenshots/{c['id']}", write=True)
                    empty = empty + 1 if not old else 0
                    if empty >= 2:
                        break
                    time.sleep(3)
                _upload_files(asc, set_id, files)
                ids = [c['id'] for c in safe(f'/v1/appScreenshotSets/{set_id}/appScreenshots', limit=20).get('data', [])]
                print(f'      {loc} {dtype}: {len(files)} görsel yüklendi, sette {len(ids)} görsel var')
    print('Test hazır (taslak). Apple incelemesine bir sonraki sürümle ya da App Store Connect > Ürün Sayfası Optimizasyonu ekranından gönderilir.')


def upload_preview(asc, vloc_id, loc):
    # App Store tanıtım videosu (iPhone 6.9"/6.7", 886x1920): tr dili Türkçe, diğer diller İngilizce video
    f = ROOT / 'store/asc/preview' / ('preview-tr.mp4' if loc == 'tr' else 'preview-en.mp4')
    if not f.exists() or vloc_id == 'DRY':
        return
    sets = {s['attributes']['previewType']: s for s in asc.get(f'/v1/appStoreVersionLocalizations/{vloc_id}/appPreviewSets', limit=20)['data']}
    # 6,9"/6,7" ve 6,1"/6,3" iPhone'lar ayrı setler kullanır (6,1" için ayrı ekran görüntüsü setimiz var): ikisine de yüklenir
    for ptype in ('IPHONE_67', 'IPHONE_61'):
        _upload_preview_set(asc, vloc_id, sets.get(ptype), ptype, f)


def _upload_preview_set(asc, vloc_id, s, ptype, f):
    if s:
        for c in asc.get(f"/v1/appPreviewSets/{s['id']}/appPreviews", limit=10)['data']:
            st = (c['attributes'].get('assetDeliveryState') or {})
            print(f"      {ptype}: önceki video durumu {st.get('state')} {st.get('errors') or ''}")
            asc.req('DELETE', f"/v1/appPreviews/{c['id']}", write=True)
        set_id = s['id']
    else:
        set_id = asc.req('POST', '/v1/appPreviewSets', write=True, body={'data': {
            'type': 'appPreviewSets', 'attributes': {'previewType': ptype},
            'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': vloc_id}}}}})['data']['id']
    blob = f.read_bytes()
    d = asc.req('POST', '/v1/appPreviews', write=True, body={'data': {
        'type': 'appPreviews', 'attributes': {'fileName': f.name, 'fileSize': len(blob), 'mimeType': 'video/mp4', 'previewFrameTimeCode': '00:00:02:00'},
        'relationships': {'appPreviewSet': {'data': {'type': 'appPreviewSets', 'id': set_id}}}}})['data']
    if asc.dry:
        return
    for op in d['attributes']['uploadOperations']:
        part = blob[op['offset']:op['offset'] + op['length']]
        r = requests.request(op['method'], op['url'], data=part, timeout=300,
                             headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
        r.raise_for_status()
    asc.req('PATCH', f"/v1/appPreviews/{d['id']}", write=True, body={'data': {
        'type': 'appPreviews', 'id': d['id'],
        'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(blob).hexdigest()}}})
    print(f'      {ptype}: tanıtım videosu yüklendi ({f.name})')


# ---------- Ürün sayfası başlığı ve arama sonucu görselleri (App Asset Library, API 4.5.1) ----------
CREATIVE_DIR = 'store/premium/header-3d'


def creative(asc, app_id, mode, want):
    lib = asc.get(f'/v1/apps/{app_id}/assetLibrary')['data']
    lib = lib[0] if isinstance(lib, list) else lib
    print(f"Varlık kitaplığı: {lib.get('id')}")
    if mode == 'list':
        # yalnız okur: Apple'ın yerleşim türleri, profil grupları ve görsel özellikleri (başlık/arama ile ilgili olanlar)
        for f in ('placementTypes', 'placementProfileGroups', 'imageSpecs', 'displayClasses'):
            r = probe_raw(asc, '/v1/appAssetLibraryRefData', **{'fields[appAssetLibraryRefData]': f})
            txt = json.dumps(r, ensure_ascii=False)
            print(f'--- refData {f} ({len(txt)} karakter)')
            print(txt[:25000])
        vs = probe(asc, f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 5})
        for v in vs:
            if want and v['attributes']['versionString'] != want:
                continue
            print(f"• sürüm {v['attributes']['versionString']} {v['attributes']['appStoreState']}")
            for loc in probe(asc, f"/v1/appStoreVersions/{v['id']}/appStoreVersionLocalizations", limit=50):
                pl = probe_raw(asc, f"/v1/appStoreVersionLocalizations/{loc['id']}/placements", limit=50)
                rows = [(p['attributes'].get('placementType'), p['attributes'].get('placementGroup'), p['attributes'].get('state')) for p in pl.get('data', [])]
                kinds = sorted(set(r[0] for r in rows))
                print(f"   {loc['attributes']['locale']}: {len(rows)} yerleşim {kinds}")
                for r in rows:
                    if r[0] not in ('APP_SCREENSHOT', 'APP_PREVIEW'):
                        print(f'      {r}')
        imgs = probe_raw(asc, f"/v1/appAssetLibraries/{lib.get('id')}/images", **{'filter[category]': 'CREATIVE_ASSETS', 'limit': 50})
        for i in imgs.get('data', []):
            a = i['attributes']
            print(f"   yaratıcı görsel {a.get('referenceName') or a.get('fileName')} {a.get('state')} spec={a.get('specId')}")
        return
    # upload: düzenlenebilir sürümün her diline başlık + arama görseli (dosya: <önek>-header.png / <önek>-search.jpg)
    import time
    KINDS = (('PRODUCT_PAGE_HEADER_ASSET', 'header.png'), ('APP_STORE_SEARCH_RESULTS_ASSET', 'search.jpg'))
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 10})['data']
    ver = next((v for v in vs if v['attributes']['versionString'] == want and v['attributes']['appStoreState'] in EDITABLE), None)
    if not ver:
        sys.exit(f'{want} düzenlenebilir sürüm değil')
    locs = asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations", limit=50)['data']
    pres = sorted({SHOT_PREFIX.get(l['attributes']['locale'], 'en') for l in locs})
    for pre in pres:
        for _, suf in KINDS:
            if not (ROOT / CREATIVE_DIR / f'{pre}-{suf}').exists():
                sys.exit(f'eksik dosya: {CREATIVE_DIR}/{pre}-{suf}')
    tag = time.strftime('%Y%m%d-%H%M')
    # 1) görselleri kitaplığa yükle (her dosya bir kez; aynı dili kullanan yerelleştirmeler paylaşır)
    ids = {}
    for pre in pres:
        for pt, suf in KINDS:
            f = ROOT / CREATIVE_DIR / f'{pre}-{suf}'
            blob = f.read_bytes()
            d = asc.req('POST', '/v1/appAssetLibraryImages', write=True, body={'data': {
                'type': 'appAssetLibraryImages',
                'attributes': {'fileName': f.name, 'fileSize': len(blob), 'category': 'CREATIVE_ASSETS', 'referenceName': f'{want} {pre}-{suf.split(".")[0]} {tag}'},
                'relationships': {'assetLibrary': {'data': {'type': 'appAssetLibraries', 'id': lib.get('id')}}}}})['data']
            ids[(pre, pt)] = d['id']
            if asc.dry:
                continue
            for op in d['attributes']['uploadOperations']:
                part = blob[op['offset']:op['offset'] + op['length']]
                r = requests.request(op['method'], op['url'], data=part, timeout=300,
                                     headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
                r.raise_for_status()
            asc.req('PATCH', f"/v1/appAssetLibraryImages/{d['id']}", write=True, body={'data': {
                'type': 'appAssetLibraryImages', 'id': d['id'], 'attributes': {'uploaded': True}}})
            print(f'   yüklendi: {f.name}')
    # 2) Apple işleyene kadar bekle
    if not asc.dry:
        left = dict(ids)
        for _ in range(60):
            for k, iid in list(left.items()):
                a = asc.get(f'/v1/appAssetLibraryImages/{iid}')['data']['attributes']
                st = a.get('state')
                if st == 'FAILED':
                    sys.exit(f'{k} işlenemedi: {json.dumps(a.get("stateDetails"), ensure_ascii=False)[:600]}')
                if st not in ('AWAITING_UPLOAD', 'UPLOAD_COMPLETE'):
                    print(f'   hazır: {k[0]} {k[1]} ({st}, spec {a.get("specId")})')
                    left.pop(k)
            if not left:
                break
            time.sleep(10)
        if left:
            sys.exit(f'işlenmeyi bekleyen görseller kaldı: {list(left)}')
    # 3) her dilde eski başlık/arama yerleşimini kaldır, yenisini bağla
    for loc in locs:
        lc = loc['attributes']['locale']
        pre = SHOT_PREFIX.get(lc, 'en')
        cur = asc.get(f"/v1/appStoreVersionLocalizations/{loc['id']}/placements", limit=200)['data']
        for pt, _ in KINDS:
            for p in cur:
                if p['attributes'].get('placementType') == pt:
                    asc.req('DELETE', f"/v1/appAssetLibraryPlacements/{p['id']}", write=True)
            asc.req('POST', '/v1/appAssetLibraryPlacements', write=True, body={'data': {
                'type': 'appAssetLibraryPlacements', 'attributes': {'placementType': pt, 'placementGroup': 'DEFAULT_PROFILE'},
                'relationships': {'image': {'data': {'type': 'appAssetLibraryImages', 'id': ids[(pre, pt)]}},
                                  'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': loc['id']}}}}})
        print(f'   {lc}: başlık ve arama görseli bağlandı ({pre})')
    print('Bitti.')


def probe_raw(asc, path, **params):
    r = requests.get(API + path, params=params, timeout=120, headers={'Authorization': 'Bearer ' + asc.token()})
    print(f'   GET {path} -> {r.status_code}')
    if r.status_code >= 400:
        print('      ' + r.text[:800])
        return {}
    return r.json() if r.content else {}


def probe(asc, path, **params):
    # yalnız okur; her isteği bir kez dener ve durum kodunu yazar
    r = requests.get(API + path, params=params, timeout=120, headers={'Authorization': 'Bearer ' + asc.token()})
    print(f'   GET {path} -> {r.status_code}')
    return r.json().get('data', []) if r.status_code < 400 and r.content else []


def diagnose(asc, app_id):
    for v in probe(asc, f'/v1/apps/{app_id}/appStoreVersions', limit=20):
        print(f"• sürüm {v['attributes']['versionString']} {v['attributes']['appStoreState']} ({v['id']})")
        locs = probe(asc, f"/v1/appStoreVersions/{v['id']}/appStoreVersionLocalizations", limit=50,
                     **{'fields[appStoreVersionLocalizations]': 'locale'})
        if not locs:
            # liste açılmıyorsa dilleri tek tek dene
            for i in range(1, 4):
                probe(asc, f"/v1/appStoreVersions/{v['id']}/appStoreVersionLocalizations", limit=i)
        for l in locs:
            print(f"   dil {l['attributes']['locale']} ({l['id']})")
            probe(asc, f"/v1/appStoreVersionLocalizations/{l['id']}")
            probe(asc, f"/v1/appStoreVersionLocalizations/{l['id']}/appScreenshotSets")
        probe(asc, f"/v1/appStoreVersions/{v['id']}/build")
    for i in probe(asc, f'/v1/apps/{app_id}/appInfos'):
        print(f"• uygulama bilgisi {i['id']}")
        for l in probe(asc, f"/v1/appInfos/{i['id']}/appInfoLocalizations", limit=50):
            at = l['attributes']
            print(f"   dil {at['locale']}: {at.get('name')} | {at.get('subtitle')} ({l['id']})")


def audit(asc, app_id, meta):
    # yalnız okur: düzenlenebilir sürümde her dilin hangi alanı dolu, metin dosyadakiyle aynı mı, kaç görsel var
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 20})['data']
    ver = next((v for v in vs if v['attributes']['appStoreState'] in EDITABLE), None)
    if not ver:
        sys.exit('Düzenlenebilir sürüm yok')
    print(f"Sürüm {ver['attributes']['versionString']} {ver['attributes']['appStoreState']}")
    try:
        b = asc.get(f"/v1/appStoreVersions/{ver['id']}/build").get('data')
        print(f"   seçili build: {b['attributes']['version'] if b else 'YOK'}")
    except RuntimeError as err:
        print(f'   build okunamadı: {err}')
    fields = ['description', 'keywords', 'promotionalText', 'whatsNew', 'supportUrl', 'marketingUrl']
    locs = asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations", limit=50)['data']
    for l in sorted(locs, key=lambda x: x['attributes']['locale']):
        at, loc = l['attributes'], l['attributes']['locale']
        want = meta['locales'].get(loc, {})
        parts = []
        for f in fields:
            v = at.get(f) or ''
            src = want.get(f) if f in want else meta.get({'supportUrl': 'support_url', 'marketingUrl': 'marketing_url'}.get(f, ''), None)
            mark = 'BOŞ' if not v else ('=' if src is not None and v == src else ('≠' if src is not None else 'var'))
            parts.append(f'{f}:{len(v)}{mark}')
        try:
            sets = asc.get(f"/v1/appStoreVersionLocalizations/{l['id']}/appScreenshotSets", limit=50)['data']
            shots = []
            for st in sets:
                n = len(asc.get(f"/v1/appScreenshotSets/{st['id']}/appScreenshots", limit=50)['data'])
                shots.append(f"{st['attributes']['screenshotDisplayType']}={n}")
            shots = ', '.join(shots) or 'görsel yok'
        except RuntimeError as err:
            shots = f'görseller okunamadı ({err})'
        print(f'• {loc}: ' + ' '.join(parts))
        print(f'   {shots}')
    print('Dosyada olup sürümde olmayan diller:', ', '.join(sorted(set(meta['locales']) - {l['attributes']['locale'] for l in locs})) or '-')
    infos = asc.get(f'/v1/apps/{app_id}/appInfos')['data']
    for i in infos:
        st = i['attributes'].get('state') or i['attributes'].get('appStoreState')
        print(f'Uygulama bilgisi {st}:')
        for l in sorted(asc.get(f"/v1/appInfos/{i['id']}/appInfoLocalizations", limit=50)['data'], key=lambda x: x['attributes']['locale']):
            at = l['attributes']
            print(f"   {at['locale']}: {at.get('name')} | {at.get('subtitle')} | gizlilik: {'var' if at.get('privacyPolicyUrl') else 'BOŞ'}")


def remove_locales(asc, app_id, locs):
    # yalnız düzenlenebilir sürümden ve henüz yayınlanmamış uygulama bilgisinden siler; ana dile dokunmaz
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 20})['data']
    ver = next((v for v in vs if v['attributes']['appStoreState'] in EDITABLE), None)
    if ver:
        for l in asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations", limit=50)['data']:
            if l['attributes']['locale'] in locs:
                asc.req('DELETE', f"/v1/appStoreVersionLocalizations/{l['id']}", write=True)
                print(f"   sürüm {ver['attributes']['versionString']}: {l['attributes']['locale']} silindi")
    live = {'READY_FOR_DISTRIBUTION', 'READY_FOR_SALE', 'REPLACED_WITH_NEW_INFO'}
    for i in asc.get(f'/v1/apps/{app_id}/appInfos')['data']:
        if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) in live:
            continue
        for l in asc.get(f"/v1/appInfos/{i['id']}/appInfoLocalizations", limit=50)['data']:
            if l['attributes']['locale'] in locs:
                asc.req('DELETE', f"/v1/appInfoLocalizations/{l['id']}", write=True)
                print(f"   uygulama bilgisi: {l['attributes']['locale']} silindi")
    print('Bitti.')


IAP_ID = 'starfoot_premium'


def iap_setup(asc, app_id, cfg):
    # Premium ürününün inceleme notu ve dillerdeki ad/açıklaması (fiyat, ülkeler ve görsel olduğu gibi kalır)
    items = [x for x in asc.get(f'/v1/apps/{app_id}/inAppPurchasesV2', limit=50)['data'] if x['attributes'].get('productId') == IAP_ID]
    if not items:
        sys.exit(f'{IAP_ID} bulunamadı')
    iid = items[0]['id']
    if cfg.get('reviewNote'):
        asc.req('PATCH', f'/v2/inAppPurchases/{iid}', write=True, body={'data': {'type': 'inAppPurchases', 'id': iid, 'attributes': {'reviewNote': cfg['reviewNote']}}})
        print('inceleme notu güncellendi')
    ex = {l['attributes']['locale']: l['id'] for l in asc.get(f'/v2/inAppPurchases/{iid}/inAppPurchaseLocalizations', limit=50)['data']}
    for loc, (name, desc) in (cfg.get('locales') or {}).items():
        try:
            if loc in ex:
                asc.req('PATCH', f'/v1/inAppPurchaseLocalizations/{ex[loc]}', write=True, body={'data': {'type': 'inAppPurchaseLocalizations', 'id': ex[loc], 'attributes': {'name': name, 'description': desc}}})
                print(f'   {loc}: güncellendi')
            else:
                asc.req('POST', '/v1/inAppPurchaseLocalizations', write=True, body={'data': {'type': 'inAppPurchaseLocalizations', 'attributes': {'locale': loc, 'name': name, 'description': desc}, 'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': iid}}}}})
                print(f'   {loc}: eklendi')
        except RuntimeError as err:
            print(f'   ! {loc}: {err}')


def pack_setup(asc, app_id, packs, replace_shot=False):
    # İçerik paketleri: yoksa oluşturur; ad/açıklama, fiyat, ülkeler ve inceleme görselini tamamlar (tekrar çalıştırılabilir)
    def safe(path, **params):
        try:
            return asc.get(path, **params)
        except RuntimeError as err:
            return {'_err': str(err)}
    items = {x['attributes'].get('productId'): x for x in asc.get(f'/v1/apps/{app_id}/inAppPurchasesV2', limit=50)['data']}
    terr = None
    for pid, cfg in packs.items():
        print(f'• {pid}')
        if pid in items:
            iid = items[pid]['id']
            print(f"   zaten var (durum {items[pid]['attributes'].get('state')})")
            asc.req('PATCH', f'/v2/inAppPurchases/{iid}', write=True, body={'data': {'type': 'inAppPurchases', 'id': iid, 'attributes': {'name': cfg['refName'], 'reviewNote': cfg['reviewNote']}}})
        else:
            iid = asc.req('POST', '/v2/inAppPurchases', write=True, body={'data': {'type': 'inAppPurchases', 'attributes': {
                'name': cfg['refName'], 'productId': pid, 'inAppPurchaseType': cfg.get('type', 'NON_CONSUMABLE'), 'reviewNote': cfg['reviewNote'], 'familySharable': False},
                'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']['id']
            print('   oluşturuldu')
        if iid == 'DRY':
            continue
        # diller
        ex = {l['attributes']['locale']: l['id'] for l in asc.get(f'/v2/inAppPurchases/{iid}/inAppPurchaseLocalizations', limit=50)['data']}
        for loc, (name, desc) in cfg['locales'].items():
            try:
                if loc in ex:
                    asc.req('PATCH', f'/v1/inAppPurchaseLocalizations/{ex[loc]}', write=True, body={'data': {'type': 'inAppPurchaseLocalizations', 'id': ex[loc], 'attributes': {'name': name, 'description': desc}}})
                else:
                    asc.req('POST', '/v1/inAppPurchaseLocalizations', write=True, body={'data': {'type': 'inAppPurchaseLocalizations', 'attributes': {'locale': loc, 'name': name, 'description': desc}, 'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': iid}}}}})
            except RuntimeError as err:
                print(f'   ! {loc}: {err}')
        print(f"   {len(cfg['locales'])} dil tamam")
        # fiyat (ABD tabanlı, diğer ülkeler Apple'ın eşdeğer fiyatı)
        sch = safe(f'/v2/inAppPurchases/{iid}/iapPriceSchedule')
        cur = None
        if sch.get('data'):
            # mevcut ABD fiyatı: metadata'daki fiyattan farklıysa çizelge yeniden kurulur (hemen geçerli)
            mp = safe(f"/v1/inAppPurchasePriceSchedules/{sch['data']['id']}/manualPrices", limit=50, include='inAppPurchasePricePoint,territory')
            pts_inc = {x['id']: x for x in mp.get('included', []) if x['type'] == 'inAppPurchasePricePoints'}
            for row in mp.get('data', []):
                rel = row.get('relationships', {})
                t = ((rel.get('territory') or {}).get('data') or {}).get('id')
                ppid = ((rel.get('inAppPurchasePricePoint') or {}).get('data') or {}).get('id')
                if t == 'USA' and ppid in pts_inc:
                    cur = pts_inc[ppid]['attributes'].get('customerPrice')
            if cur and str(cur) != str(cfg['price']):
                print(f"   fiyat değişiyor: {cur} -> {cfg['price']} USD")
            elif not cur:
                print('   fiyat zaten var (ana ülke ABD değil, dokunulmadı)')
        if not sch.get('data') or (cur and str(cur) != str(cfg['price'])):
            pts, nxt = [], f'/v2/inAppPurchases/{iid}/pricePoints'
            params = {'filter[territory]': 'USA', 'limit': 200}
            while nxt:
                r = asc.get(nxt, **params)
                pts += r['data']
                nl = (r.get('links') or {}).get('next')
                nxt, params = (nl.replace(API, ''), {}) if nl else (None, {})
            pp = next((x for x in pts if x['attributes'].get('customerPrice') == cfg['price']), None)
            if not pp:
                print(f"   ! {cfg['price']} USD fiyat noktası bulunamadı")
            else:
                asc.req('POST', '/v1/inAppPurchasePriceSchedules', write=True, body={
                    'data': {'type': 'inAppPurchasePriceSchedules', 'relationships': {
                        'inAppPurchase': {'data': {'type': 'inAppPurchases', 'id': iid}},
                        'baseTerritory': {'data': {'type': 'territories', 'id': 'USA'}},
                        'manualPrices': {'data': [{'type': 'inAppPurchasePrices', 'id': '${p1}'}]}}},
                    'included': [{'type': 'inAppPurchasePrices', 'id': '${p1}', 'attributes': {'startDate': None},
                                  'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': iid}},
                                                    'inAppPurchasePricePoint': {'data': {'type': 'inAppPurchasePricePoints', 'id': pp['id']}}}}]})
                print(f"   fiyat: {cfg['price']} USD")
        elif cur:
            print(f'   fiyat zaten {cur} USD')
        # satışta olduğu ülkeler: hepsi
        av = safe(f'/v2/inAppPurchases/{iid}/inAppPurchaseAvailability')
        if not av.get('data'):
            if terr is None:
                terr = [t['id'] for t in asc.get('/v1/territories', limit=200)['data']]
            asc.req('POST', '/v1/inAppPurchaseAvailabilities', write=True, body={'data': {'type': 'inAppPurchaseAvailabilities',
                'attributes': {'availableInNewTerritories': True},
                'relationships': {'inAppPurchase': {'data': {'type': 'inAppPurchases', 'id': iid}},
                                  'availableTerritories': {'data': [{'type': 'territories', 'id': t} for t in terr]}}}})
            print(f'   {len(terr)} ülkede satışta')
        else:
            print('   ülkeler zaten ayarlı')
        # inceleme görseli
        shot = safe(f'/v2/inAppPurchases/{iid}/appStoreReviewScreenshot').get('data')
        if shot and not replace_shot and ((shot['attributes'].get('assetDeliveryState') or {}).get('state')) == 'COMPLETE':
            print('   inceleme görseli zaten var')
        else:
            if shot:
                asc.req('DELETE', f"/v1/inAppPurchaseAppStoreReviewScreenshots/{shot['id']}", write=True)
            f = ROOT / cfg['screenshot']
            blob = f.read_bytes()
            d = asc.req('POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', write=True, body={'data': {
                'type': 'inAppPurchaseAppStoreReviewScreenshots', 'attributes': {'fileName': f.name, 'fileSize': len(blob)},
                'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': iid}}}}})['data']
            for op in d['attributes']['uploadOperations']:
                part = blob[op['offset']:op['offset'] + op['length']]
                r = requests.request(op['method'], op['url'], data=part, timeout=120, headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
                r.raise_for_status()
            asc.req('PATCH', f"/v1/inAppPurchaseAppStoreReviewScreenshots/{d['id']}", write=True, body={'data': {
                'type': 'inAppPurchaseAppStoreReviewScreenshots', 'id': d['id'],
                'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(blob).hexdigest()}}})
            print('   inceleme görseli yüklendi')


def iap_report(asc, app_id):
    # yalnız okur: Premium satın alma ürününün durumu, dilleri, fiyatı, inceleme görseli ve ülkeleri
    def safe(path, **params):
        try:
            return asc.get(path, **params)
        except RuntimeError as err:
            print(f'   ! {err}')
            return {}
    items = safe(f'/v1/apps/{app_id}/inAppPurchasesV2', limit=50).get('data', [])
    print(f'Satın alma ürünleri: {len(items)}')
    for it in items:
        at = it['attributes']
        print(f"• {at.get('productId')} | {at.get('name')} | tür {at.get('inAppPurchaseType')} | durum {at.get('state')} | aile paylaşımı {at.get('familySharable')}")
        if at.get('reviewNote'):
            print(f"   inceleme notu: {at['reviewNote'][:200]}")
        for l in safe(f"/v2/inAppPurchases/{it['id']}/inAppPurchaseLocalizations", limit=50).get('data', []):
            la = l['attributes']
            print(f"   dil {la.get('locale')}: {la.get('name')} | {la.get('description')} | {la.get('state')}")
        sch = safe(f"/v2/inAppPurchases/{it['id']}/iapPriceSchedule").get('data')
        if sch:
            base = safe(f"/v1/inAppPurchasePriceSchedules/{sch['id']}/baseTerritory").get('data')
            print(f"   fiyat çizelgesi var, ana ülke: {base and base['id']}")
            mp = safe(f"/v1/inAppPurchasePriceSchedules/{sch['id']}/manualPrices", limit=5, include='inAppPurchasePricePoint,territory')
            for inc in mp.get('included', []):
                if inc['type'] == 'inAppPurchasePricePoints':
                    print(f"   fiyat noktası: {inc['attributes'].get('customerPrice')} (gelir {inc['attributes'].get('proceeds')})")
        else:
            print('   fiyat: YOK')
        shot = safe(f"/v2/inAppPurchases/{it['id']}/appStoreReviewScreenshot").get('data')
        print(f"   inceleme görseli: {'var (' + str(shot['attributes'].get('assetDeliveryState')) + ')' if shot else 'YOK'}")
        av = safe(f"/v2/inAppPurchases/{it['id']}/inAppPurchaseAvailability").get('data')
        if av:
            n = safe(f"/v1/inAppPurchaseAvailabilities/{av['id']}/availableTerritories", limit=200).get('data', [])
            print(f"   satıştaki ülke sayısı: {len(n)} · yeni ülkelere otomatik: {av['attributes'].get('availableInNewTerritories')} · Japonya: {'JPN' in [t['id'] for t in n]}")
        else:
            print('   ülkeler: YOK')


def iap_resubmit(asc, app_id):
    """Boşta kalan ürünleri yeniden incelemeye gönderir ve Game Center yayın durumunu gösterir."""
    for it in asc.get(f'/v1/apps/{app_id}/inAppPurchasesV2', limit=50)['data']:
        st = it['attributes'].get('state'); pid = it['attributes'].get('productId')
        if st not in ('WAITING_FOR_REVIEW', 'READY_TO_SUBMIT', 'DEVELOPER_ACTION_NEEDED', 'REJECTED'):
            continue
        print(f'• {pid}: {st}')
        try:
            asc.req('POST', '/v1/inAppPurchaseSubmissions', write=True, body={'data': {'type': 'inAppPurchaseSubmissions',
                'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': it['id']}}}}})
            print('   incelemeye gönderildi')
        except RuntimeError as err:
            print(f'   ! {str(err)[:400]}')
        try:
            cur = asc.get(f"/v2/inAppPurchases/{it['id']}")['data']['attributes'].get('state')
            print(f'   şimdiki durum: {cur}')
        except RuntimeError:
            pass
    # Game Center: yayın kayıtları canlı mı?
    try:
        gid = asc.get(f'/v1/apps/{app_id}/gameCenterDetail')['data']['id']
        for kind in ('achievementReleases', 'leaderboardReleases'):
            rel = _all(asc, f'/v1/gameCenterDetails/{gid}/{kind}')
            live = sum(1 for r in rel if r['attributes'].get('live'))
            print(f'• Game Center {kind}: {len(rel)} kayıt, canlı {live}')
    except RuntimeError as err:
        print(f'   ! Game Center okunamadı: {str(err)[:200]}')
    try:
        subs = asc.get('/v1/reviewSubmissions', **{'filter[app]': app_id, 'limit': 5})['data']
        for sb in subs:
            print(f"   başvuru {sb['id'][:8]}: {sb['attributes'].get('state')} {sb['attributes'].get('submittedDate')}")
    except RuntimeError:
        pass


def submit_packs(asc, app_id, packs):
    # Açık inceleme başvurularını gösterir, sonra içerik paketlerini incelemeye gönderir (sürümle birlikte incelenir)
    try:
        subs = asc.get('/v1/reviewSubmissions', **{'filter[app]': app_id, 'limit': 10, 'include': 'items'})
        for s in subs.get('data', []):
            print(f"   başvuru {s['id']}: {s['attributes'].get('state')} ({s['attributes'].get('submittedDate')})")
        for it in subs.get('included', []):
            rel = {k: v.get('data') for k, v in it.get('relationships', {}).items() if v.get('data')}
            print(f"     öğe {it['id']}: {it['attributes'].get('state')} {list(rel)}")
    except RuntimeError as err:
        print(f'   ! başvurular okunamadı: {err}')
    items = {x['attributes'].get('productId'): x for x in asc.get(f'/v1/apps/{app_id}/inAppPurchasesV2', limit=50)['data']}
    for pid in packs:
        it = items.get(pid)
        if not it:
            print(f'• {pid}: yok'); continue
        st = it['attributes'].get('state')
        print(f'• {pid}: durum {st}')
        if st != 'READY_TO_SUBMIT':
            continue
        try:
            asc.req('POST', '/v1/inAppPurchaseSubmissions', write=True, body={'data': {'type': 'inAppPurchaseSubmissions',
                'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': it['id']}}}}})
            print('   incelemeye gönderildi')
        except RuntimeError as err:
            print(f'   ! gönderilemedi: {err}')


def unsubmit_packs(asc, app_id):
    # Reddedilen (UNRESOLVED_ISSUES) başvurudaki satın alma ürünü öğelerini çıkarır: ürünlerin adı ve açıklaması
    # ancak başvurunun dışındayken değiştirilebiliyor. Sürüm öğesine dokunmaz. Ürünler sonra yeniden incelemeye eklenir.
    import base64
    subs = asc.get('/v1/reviewSubmissions', **{'filter[app]': app_id, 'filter[state]': 'UNRESOLVED_ISSUES', 'limit': 5, 'include': 'items'})
    for it in subs.get('included', []):
        try:
            kind = base64.urlsafe_b64decode(it['id'] + '=' * (-len(it['id']) % 4)).decode().split('|')[1]
        except Exception:
            kind = '?'
        print(f"   öğe {it['id'][:24]}… tür {kind} durum {it['attributes'].get('state')}")
        if kind == '17':
            try:
                asc.req('DELETE', f"/v1/reviewSubmissionItems/{it['id']}", write=True)
                print('     başvurudan çıkarıldı')
            except RuntimeError as err:
                print(f'     ! çıkarılamadı: {err}')


# ---------- Uygulama içi etkinlikler ve öne çıkarılma başvurusu ----------
def _upload_asset(asc, kind, rel, rel_type, rel_id, path, extra):
    blob = path.read_bytes()
    d = asc.req('POST', f'/v1/{kind}', write=True, body={'data': {
        'type': kind, 'attributes': dict(extra, fileName=path.name, fileSize=len(blob)),
        'relationships': {rel: {'data': {'type': rel_type, 'id': rel_id}}}}})['data']
    if asc.dry:
        return
    for op in d['attributes']['uploadOperations']:
        part = blob[op['offset']:op['offset'] + op['length']]
        r = requests.request(op['method'], op['url'], data=part, timeout=120,
                             headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
        r.raise_for_status()
    asc.req('PATCH', f"/v1/{kind}/{d['id']}", write=True, body={'data': {
        'type': kind, 'id': d['id'], 'attributes': {'uploaded': True}}})


def promo_live(asc, app_id, meta):
    """Yayındaki (READY_FOR_SALE) sürümün tanıtım metnini (promotionalText) metadata.json'dakiyle günceller.
    Tanıtım metni incelemesiz değişir; başka hiçbir alana dokunulmaz."""
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 20})['data']
    ver = next((v for v in vs if v['attributes']['appStoreState'] in ('READY_FOR_SALE', 'READY_FOR_DISTRIBUTION')), None)
    if not ver:
        sys.exit('Yayında sürüm bulunamadı')
    print(f"Yayındaki sürüm: {ver['attributes']['versionString']}")
    n = 0
    for l in asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations", limit=50)['data']:
        loc = l['attributes']['locale']
        want = (meta['locales'].get(loc) or {}).get('promotionalText')
        if not want:
            print(f'   {loc}: dosyada metin yok, atlandı'); continue
        if l['attributes'].get('promotionalText') == want:
            print(f'   {loc}: zaten aynı'); continue
        asc.req('PATCH', f"/v1/appStoreVersionLocalizations/{l['id']}", write=True, body={'data': {
            'type': 'appStoreVersionLocalizations', 'id': l['id'], 'attributes': {'promotionalText': want}}})
        print(f'   {loc}: tanıtım metni güncellendi'); n += 1
    print(f'{n} dilde güncellendi')


def events_setup(asc, app_id, cfg):
    """events.json'daki etkinlikleri oluşturur/günceller (taslak). İncelemeye gönderme App Store Connect'te."""
    terr = [t['id'] for t in asc.get('/v1/territories', limit=200)['data']]
    cur = {e['attributes']['referenceName']: e for e in asc.get(f'/v1/apps/{app_id}/appEvents', limit=50)['data']}
    ids = []
    for ev in cfg.get('events', []):
        attrs = {'referenceName': ev['ref'], 'badge': ev['badge'], 'purpose': ev['purpose'], 'priority': ev['priority'],
                 'primaryLocale': 'tr', 'purchaseRequirement': ev.get('purchase'), 'deepLink': ev.get('deepLink'),
                 'territorySchedules': [{'territories': terr, 'publishStart': ev['publishStart'],
                                         'eventStart': ev['eventStart'], 'eventEnd': ev['eventEnd']}]}
        e = cur.get(ev['ref'])
        state = e['attributes'].get('eventState') if e else None
        print(f"• etkinlik {ev['ref']} ({state or 'yeni'})")
        if e and state not in (None, 'DRAFT', 'READY_FOR_REVIEW', 'REJECTED'):
            print('   incelemede ya da yayında, değiştirilmedi'); ids.append(e['id']); continue

        def save(a):
            if e:
                return asc.req('PATCH', f"/v1/appEvents/{e['id']}", write=True, body={'data': {'type': 'appEvents', 'id': e['id'], 'attributes': a}})['data']
            return asc.req('POST', '/v1/appEvents', write=True, body={'data': {'type': 'appEvents', 'attributes': a,
                           'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']
        try:
            d = save(attrs)
        except RuntimeError as err:
            if 'purchaseRequirement' not in str(err):
                raise
            print(f'   ! satın alma alanı kabul edilmedi, alan olmadan kaydediliyor: {err}')
            attrs.pop('purchaseRequirement'); d = save(attrs)
        eid = e['id'] if e else d['id']; ids.append(eid)
        locs = {} if eid == 'DRY' else {l['attributes']['locale']: l for l in asc.get(f'/v1/appEvents/{eid}/localizations', limit=50)['data']}
        for loc, (name, short, long_) in ev['locales'].items():
            a = {'name': name, 'shortDescription': short, 'longDescription': long_}
            if loc in locs:
                lid = locs[loc]['id']
                asc.req('PATCH', f'/v1/appEventLocalizations/{lid}', write=True, body={'data': {'type': 'appEventLocalizations', 'id': lid, 'attributes': a}})
            else:
                lid = asc.req('POST', '/v1/appEventLocalizations', write=True, body={'data': {'type': 'appEventLocalizations',
                              'attributes': dict(a, locale=loc), 'relationships': {'appEvent': {'data': {'type': 'appEvents', 'id': eid}}}}})['data']['id']
            have = set()
            if lid != 'DRY':
                for x in asc.get(f'/v1/appEventLocalizations/{lid}/appEventScreenshots', limit=10)['data']:
                    st = ((x['attributes'].get('assetDeliveryState') or {}).get('state'))
                    if st in ('COMPLETE', 'UPLOAD_COMPLETE'):
                        have.add(x['attributes'].get('appEventAssetType'))
                    else:  # yarım kalmış ya da başarısız yükleme: sil, yeniden yükle
                        er = (x['attributes'].get('assetDeliveryState') or {}).get('errors') or []
                        print(f"   {loc}: {x['attributes'].get('appEventAssetType')} durumu {st} {[e.get('description') or e.get('code') for e in er]}, yeniden yükleniyor")
                        asc.req('DELETE', f"/v1/appEventScreenshots/{x['id']}", write=True)
            # dil başına görsel (cards/details sözlüğü) yoksa ortak görsel
            for t, f in (('EVENT_CARD', (ev.get('cards') or {}).get(loc, ev['card'])), ('EVENT_DETAILS_PAGE', (ev.get('detailsByLoc') or {}).get(loc, ev['details']))):
                if t not in have:
                    _upload_asset(asc, 'appEventScreenshots', 'appEventLocalization', 'appEventLocalizations', lid, ROOT / f, {'appEventAssetType': t})
            print(f'   {loc}: metin ve görseller tamam')
    # "submit": true olan taslak etkinlikleri kendi başvurusuyla incelemeye gönder
    for ev in cfg.get('events', []):
        if not ev.get('submit'):
            continue
        e = {x['attributes']['referenceName']: x for x in asc.get(f'/v1/apps/{app_id}/appEvents', limit=50)['data']}.get(ev['ref'])
        if not e or e['attributes'].get('eventState') not in ('DRAFT', 'READY_FOR_REVIEW', 'REJECTED'):
            continue
        try:
            sub = asc.req('POST', '/v1/reviewSubmissions', write=True, body={'data': {'type': 'reviewSubmissions',
                'attributes': {'platform': 'IOS'}, 'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']
            asc.req('POST', '/v1/reviewSubmissionItems', write=True, body={'data': {'type': 'reviewSubmissionItems', 'relationships': {
                'reviewSubmission': {'data': {'type': 'reviewSubmissions', 'id': sub['id']}},
                'appEvent': {'data': {'type': 'appEvents', 'id': e['id']}}}}})
            asc.req('PATCH', f"/v1/reviewSubmissions/{sub['id']}", write=True, body={'data': {'type': 'reviewSubmissions', 'id': sub['id'], 'attributes': {'submitted': True}}})
            print(f"• etkinlik incelemeye gönderildi: {ev['ref']}")
        except RuntimeError as err:
            print(f"   ! etkinlik gönderilemedi ({ev['ref']}): {str(err)[:1200]}")
    return ids


def nominate(asc, app_id, cfg, event_ids):
    """Öne çıkarılma başvurusunu TASLAK olarak oluşturur/günceller (gönderme App Store Connect'te tek tık)."""
    n = cfg.get('nomination')
    if not n:
        return
    attrs = {'name': n['name'], 'type': n['type'], 'description': n['description'], 'submitted': False,
             'publishStartDate': n['publishStart'], 'deviceFamilies': ['IPHONE', 'IPAD'], 'locales': n['locales'],
             'hasInAppEvents': bool(event_ids), 'notes': n.get('notes')}
    rel = {'relatedApps': {'data': [{'type': 'apps', 'id': app_id}]}}
    if event_ids:
        rel['inAppEvents'] = {'data': [{'type': 'appEvents', 'id': i} for i in event_ids if i != 'DRY']}
    try:
        cur = [x for x in asc.get('/v1/nominations', **{'filter[state]': 'DRAFT', 'filter[relatedApps]': app_id}).get('data', [])
               if x['attributes'].get('name') in (n['name'], n.get('replaces'))]
    except RuntimeError as err:
        print(f'   (taslaklar okunamadı: {err})'); cur = []
    if cur:
        nid = cur[0]['id']  # taslak kalsın: Apple güncellemede submitted alanını şart koşuyor
        try:
            asc.req('PATCH', f'/v1/nominations/{nid}', write=True, body={'data': {'type': 'nominations', 'id': nid, 'attributes': attrs, 'relationships': rel}})
        except RuntimeError:
            rel.pop('inAppEvents', None)
            asc.req('PATCH', f'/v1/nominations/{nid}', write=True, body={'data': {'type': 'nominations', 'id': nid, 'attributes': attrs, 'relationships': rel}})
        print(f'• öne çıkarılma başvurusu güncellendi (taslak, {nid})')
    else:
        try:
            d = asc.req('POST', '/v1/nominations', write=True, body={'data': {'type': 'nominations', 'attributes': attrs, 'relationships': rel}})['data']
        except RuntimeError as err:
            # incelenmemiş etkinlikler başvuruya bağlanamıyor: bağlantısız oluştur
            if 'inAppEvents' not in rel:
                raise
            print(f'   etkinlikler bağlanamadı ({err}); başvuru etkinlik bağlantısı olmadan oluşturuluyor')
            rel.pop('inAppEvents')
            d = asc.req('POST', '/v1/nominations', write=True, body={'data': {'type': 'nominations', 'attributes': attrs, 'relationships': rel}})['data']
        print(f"• öne çıkarılma başvurusu oluşturuldu (taslak, {d['id']})")
        nid = d['id']
    if n.get('submit') and nid != 'DRY':
        attrs['submitted'] = True
        asc.req('PATCH', f'/v1/nominations/{nid}', write=True, body={'data': {'type': 'nominations', 'id': nid, 'attributes': attrs}})
        print(f'• öne çıkarılma başvurusu Apple\'a gönderildi ({nid})')


def _all(asc, path, **params):
    out, nxt = [], path
    params = dict(params, limit=200)
    while nxt:
        r = asc.get(nxt, **params)
        out += r.get('data', [])
        nxt = (r.get('links') or {}).get('next')
        if nxt:
            nxt, params = nxt.replace(API, ''), {}
    return out


def gamecenter_setup(asc, app_id, cfg):
    """Game Center: uygulamada açar, başarımları (görselli) ve liderlik tablolarını oluşturur/günceller."""
    fails = []
    try:
        det = asc.get(f'/v1/apps/{app_id}/gameCenterDetail').get('data')
    except RuntimeError as err:
        if '404' not in str(err):
            raise
        det = None
    if not det:
        det = asc.req('POST', '/v1/gameCenterDetails', write=True, body={'data': {
            'type': 'gameCenterDetails', 'relationships': {'app': {'data': {'type': 'apps', 'id': app_id}}}}})['data']
        print('Game Center açıldı')
    gid = det['id']
    print(f'Game Center kaydı: {gid}')

    # ---- başarımlar
    have = {a['attributes']['vendorIdentifier']: a for a in
            (_all(asc, f'/v1/gameCenterDetails/{gid}/gameCenterAchievements') if gid != 'DRY' else [])}
    for a in cfg['achievements']:
        try:
            if a['id'] in have:
                aid = have[a['id']]['id']
                if have[a['id']]['attributes'].get('points') != a['points']:
                    asc.req('PATCH', f'/v1/gameCenterAchievements/{aid}', write=True, body={'data': {
                        'type': 'gameCenterAchievements', 'id': aid, 'attributes': {'points': a['points']}}})
            else:
                aid = asc.req('POST', '/v1/gameCenterAchievements', write=True, body={'data': {
                    'type': 'gameCenterAchievements',
                    'attributes': {'referenceName': a['ref'][:64], 'vendorIdentifier': a['id'], 'points': a['points'],
                                   'showBeforeEarned': True, 'repeatable': False},
                    'relationships': {'gameCenterDetail': {'data': {'type': 'gameCenterDetails', 'id': gid}}}}})['data']['id']
            locs = {} if aid == 'DRY' else {x['attributes']['locale']: x for x in
                                            _all(asc, f'/v1/gameCenterAchievements/{aid}/localizations')}
            img = ROOT / a['image']
            for loc, t in a['locales'].items():
                attrs = {'name': t['name'][:30], 'beforeEarnedDescription': t['desc'][:200], 'afterEarnedDescription': t['desc'][:200]}
                if loc in locs:
                    lid = locs[loc]['id']
                    cur = locs[loc]['attributes']
                    if any(cur.get(k) != v for k, v in attrs.items()):
                        asc.req('PATCH', f'/v1/gameCenterAchievementLocalizations/{lid}', write=True, body={'data': {
                            'type': 'gameCenterAchievementLocalizations', 'id': lid, 'attributes': attrs}})
                else:
                    lid = asc.req('POST', '/v1/gameCenterAchievementLocalizations', write=True, body={'data': {
                        'type': 'gameCenterAchievementLocalizations', 'attributes': dict(attrs, locale=loc),
                        'relationships': {'gameCenterAchievement': {'data': {'type': 'gameCenterAchievements', 'id': aid}}}}})['data']['id']
                has_img = False
                if lid != 'DRY':
                    try:
                        im = asc.get(f'/v1/gameCenterAchievementLocalizations/{lid}/gameCenterAchievementImage').get('data')
                        has_img = bool(im)
                        # yüklemesi yarım kalmış görsel (Apple'da "yükleniyor" durumunda takılı) incelemeyi engeller: silip yeniden yükle
                        st = ((im or {}).get('attributes', {}).get('assetDeliveryState') or {}).get('state')
                        if im and st != 'COMPLETE':
                            print(f"   {a['id']} {loc}: görsel durumu {st}, yeniden yükleniyor")
                            asc.req('DELETE', f"/v1/gameCenterAchievementImages/{im['id']}", write=True)
                            has_img = False
                    except RuntimeError:
                        has_img = False
                if not has_img:
                    try:
                        _upload_asset(asc, 'gameCenterAchievementImages', 'gameCenterAchievementLocalization',
                                      'gameCenterAchievementLocalizations', lid, img, {})
                    except RuntimeError as err:
                        # sunucu hatası sonrası yeniden denemede görsel zaten oluşmuş olabilir
                        if 'already exists' not in str(err):
                            raise
            print(f"• {a['id']} ({a['points']} puan) tamam")
        except RuntimeError as err:
            print(f"   ! {a['id']}: {err}"); fails.append(a['id'])

    # ---- liderlik tabloları
    have = {x['attributes']['vendorIdentifier']: x for x in
            (_all(asc, f'/v1/gameCenterDetails/{gid}/gameCenterLeaderboards') if gid != 'DRY' else [])}
    for lb in cfg['leaderboards']:
        try:
            if lb['id'] in have:
                bid = have[lb['id']]['id']
            else:
                bid = asc.req('POST', '/v1/gameCenterLeaderboards', write=True, body={'data': {
                    'type': 'gameCenterLeaderboards',
                    'attributes': {'referenceName': lb['ref'][:64], 'vendorIdentifier': lb['id'], 'defaultFormatter': 'INTEGER',
                                   'submissionType': 'BEST_SCORE', 'scoreSortType': 'DESC'},
                    'relationships': {'gameCenterDetail': {'data': {'type': 'gameCenterDetails', 'id': gid}}}}})['data']['id']
            locs = {} if bid == 'DRY' else {x['attributes']['locale']: x['id'] for x in
                                            _all(asc, f'/v1/gameCenterLeaderboards/{bid}/localizations')}
            names = {} if bid == 'DRY' else {x['attributes']['locale']: x['attributes'].get('name') for x in
                                             _all(asc, f'/v1/gameCenterLeaderboards/{bid}/localizations')}
            for loc, t in lb['locales'].items():
                if loc in locs and names.get(loc) == t['name']:
                    continue
                if loc in locs:
                    asc.req('PATCH', f'/v1/gameCenterLeaderboardLocalizations/{locs[loc]}', write=True, body={'data': {
                        'type': 'gameCenterLeaderboardLocalizations', 'id': locs[loc], 'attributes': {'name': t['name']}}})
                else:
                    asc.req('POST', '/v1/gameCenterLeaderboardLocalizations', write=True, body={'data': {
                        'type': 'gameCenterLeaderboardLocalizations', 'attributes': {'locale': loc, 'name': t['name']},
                        'relationships': {'gameCenterLeaderboard': {'data': {'type': 'gameCenterLeaderboards', 'id': bid}}}}})
            print(f"• {lb['id']} tamam")
        except RuntimeError as err:
            print(f"   ! {lb['id']}: {err}"); fails.append(lb['id'])

    # ---- düzenlenebilir sürüme Game Center'ı bağla (ilk yayında başarımlar sürümle birlikte incelenir)
    vs = asc.get(f'/v1/apps/{app_id}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 10})['data']
    # yalnız Game Center kodunu içeren sürüme (Xcode projesindeki sürüm numarası) bağla
    m = re.search(r'MARKETING_VERSION = ([\d.]+);', (ROOT / 'app/ios/App/App.xcodeproj/project.pbxproj').read_text())
    want = m.group(1) if m else ''
    ed = [v for v in vs if v['attributes']['appStoreState'] in EDITABLE and v['attributes']['versionString'] == want]
    if ed:
        v = ed[0]
        try:
            cur = asc.get(f"/v1/appStoreVersions/{v['id']}/gameCenterAppVersion").get('data')
        except RuntimeError:
            cur = None
        if not cur:
            try:
                asc.req('POST', '/v1/gameCenterAppVersions', write=True, body={'data': {
                    'type': 'gameCenterAppVersions',
                    'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': v['id']}}}}})
                print(f"Game Center {v['attributes']['versionString']} sürümüne bağlandı")
            except RuntimeError as err:
                print(f'   ! sürüme bağlama: {err}')
        else:
            print(f"Game Center zaten {v['attributes']['versionString']} sürümüne bağlı")
    else:
        print(f'{want} sürümü App Store Connect\'te henüz yok ya da düzenlenemiyor: sürüm açılınca bu adım yeniden çalıştırılmalı')
    if fails:
        sys.exit('Sorun çıkanlar: ' + ', '.join(fails))


def sales(asc, vendor, days=30):
    """Son N günün günlük satış özeti (SALES/SUMMARY): indirme, satın alma adedi ve geliri (yaklaşık USD)."""
    import gzip, csv, io, datetime
    rates = {'USD': 1.0}
    try:
        rates.update({k: 1 / v for k, v in requests.get('https://api.frankfurter.app/latest?from=USD', timeout=30).json()['rates'].items()})
    except Exception as e:
        print('kur alınamadı, yalnız USD toplanır:', e)
    today = datetime.date.today()
    rows_out, prod, ctry, miss, natv = [], {}, {}, [], {}
    for i in range(days, 0, -1):
        d = today - datetime.timedelta(days=i)
        try:
            r = requests.get(API + '/v1/salesReports', timeout=120, headers={'Authorization': 'Bearer ' + asc.token(), 'Accept': 'application/a-gzip'},
                             params={'filter[frequency]': 'DAILY', 'filter[reportType]': 'SALES', 'filter[reportSubType]': 'SUMMARY',
                                     'filter[vendorNumber]': vendor, 'filter[reportDate]': d.isoformat(), 'filter[version]': '1_1'})
        except Exception as e:
            miss.append(f'{d} {e.__class__.__name__}'); continue
        if r.status_code == 404:
            miss.append(f'{d} rapor yok'); continue
        if r.status_code >= 400:
            print('HATA', d, r.status_code, r.text[:600]);
            if r.status_code in (401, 403): return
            continue
        txt = gzip.decompress(r.content).decode('utf-8')
        dl = upd = iap = 0; usd = 0.0
        for x in csv.DictReader(io.StringIO(txt), delimiter='\t'):
            pt = x.get('Product Type Identifier', ''); u = int(float(x.get('Units') or 0))
            cur = x.get('Currency of Proceeds') or 'USD'; pr = float(x.get('Developer Proceeds') or 0) * u
            v = pr * rates.get(cur, 0)
            if pt in ('1', '1F', '1T', 'F1'): dl += u
            elif pt in ('7', '7F', '7T', 'F7'): upd += u
            elif pt.startswith('IA') or pt.startswith('FI'):
                iap += u; usd += v
                k = x.get('SKU') or x.get('Title'); a = prod.setdefault(k, [0, 0.0]); a[0] += u; a[1] += v
                c = ctry.setdefault(x.get('Country Code', '?'), [0, 0.0]); c[0] += u; c[1] += v
                if d >= today.replace(day=1):
                    g = 'StarFoot' if (x.get('SKU') or '').startswith('starfoot_') else 'Diğer'; n = natv.setdefault((g, cur), [0, 0.0]); n[0] += u; n[1] += pr
            else:
                usd += v
        rows_out.append((d, dl, upd, iap, usd))
    print('\nTarih       İndirme  Güncelleme  Satın alma  Gelir(USD, Apple payı düşülmüş)')
    for d, dl, upd, iap, usd in rows_out:
        print(f'{d}  {dl:7d}  {upd:10d}  {iap:10d}  {usd:10.2f}  ' + '#' * int(usd / 5))
    if rows_out:
        n = len(rows_out); h = n // 2
        a1 = sum(x[4] for x in rows_out[:h]) / max(1, h); a2 = sum(x[4] for x in rows_out[h:]) / max(1, n - h)
        d1 = sum(x[1] for x in rows_out[:h]) / max(1, h); d2 = sum(x[1] for x in rows_out[h:]) / max(1, n - h)
        print(f'\nİlk yarı ort.: {a1:.2f} USD/gün, {d1:.0f} indirme/gün | Son yarı ort.: {a2:.2f} USD/gün, {d2:.0f} indirme/gün')
        print(f'Toplam: {sum(x[4] for x in rows_out):.2f} USD, {sum(x[1] for x in rows_out)} indirme, {sum(x[3] for x in rows_out)} satın alma')
    print('\nÜrünler (adet, USD):')
    for k, (u, v) in sorted(prod.items(), key=lambda z: -z[1][1]): print(f'  {k:28s} {u:5d}  {v:9.2f}')
    print('\nÜlkeler (satın alma, USD):')
    for k, (u, v) in sorted(ctry.items(), key=lambda z: -z[1][1])[:15]: print(f'  {k:4s} {u:5d}  {v:9.2f}')
    print('\nBu ay, oyun ve para birimine göre (adet, Apple payı düşülmüş tutar, kendi para biriminde):')
    for (g, cur), (u, v) in sorted(natv.items()): print(f'  {g:9s} {cur:4s} {u:5d}  {v:12.2f}')
    if miss: print('\nEksik günler:', ', '.join(miss[-5:]))


def iap_price(asc, app_id, spec):
    """Yalnız okur: "TUR:urun1,urun2" -> bugün geçerli fiyatın o ülkedeki müşteri fiyatı (Apple'ın eşdeğer fiyatı)."""
    terr, ids = spec.split(':', 1)
    ids = [x.strip() for x in ids.split(',') if x.strip()]
    today = time.strftime('%Y-%m-%d')
    for it in [x for x in _all(asc, f'/v1/apps/{app_id}/inAppPurchasesV2') if x['attributes'].get('productId') in ids]:
        iid, pid = it['id'], it['attributes']['productId']
        sch = asc.get(f'/v2/inAppPurchases/{iid}/iapPriceSchedule').get('data')
        if not sch:
            print(f'{pid}: fiyat çizelgesi yok'); continue
        r = asc.get(f"/v1/inAppPurchasePriceSchedules/{sch['id']}/manualPrices", limit=200, include='inAppPurchasePricePoint,territory')
        inc = {x['id']: x for x in r.get('included', []) if x['type'] == 'inAppPurchasePricePoints'}
        now = None
        for row in r.get('data', []):
            at, rel = row.get('attributes', {}), row.get('relationships', {})
            if (at.get('startDate') or '') <= today and (not at.get('endDate') or at['endDate'] > today):
                now = ((rel.get('inAppPurchasePricePoint') or {}).get('data') or {}).get('id')
        if not now:
            print(f'{pid}: bugün geçerli fiyat bulunamadı'); continue
        base = inc.get(now, {}).get('attributes', {}).get('customerPrice')
        eq = asc.get(f'/v1/inAppPurchasePricePoints/{now}/equalizations', **{'filter[territory]': terr, 'limit': 5}).get('data', [])
        loc = eq[0]['attributes'].get('customerPrice') if eq else base
        print(f'{pid}: ana fiyat {base} -> {terr} {loc}')


def iap_sale(asc, app_id, spec):
    # Süreli indirim: "30:2027-01-01:urun1,urun2" -> indirimli fiyat hemen başlar, verilen tarihte eski fiyat geri gelir.
    # Fiyat çizelgesinde elle fiyatı olan her ülkeye ayrı uygulanır; diğer ülkeler ana ülkeden eşdeğer hesaplanır.
    pct, back, ids = spec.split(':', 2)
    pct = float(pct); ids = [x.strip() for x in ids.split(',') if x.strip()]
    items = [x for x in _all(asc, f'/v1/apps/{app_id}/inAppPurchasesV2') if x['attributes'].get('productId') in ids]
    print(f'İndirim %{pct:g}, eski fiyat {back} tarihinde geri gelir. Ürünler: {[x["attributes"]["productId"] for x in items]}')
    def points(iid, terr):
        pts, nxt, params = [], f'/v2/inAppPurchases/{iid}/pricePoints', {'filter[territory]': terr, 'limit': 200}
        while nxt:
            r = asc.get(nxt, **params)
            pts += r['data']
            nl = (r.get('links') or {}).get('next')
            nxt, params = (nl.replace(API, ''), {}) if nl else (None, {})
        return pts
    for it in items:
        iid, pid = it['id'], it['attributes']['productId']
        print(f'• {pid}')
        sch = asc.get(f'/v2/inAppPurchases/{iid}/iapPriceSchedule').get('data')
        if not sch:
            print('   ! fiyat çizelgesi yok, atlandı'); continue
        base = (asc.get(f"/v1/inAppPurchasePriceSchedules/{sch['id']}/baseTerritory").get('data') or {}).get('id') or 'USA'
        rows, nxt, params, inc = [], f"/v1/inAppPurchasePriceSchedules/{sch['id']}/manualPrices", {'limit': 200, 'include': 'inAppPurchasePricePoint,territory'}, {}
        while nxt:
            r = asc.get(nxt, **params)
            rows += r.get('data', [])
            inc.update({x['id']: x for x in r.get('included', []) if x['type'] == 'inAppPurchasePricePoints'})
            nl = (r.get('links') or {}).get('next')
            nxt, params = (nl.replace(API, ''), {}) if nl else (None, {})
        cur = {}
        for row in rows:
            rel, at = row.get('relationships', {}), row.get('attributes', {})
            t = ((rel.get('territory') or {}).get('data') or {}).get('id')
            ppid = ((rel.get('inAppPurchasePricePoint') or {}).get('data') or {}).get('id')
            print(f"   elle fiyat: {t} {inc.get(ppid, {}).get('attributes', {}).get('customerPrice')} başlangıç {at.get('startDate')} bitiş {at.get('endDate')}")
            # şu an geçerli olan (başlangıcı boş ya da geçmiş, bitişi yok ya da gelecekte) fiyat
            if t and ppid and not at.get('endDate') and (not at.get('startDate') or at['startDate'] <= time.strftime('%Y-%m-%d')):
                if t not in cur or (at.get('startDate') or '') >= (cur[t][2] or ''):
                    cur[t] = (ppid, float(inc[ppid]['attributes']['customerPrice']) if ppid in inc else None, at.get('startDate'))
        if base not in cur:
            print(f'   ! ana ülke ({base}) için geçerli fiyat bulunamadı, atlandı'); continue
        print(f'   ana ülke: {base}, elle fiyatlı ülkeler: {sorted(cur)}')
        included, refs, n = [], [], 0
        ok = True
        for t, (ppid, price, _) in sorted(cur.items()):
            if price is None:
                print(f'   ! {t}: mevcut fiyat okunamadı'); ok = False; break
            want = price * (1 - pct / 100)
            pts = points(iid, t)
            cand = sorted((float(x['attributes']['customerPrice']), x['id']) for x in pts if float(x['attributes']['customerPrice']) > 0)
            below = [c for c in cand if c[0] <= want + 1e-9]
            sale = below[-1] if below else cand[0]
            print(f'   {t}: {price:g} -> {sale[0]:g} (%{round((1 - sale[0] / price) * 100)} indirim), {back} tarihinde tekrar {price:g}')
            for start, end, pp in ((None, back, sale[1]), (back, None, ppid)):
                n += 1
                ref = '${p%d}' % n
                refs.append({'type': 'inAppPurchasePrices', 'id': ref})
                included.append({'type': 'inAppPurchasePrices', 'id': ref, 'attributes': {'startDate': start, 'endDate': end},
                                 'relationships': {'inAppPurchaseV2': {'data': {'type': 'inAppPurchases', 'id': iid}},
                                                   'inAppPurchasePricePoint': {'data': {'type': 'inAppPurchasePricePoints', 'id': pp}}}})
        if not ok:
            continue
        asc.req('POST', '/v1/inAppPurchasePriceSchedules', write=True, body={
            'data': {'type': 'inAppPurchasePriceSchedules', 'relationships': {
                'inAppPurchase': {'data': {'type': 'inAppPurchases', 'id': iid}},
                'baseTerritory': {'data': {'type': 'territories', 'id': base}},
                'manualPrices': {'data': refs}}},
            'included': included})
        print('   indirim kaydedildi' if not asc.dry else '   (deneme: kaydedilmedi)')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--metadata', default=str(ROOT / 'store/asc/metadata.json'))
    ap.add_argument('--version', default='')
    ap.add_argument('--screens', action='store_true')
    ap.add_argument('--replace-screens', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--diagnose', action='store_true')
    ap.add_argument('--audit', action='store_true')
    ap.add_argument('--remove-locales', default='')
    ap.add_argument('--iap', action='store_true')
    ap.add_argument('--iap-setup', action='store_true')
    ap.add_argument('--packs', action='store_true')
    ap.add_argument('--packs-prefix', default='')
    ap.add_argument('--submit-packs', action='store_true')
    ap.add_argument('--iap-resubmit', action='store_true')
    ap.add_argument('--unsubmit-packs', action='store_true')
    ap.add_argument('--events', action='store_true')
    ap.add_argument('--events-file', default=str(ROOT / 'store/asc/events.json'))
    ap.add_argument('--gamecenter', action='store_true')
    ap.add_argument('--promo', action='store_true')
    ap.add_argument('--release', default='')
    ap.add_argument('--prepare-only', action='store_true')
    ap.add_argument('--previews', action='store_true')
    ap.add_argument('--sales', default='')
    ap.add_argument('--creative', default='', choices=['', 'list', 'upload'])
    ap.add_argument('--iap-sale', default='')
    ap.add_argument('--iap-price', default='')
    ap.add_argument('--days', type=int, default=30)
    ap.add_argument('--ppo', default='', choices=['', 'list', 'shots', 'icons'])
    a = ap.parse_args()
    meta = json.load(open(a.metadata, encoding='utf-8'))
    asc = ASC(a.dry_run)

    apps = asc.get('/v1/apps', **{'filter[bundleId]': BUNDLE})['data']
    if not apps:
        sys.exit(f'{BUNDLE} paket kimlikli uygulama bulunamadı')
    app = apps[0]
    print(f"Uygulama: {app['attributes']['name']} ({app['id']}), ana dil: {app['attributes'].get('primaryLocale')}")
    if a.sales:
        return sales(asc, a.sales, a.days)
    if a.creative:
        return creative(asc, app['id'], a.creative, a.version)
    if a.ppo:
        return ppo(asc, app['id'], a.ppo)
    if a.promo:
        return promo_live(asc, app['id'], meta)
    if a.diagnose:
        return diagnose(asc, app['id'])
    if a.audit:
        return audit(asc, app['id'], meta)
    if a.iap_sale:
        return iap_sale(asc, app['id'], a.iap_sale)
    if a.iap_price:
        return iap_price(asc, app['id'], a.iap_price)
    if a.iap_setup:
        iap_setup(asc, app['id'], meta.get('premium') or {})
        return iap_report(asc, app['id'])
    if a.packs:
        packs = meta.get('packs') or {}
        # --packs-prefix: yalnız bu önekle başlayan ürünler (diğer ürünlere hiç dokunulmaz)
        if a.packs_prefix:
            packs = {k: v for k, v in packs.items() if k.startswith(a.packs_prefix)}
            print(f'Yalnız {a.packs_prefix}* ürünleri: {", ".join(packs) or "yok"}')
        pack_setup(asc, app['id'], packs, a.replace_screens)
        return iap_report(asc, app['id'])
    if a.unsubmit_packs:
        unsubmit_packs(asc, app['id'])
        pack_setup(asc, app['id'], meta.get('packs') or {}, True)
        return iap_report(asc, app['id'])
    if a.iap_resubmit:
        return iap_resubmit(asc, app['id'])
    if a.submit_packs:
        submit_packs(asc, app['id'], meta.get('packs') or {})
        return iap_report(asc, app['id'])
    if a.iap:
        return iap_report(asc, app['id'])
    if a.gamecenter:
        return gamecenter_setup(asc, app['id'], json.load(open(ROOT / 'store/asc/gamecenter.json', encoding='utf-8')))
    if a.events:
        cfg = json.load(open(a.events_file, encoding='utf-8'))
        ids = events_setup(asc, app['id'], cfg)
        return nominate(asc, app['id'], cfg, ids)
    if a.remove_locales:
        return remove_locales(asc, app['id'], [x.strip() for x in a.remove_locales.split(',') if x.strip()])

    if a.release:  # yeni derleme bağlanabilsin diye eski başvuru hazırla modunda da geri çekilir (gönderilmez)
        cancel_pending(asc, app['id'], a.version, a.release)
    ver = pick_version(asc, app['id'], a.version)
    info = pick_appinfo(asc, app['id'])
    print(f"Düzenlenen sürüm: {ver['attributes'].get('versionString', a.version)}")

    ex_info = {} if info['id'] == 'DRY' else {x['attributes']['locale']: x['id'] for x in
                                              asc.get(f"/v1/appInfos/{info['id']}/appInfoLocalizations", limit=50,
                                                    **{'fields[appInfoLocalizations]': 'locale'})['data']}
    ex_ver = {} if ver['id'] == 'DRY' else {x['attributes']['locale']: x['id'] for x in
                                            asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations", limit=50,
                                                    **{'fields[appStoreVersionLocalizations]': 'locale'})['data']}
    fails = []
    for loc, e in meta['locales'].items():
        print(f'• {loc}')
        try:
            _, how = upsert(asc, 'appInfoLocalizations', 'appInfo', 'appInfos', info['id'], ex_info, loc,
                            {'name': e['name'], 'subtitle': e['subtitle'], 'privacyPolicyUrl': meta['privacy_url']})
            print(f'   ad ve alt başlık {how}')
        except RuntimeError as err:
            print(f'   ! ad/alt başlık: {err}'); fails.append(loc)
        if loc not in ex_ver and ver['id'] != 'DRY':
            # yeni dilin adı eklenince Apple sürüme boş bir dil kaydı açıyor: onu bul, yeniden oluşturma
            ex_ver = {x['attributes']['locale']: x['id'] for x in
                      asc.get(f"/v1/appStoreVersions/{ver['id']}/appStoreVersionLocalizations", limit=50,
                              **{'fields[appStoreVersionLocalizations]': 'locale'})['data']}
        attrs = {'description': e['description'], 'keywords': e['keywords'], 'promotionalText': e['promotionalText'],
                 'whatsNew': e['whatsNew'], 'supportUrl': meta['support_url'], 'marketingUrl': meta['marketing_url']}
        try:
            vid, how = upsert(asc, 'appStoreVersionLocalizations', 'appStoreVersion', 'appStoreVersions', ver['id'], ex_ver, loc, attrs)
        except RuntimeError as err:
            if 'whatsNew' in str(err):
                attrs.pop('whatsNew')
                try:
                    vid, how = upsert(asc, 'appStoreVersionLocalizations', 'appStoreVersion', 'appStoreVersions', ver['id'], ex_ver, loc, attrs)
                except RuntimeError as err2:
                    print(f'   ! açıklama: {err2}'); fails.append(loc); continue
            else:
                print(f'   ! açıklama: {err}'); fails.append(loc); continue
        print(f'   açıklama, anahtar kelimeler, tanıtım ve yenilikler {how}')
        if a.screens or a.replace_screens:
            try:
                upload_shots(asc, vid, loc, a.replace_screens)
            except Exception as err:
                print(f'   ! görseller: {err}'); fails.append(loc)
        if a.previews:
            try:
                upload_preview(asc, vid, loc)
            except Exception as err:
                print(f'   ! tanıtım videosu: {err}'); fails.append(loc)
    if fails:
        sys.exit(f'Sorun çıkan diller: {", ".join(sorted(set(fails)))}')
    if a.release:
        release(asc, app['id'], ver, a.release, a.prepare_only)
    print('Bitti.')


if __name__ == '__main__':
    main()
