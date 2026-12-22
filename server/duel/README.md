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
- Hafta Pazartesi 00:00 (TR). Her grupta ilk 3 üst lige çıkar, son 3 alta düşer (Amatörden aşağı yok); kimse gücünün liginin altına düşmez, güçlenen en az gücünün ligine çıkar.
- Ödül (gerçek oyuncular arasındaki sıra): birinci 50 / 80 / 110 / 140 (Amatör / Profesyonel / Yıldız / Efsane), ikinci yarısı, üçüncü ikincinin yarısı. Grupta en az 10 aktif gerçek oyuncu, ödül alanın haftada en az 10 maçı olmalı. Botlar ödül almaz.
- Günde en fazla 10 maç. Ücret (oyunda alınır): 0, 0, 0, 1, 1, 1, 2, 3, 4, 5 token; 4. ve 5. maç reklamla da oynanabilir.
- Maç 10 bölüm: 5 şut (gol 50 + yerleşim 30 + hız 20) ve 5 mini oyun (başarılı 80, yarım 40). Rakip, aynı ligdeki gerçek bir oyuncunun aynı pozisyonlardaki kayıtlı oyunu; yoksa oyuncunun seviyesine göre ayarlanan bot (kazanma oranı ~%22).
- Teke Tek kaydı tek karaktere bağlıdır; değişiklik 7 günde bir, o haftanın puanı sıfırlanır.

## Ayarlar (Coolify ortam değişkenleri, isteğe bağlı)
- `DUEL_BOTS=0`: botları tamamen kapatır (yeni bot eklenmez, bot rakip yalnız gerçek rakip yoksa kullanılır).
- `DUEL_BOT_OFF=200`: bir ligde haftalık gerçek oyuncu sayısı bu sayıya ulaşınca o lige yeni bot eklenmez.
