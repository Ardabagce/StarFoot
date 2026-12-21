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
- Hafta Pazartesi 00:00 (TR). Her grupta ilk 3 üst lige çıkar, son 3 alta düşer (Amatörden aşağı yok). Grupta en az 4 aktif oyuncu gerekir.
- Hafta sonunda yalnız grup birincisine (en az 3 maç oynadıysa) hediye token: Amatör 2, Profesyonel 4, Yıldız 8, Efsane 10. Birinci bot ise o grupta ödül verilmez.
- Günde en fazla 10 maç. Token ücreti (oyunda alınır): 1, 1, 1, 5, 10, 20, 30, 40, 50, 60.
- Maç 5 pozisyon; her şut 0–100 puan (gol 50 + yerleşim 30 + hız 20). Rakip, aynı ligdeki gerçek bir oyuncunun aynı pozisyonlardaki kayıtlı oyunu; yoksa yapay rakip.
