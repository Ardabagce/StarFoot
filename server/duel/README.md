# Teke Tek sunucusu

Eşzamansız online maç ve haftalık 20 kişilik ligler. Ek paket yok (Node 22, yerleşik SQLite).

## Coolify'da kurulum
1. **New Resource → Public/Private Repository** → bu depo, dal: `claude/nss-soccer-game-clone-wg55ca` (ya da ana dal).
2. **Build Pack:** Dockerfile. **Base Directory:** `/server/duel`.
3. **Domains:** `https://duel.bagce.dev` (DNS'te `duel` için sunucunun IP'sine A kaydı).
4. **Ports Exposes:** `8080`.
5. **Persistent Storage:** *Volume Mount* ekle, **Destination Path:** `/data` (veritabanı burada kalır; silinirse ligler sıfırlanır).
6. Deploy. Kontrol: `https://duel.bagce.dev/health` → `{"ok":true,...}`

## Kurallar
- Ligler: Amatör, Profesyonel, Yıldız, Efsane. İlk girişte güce göre (20–40, 40–60, 60–80, 80+). Her lig 20 kişilik gruplara bölünür.
- Hafta Pazartesi 00:00 (TR). Her grupta ilk 3 üst lige çıkar, son 3 alta düşer (Amatörden aşağı yok); kimse gücünün liginin altına düşmez.
- Ödül: her grupta gerçek oyuncular arasındaki ilk 3 (o hafta en az 1 maç), şartsız. Varsayılan birinci 50 / 80 / 110 / 140, ikinci 25 / 40 / 55 / 70, üçüncü 13 / 20 / 28 / 35. Panelden değiştirilebilir. Botlar ödül almaz.
- Maç 10 bölüm: 5 şut (gol 50 + yerleşim 30 + hız 20) ve 5 mini oyun (başarılı 80, yarım 40).
- **İki taraf da oynar (istemci v3):** maça başlayan, aynı lig/grupta rakip bekleyen bir maç varsa onu alır (aynı pozisyonlar); bitince iki maç birlikte sonuçlanır, ikisi de puanını kendisi kazanır. Biri maça 90 sn içinde başlamışsa **canlı** katılınır (rakibin bölümleri anında görünür). Kimse yoksa maç "rakip bekleniyor" olur; 2 saat içinde gerçek rakip çıkmazsa oyuncunun seviyesine göre ayarlanan botla (kazanma ~%22) sonuçlanır. Her oyun bir kez rakip olur; kimse kendisiyle ya da aynı gün aynı kişiyle eşleşmez. Tek başına yarıda bırakılan maç kimseye rakip olmaz (hemen botla biter).
- **Rövanş:** sonuçlanan maçın gerçek rakibine günde bir kez; maç 2 saat ona ayrılır, kabul etmezse botla sonuçlanır.
- **Ad koruması:** çok dilli süzgeç (harf oyunları dahil), 3 farklı kişi bildirirse ad gizlenir ("Oyuncu 1234"), panelden gizle/onayla. Engelleme adı gizler ve rövanşı kapatır; eşleşmeyi etkilemez (kimse rakip seçemez).
- Eski istemci (v2, 1.0.38): bekleyen maç varsa onu alır (anında sonuç), yoksa hemen bot; canlıya katılmaz, bekleyen maç açmaz.
- Teke Tek kaydı tek karaktere bağlıdır; değişiklik 7 günde bir, o haftanın puanı sıfırlanır.

## Yönetim paneli: `https://duel.bagce.dev/admin`
`DUEL_ADMIN_KEY` (en az 24 karakter) tanımlıysa açılır. Sekmeler:
- **Genel / Günlük / Eşleşme:** aktif ve yeni oyuncu, maç, 1. ve 7. gün geri dönme, harcanan token (tahmini), reklamlı maç, gerçek rakip oranı, bekleme süreleri, botun kazanma oranı, sürüm dağılımı.
- **Ligler / Kazananlar / Oyuncular (arama, detay) / Şüpheli.**
- **Hediye:** tek oyuncuya (oyuncu detayından) ya da çekilişle token. Oyuncu Teke Tek'i açınca kayıpsız ve tek seferlik alır.
- **Etkinlik:** süreli yarışma (en yüksek tek maç, galibiyet, puan, gol, maç sayısı; lig seçimi; 1-10 sıra ödülü). Bitince ödüller kendiliğinden hediye olarak dağıtılır.
- **Adlar:** süzgece takılan/bildirilen/engellenen adlar; gizle, onayla, otomatik.
- **Ayarlar:** duyuru şeridi (TR/EN, renk, başlangıç-bitiş), haftalık ödüller, maç ücretleri (dizinin uzunluğu = günlük maç sayısı), reklamla açılan maçlar, bekleme süresi, canlı maç, rövanş, botlar, botun kazanma hedefi, adı gizlemek için bildirim sayısı. Değişiklikler hemen uygulanır, uygulama güncellemesi gerekmez; hepsi değişiklik geçmişinde.

## Uygulama geneli yönetim (StarFoot 1.0.40+, `app.mjs`)
Panelde "Uygulama" başlığı altında dört sekme:
- **Ayarlar:** ana ekran duyuru şeridi (11 dil, renk, dokununca açılacak yer, platform, tarih), indirim kampanyası (tarih, oran, ürünler, başlık, hatırlatma sayısı; fiyat her zaman mağazadan okunur), ana ekran Premium kartı, reklam (geçiş reklamı sıklığı/aralığı, ödüllü birim sırası, enerji ödülü, platform bazında reklamı kapatma), günlük token (1.0.40+; eski sürümler `cfg/tok.json` okur), etkinlikler (görev ödülü / günlük giriş ödülü ×1,5–×3, en çok 14 gün), herkese hediye token (cihaz başına bir kez, en çok 20), güncelleme uyarısı (en düşük sürüm), acil kapatma anahtarları (Teke Tek, indirim, kart, duyuru, kış şenliği, görevler, albüm, hediye, güncelleme kartı). Her kayıt doğrulanır, geçmişe yazılır ve geri alınabilir.
- **Kullanım:** günlük aktif cihaz (Android/iOS), yeni, üye oranı, sürüm/dil/bölge/üyelik dağılımı (cihaz başına günde bir kayıt, rastgele cihaz kodu; kişisel veri yok; 120 gün).
- **Hatalar:** oyuncu cihazlarındaki JS hataları; imza başına sayı, etkilenen cihaz, sürüm, ekran, yığın (45 gün).
- **Satın almalar:** RevenueCat webhook'u (gerçek satın almalar, iadeler, ürün/gün özetleri) ve uygulamanın "satın alındı" dediği işlemlerden RevenueCat'te karşılığı olmayanlar (şüpheli; ör. değiştirilmiş uygulama).
Uçlar: `GET /v1/app`, `POST /v1/ping`, `/v1/err`, `/v1/iap`, `/v1/rc` (webhook), `/v1/gifts`, `/v1/claimg` (panel hediyeleri ana ekrandan, Teke Tek ödül almayla aynı kayıpsız yol).

## Ayarlar (Coolify ortam değişkenleri, isteğe bağlı; panel ayarları bunların üstüne yazar)
- `DUEL_ADMIN_KEY`: panel anahtarı.
- `DUEL_BOTS=0`: botları tamamen kapatır.
- `DUEL_BOT_OFF=200`: bir ligde haftalık gerçek oyuncu sayısı bu sayıya ulaşınca o lige yeni bot eklenmez.
- `DUEL_LIVE=0`, `DUEL_REMATCH=0`: canlı katılım / rövanş varsayılanını kapatır.
- `DUEL_WAIT_MIN=120`: rakip bekleme süresinin varsayılanı (dk).
- `DUEL_IP_MAX=900`, `DUEL_PL_MAX=240`: dakikalık istek sınırı (IP başına / oyuncu başına).
- `DUEL_RESET=<yeni değer>`: ligleri ve geçmişi bir kez sıfırlar.
- `DUEL_RC_AUTH`: RevenueCat webhook anahtarı (en az 16 karakter). RevenueCat › Project settings › Integrations › Webhooks: adres `https://duel.bagce.dev/v1/rc`, Authorization header aynı değer. Tanımlı değilse `/v1/rc` kapalıdır.
