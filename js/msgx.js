// Telefon mesajları (1.0.31): aile, sevgili, arkadaşlar, hoca, takım ve menajerden gündelik hayata dair
// seçimli mesajlar. Her cevabın kendi küçük sonucu var (moral, enerji, para, ün, ilişkiler).
// Biçim: [koşul, mesaj, [cevap, karşılık, etki], [cevap, karşılık, etki]]
// Koşul: boşlukla ayrılmış etiketler, hepsi sağlanmalı (young, adult, kid, gf, nogf, single, married, pro, rich, f20, win, loss)
// Etki: m moral, e enerji, f ün, c hoca, t takım, s taraftar, g sevgili, r arkadaş, $ para (haftalık gelirin katı)
const MSGX = {
  mom: [
    ["", "Teyzenin kızı nişanlanıyor, cumartesi sen de gelir misin?", ["Gelirim anne, hediyeyi ben alırım", "Teyzen çok sevinecek, aferin oğlum.", "m+3,$-0.4"], ["Maç haftası anne, gelemem", "Peki, ben senin yerine tebrik ederim.", "m-1"]],
    ["", "Anneannen biraz rahatsızlandı, bir arasan çok sevinir.", ["Hemen arıyorum anne", "Seni duyunca yüzü güldü, sağ ol.", "m+3,e-3"], ["Akşam ararım, şu an antrenmandayım", "Unutma ama, seni soruyor.", "m-1"]],
    ["", "Komşunun oğlu senin gibi futbolcu olmak istiyor, bir forma imzalar mısın?", ["Tabii, ismini yaz bana", "Çocuk havalara uçacak!", "s+3,f+0.3"], ["Şimdi olmaz anne, sonra bakarım", "Peki, ben idare ederim.", ""]],
    ["adult", "Mutfak dolabı kırıldı, usta çağıracağım, biraz yardım eder misin?", ["Masrafı ben öderim anne", "Sen olmasan ne yapardık oğlum.", "m+2,$-0.8"], ["Hafta sonu gelip kendim tamir ederim", "Elinden her iş gelir senin.", "e-8,m+2"]],
    ["young", "Odanı yine dağınık bırakmışsın, akşam topluyorsun.", ["Tamam anne, söz topluyorum", "Aferin, bak ne güzel oldu.", "e-3,m+1"], ["Antrenmandan yorgun geliyorum ama", "Yorgunluk bahane değil, haftaya bakarım.", "m-2"]],
    ["", "Sana sarma yaptım, akşam gelip alır mısın?", ["Gelir alırım, kokusu buraya geldi", "Bekliyorum, sıcak sıcak ye.", "m+3,e+3"], ["Diyetteyim anne, hoca kızar", "Peki, babana veririm o zaman.", "m-1"]],
    ["adult", "Kuzenin iş arıyor, kulüpte bir şey ayarlayabilir misin?", ["Kulüpte sorarım, söz vermeyeyim", "Sağ ol oğlum, denemen bile yeter.", "c-1,m+1"], ["Kulübe böyle şeyler soramam anne", "Haklısın, ben teyzene anlatırım.", ""]],
    ["", "Doktor kontrolün ne zaman, aksatma sakın.", ["Bu hafta gidiyorum anne", "Aferin, sağlık her şeyden önce gelir.", "e+4"], ["Kulüp doktoru bakıyor zaten", "Yine de bir de bizim doktora görün.", ""]],
    ["young", "Öğretmenin aradı, derslerin biraz düşmüş.", ["Bu hafta ekstra çalışacağım anne", "Söz verdin, takip edeceğim.", "e-6,m+1"], ["Futbol daha önemli anne", "Okulu bırakmak yok, babanla konuşacağız.", "m-3"]],
    ["adult", "Bayramda herkes bizde toplanıyor, kesin gel.", ["Gelirim, tatlıları ben getiririm", "Gözüm yolda olacak oğlum.", "m+4,$-0.3"], ["Kamp var anne, bu sefer olmuyor", "Çok üzüldüm ama işin bu, anlıyorum.", "m-2"]],
    ["", "Televizyonda senin hakkında kötü konuştular, çok sinirlendim.", ["Boş ver anne, sahada cevap veririm", "Doğru, sen işine bak.", "m+1"], ["Ben de üzüldüm açıkçası", "Üzülme, onlar seni tanımıyor.", "m-2"]],
    ["adult", "Babanın doğum günü yaklaşıyor, ne alalım?", ["Ona güzel bir saat alalım, ben öderim", "Çok sevinecek, sen bir tanesin.", "m+3,$-1"], ["Sen seç anne, yarısını ben veririm", "Tamam, beraber hallederiz.", "m+1,$-0.5"]],
    ["", "Mahallede senin için duvara afiş asmışlar, fotoğrafını çektim!", ["Çok güzel, gönder bakayım", "Gönderdim, herkes seni bekliyor.", "m+3,s+2"], ["Biraz utandım açıkçası", "Utanma, gurur duyuyorlar.", "m+1"]],
    ["adult", "Evi boyatacağız, birkaç gün bize yardıma gelebilir misin?", ["Tabii anne, ben de fırçayı alırım", "Sen gelince ev şenleniyor.", "e-6,m+3"], ["Usta tutalım, parasını ben veririm", "Çok düşüncelisin oğlum.", "m+2,$-1"]],
    ["gf", "Kız arkadaşını pazar yemeğe getir, tanışmak istiyorum.", ["Getiririm anne, o da çok istiyor", "Sofrayı şimdiden kuruyorum!", "g+4,m+2"], ["Biraz erken anne, acele etmeyelim", "Peki ama çok merak ediyorum.", "g-2"]],
    ["nogf adult", "Komşunun kızı çok tatlı, bir kahve içseniz mi?", ["Anne ya, ben kendim bulurum", "Peki peki, karışmıyorum.", "m+1"], ["Olur, bir kahveden zarar gelmez", "Söyleyeyim, çok sevinecek.", "m+2,e-3"]],
    ["", "Sakatlanmandan çok korkuyorum, dikkatli oyna oğlum.", ["Merak etme anne, dikkat ediyorum", "İçim biraz rahatladı.", "m+1"], ["Futbol böyle anne, korkarsan oynayamazsın", "Haklısın ama ben anneyim, korkarım.", ""]],
    ["adult", "Gazetede bir yatırım ilanı gördüm, babana sorsam mı?", ["Sakın anne, önce bana sorun", "İyi ki sormuşum, vazgeçtik.", "m+1"], ["Ben bakayım, menajerime sorarım", "Tamam, sen bilirsin.", "e-2"]],
    ["", "Eski mahalle takımının hocası seni sordu, selam söyledi.", ["Selamımı söyle, bir gün ziyaret ederim", "Çok sevinecek, seni hep anlatıyor.", "m+2"], ["Kim olduğunu hatırlamadım ama selam söyle", "Ayıp oğlum, ilk hocandı o.", "m-1"]],
    ["adult", "Bu kış eve kombi taktıralım diyoruz.", ["Masraf benden anne, hemen taktırın", "Allah razı olsun oğlum.", "m+3,$-2"], ["Yarısını ben vereyim", "Sağ ol, yeter de artar.", "m+2,$-1"]],
    ["young", "Akşam misafir var, maçtan sonra direkt eve gel.", ["Tamam anne, direkt geliyorum", "Aferin, herkes seni görmek istiyor.", "m+2,e-2"], ["Arkadaşlarla çıkacaktık ama", "Bu sefer olmaz, misafire ayıp olur.", "m-2"]],
    ["", "Rüyamda seni kupa kaldırırken gördüm!", ["İnşallah çıkar anne", "Çıkacak, ben biliyorum.", "m+3"], ["Rüyalara inanma anne", "İnanırım, sen de inan.", "m+1"]],
    ["adult rich", "Hayır kurumu için bağış topluyoruz, katkı yapar mısın?", ["Benden de olsun anne", "Hayırlı bir iş yaptın oğlum.", "m+2,f+0.6,$-1.5"], ["Bu ay olmaz anne", "Peki, gelecek sefere.", ""]],
    ["", "Sana yeni bir hırka ördüm, rengini beğenir misin bilmiyorum.", ["Ne renk olursa giyerim anne", "Canım oğlum, kışın üşümezsin.", "m+3"], ["Turuncu değilse tamam", "Turuncu ama çok yakışacak.", "m+1"]],
    ["married", "Gelinimle konuştuk, bu hafta sonu size gelelim mi?", ["Gelin anne, çok seviniriz", "Yaşasın, börek getiriyorum!", "g+2,m+2,e-4"], ["Maç haftası, sonra ayarlayalım", "Peki, takvime bakarız.", "g-1"]],
    ["", "Bugün eski fotoğraflarına baktım, ne kadar büyümüşsün.", ["O günleri ben de özledim anne", "Bir dahaki gelişinde beraber bakarız.", "m+2"], ["Bana da gönder, paylaşırım", "Gönderdim, çok tatlısın.", "f+0.4,s+1"]],
  ],
  dad: [
    ["", "Arabayı servise götürmem lazım ama işten çıkamıyorum.", ["Ben götürürüm baba", "Kurtardın beni oğlum.", "e-6,m+2"], ["Kulüpten birini ayarlarım", "Sağ ol, öyle de olur.", "$-0.3"]],
    ["adult", "Bir dükkan açmayı düşünüyorum, ortak olur musun?", ["Olur baba, ama önce planı göreyim", "Akıllıca, planı hazırlıyorum.", "m+2,$-2"], ["Riskli bence baba, birikimini koru", "Belki haklısın, biraz daha düşüneyim.", "m-1"]],
    ["", "Kahvede herkes senin maçını konuşuyor, bir ara uğra.", ["Hafta sonu uğrarım baba", "Herkese haber veriyorum!", "s+3,e-4"], ["Kalabalık olur baba, sonra", "Peki, ama seni bekliyorlar.", ""]],
    ["young", "Ehliyet kursuna yazılmak ister misin?", ["Çok isterim baba", "Tamam, yazdırıyorum, dersleri aksatma.", "e-5,m+3"], ["Şimdilik futbola odaklanayım", "Mantıklı, acele yok.", "m+1"]],
    ["adult", "Amcanla aram bozuldu, sen bir arasan?", ["Ararım baba, barıştırırız", "Sen araya girince iş çözülür.", "m+2,e-2"], ["Büyüklerin arasına girmeyeyim", "Haklısın, ben hallederim.", ""]],
    ["", "Balığa gidiyorum, gelmek ister misin?", ["Gelirim baba, kafa dinleriz", "Oltanı hazırladım bile.", "e+6,m+3"], ["Antrenman var baba, başka sefer", "Tamam, ben sana da tutarım.", ""]],
    ["adult", "Biri beni arayıp senin adına para istedi, dolandırıcı mı bu?", ["Kesinlikle dolandırıcı, sakın verme", "İyi ki sordum, numarayı engelledim.", "m-1"], ["Bana numarayı at, kulübe bildireyim", "Attım, sen ilgilen.", "e-2,c+1"]],
    ["", "Rakip takımın taraftarları bana laf attı, çok sinirlendim.", ["Takma baba, sahada cevap veriyoruz", "Haklısın, sakin kaldım.", "m+1"], ["Bir dahakine sana başka tribünden bilet ayarlarım", "Tamam, kapalı tribüne geçerim.", "m-1"]],
    ["adult", "Emekli maaşı yetmiyor, bu ay biraz desteğin olur mu?", ["Tabii baba, hemen gönderiyorum", "Sağ ol oğlum, mahcubum.", "m+2,$-1.5"], ["Bu ay sıkışığım baba, haftaya", "Anlıyorum, dert etme.", "m-2"]],
    ["", "Senin ilk kramponlarını buldum, saklayayım mı?", ["Sakla baba, bir gün müzeye koyarız", "Çerçeveleyip duvara asıyorum.", "m+2"], ["Bir çocuğa hediye edelim", "Ne güzel fikir, öyle yapalım.", "f+0.4,m+2"]],
    ["f20", "Bir gazeteci beni arayıp senin hakkında sorular sordu.", ["Bir şey söyleme baba, menajerim halleder", "Tamam, telefonu kapattım.", "m+1"], ["Güzel şeyler anlattıysan sorun yok", "Sadece seni övdüm.", "f+0.6"]],
    ["", "Doktor tansiyonuma dikkat etmemi söyledi.", ["Sabah yürüyüşüne beraber çıkalım baba", "Sabah 7, sakın gecikme.", "e-4,m+3"], ["İlaçlarını aksatma baba", "Tamam, annen takipte zaten.", ""]],
    ["adult", "Eski arabanı satalım mı, mahallede alan var.", ["Satalım baba, parası senin olsun", "Sağ ol oğlum, işime yarar.", "m+2,$-1"], ["Hatırası var, kalsın", "Peki, garajda dursun.", "m+1"]],
    ["", "Maçta neden o pozisyonda pas vermedin, arkadaşın boştaydı.", ["Haklısın baba, görmedim", "Görmen lazım, kafanı kaldır.", "m-1,c+1"], ["Hoca öyle istedi baba", "Hoca bilir, ben sadece söylüyorum.", ""]],
    ["adult", "Köydeki evi tamir ettirelim mi, yazın gideriz.", ["Ettirelim, masraf benden", "Çocukluğun orada geçti, iyi olur.", "m+3,$-2"], ["Sezon bitince konuşalım", "Tamam, acele yok.", ""]],
    ["young", "Hafta sonu ders mi çalışıyorsun, maç mı izliyorsun?", ["İkisini de baba, söz", "Dengeyi bulursan sorun yok.", "e-3,m+1"], ["Maç izliyorum, rakibi analiz ediyorum", "Analiz de ders gibi zaten, aferin.", "m+1"]],
    ["", "Sana bir kitap aldım, büyük bir sporcunun hayatını anlatıyor.", ["Okurum baba, sağ ol", "Kafanı açar, tavsiye ederim.", "m+2,e+2"], ["Okumaya pek vaktim yok", "Uyumadan önce birer sayfa yeter.", ""]],
    ["adult", "Mahalle sahasına yeni çim lazım, destek verir misin?", ["Masrafı ben karşılayayım baba", "Herkes seni konuşacak, aferin.", "f+1,s+4,$-2.5"], ["İmzamı veririm, paylaşırım da", "Sesini duyururlar, sağ ol.", "f+0.4,s+2"]],
    ["", "Gençken ben de iyi oynardım, biliyor musun?", ["Biliyorum baba, genlerim senden", "İşte benim oğlum!", "m+2"], ["Hiç izlemedim ki baba", "Şimdi de izleyemezsin, dizlerim gitti.", "m+1"]],
    ["adult", "Bankadan kredi çekip evi büyütmeyi düşünüyoruz.", ["Kredi çekmeyin, ben yardım ederim", "Mahcup ettin bizi oğlum.", "m+3,$-3"], ["Faizleri bir araştırın baba", "Doğru söylüyorsun, bakarız.", ""]],
    ["", "Dedenin saatini sana vermek istiyorum.", ["Onur duyarım baba", "Onu taşıyacak en doğru kişi sensin.", "m+4"], ["Sende kalsın baba, sen tak", "Peki, ama bir gün senin olacak.", "m+1"]],
    ["loss", "Son maçta takım çok dağınıktı, hoca ne düşünüyor?", ["Bu hafta toparlanacağız baba", "İnşallah, takipteyim.", "m+1"], ["Bilmiyorum baba, moraller bozuk", "Sabır, bu da geçer.", "m-1"]],
    ["adult", "Annene bu yıl tatil sürprizi yapalım mı?", ["Yapalım, otel benden", "Çok sevinecek, aramızda kalsın.", "m+3,$-1.5"], ["Sen ayarla, ben de katılırım", "Tamam, yarısı senden.", "m+2,$-0.7"]],
    ["", "Telefonuma bir uygulama yükledim, maçlarını oradan izleyeceğim.", ["Süper baba, nasıl kullanılır gösteririm", "Teknolojiye ayak uydurdum işte.", "m+2"], ["Çalışıyor mu bari?", "Ses yok ama izliyorum.", "m+1"]],
  ],
  gf: [
    ["", "Arkadaşım doğum günü yapıyor, cumartesi gece beraber gidelim mi?", ["Gidelim ama erken döneriz", "Anlaştık, gece yarısı evdeyiz.", "g+3,e-6"], ["Maç var, sen git eğlen", "Peki, seni de soracaklar.", "g-3,e+3"]],
    ["", "Bir kız fotoğrafının altına yorum yazmışsın, kim o?", ["Bir hayranım, tanımıyorum bile", "Tamam ama gözüm üstünde.", "g-1"], ["Kıskanma lütfen, benim için sadece sen varsın", "Tamam, inandım.", "g+2"]],
    ["", "Bir köpek sahiplenelim mi?", ["Sahiplenelim, adını sen koy", "Adı Kupa olsun!", "g+4,m+3,$-0.5"], ["Şu an bakamayız, çok seyahat ediyorum", "Haklısın, belki sonra.", "g-2"]],
    ["", "Annemle babam seni yemeğe davet ediyor.", ["Gelirim, çiçeği ben alırım", "Annem şimdiden heyecanlandı.", "g+4,e-3,$-0.2"], ["Maç haftası, sonra gidelim", "Peki, ben idare ederim.", "g-2"]],
    ["", "Yeni bir iş teklifi aldım ama başka şehirde.", ["Kariyerin için git, ben desteklerim", "Seninle konuşmak çok iyi geldi.", "g+3,m-2"], ["Uzak ilişki zor olur", "Biliyorum, düşüneceğim.", "g-2,m+1"]],
    ["", "Bugün çok kötü bir gün geçirdim, arayabilir misin?", ["Hemen arıyorum", "Sesini duyunca geçti.", "g+4,e-2"], ["Antrenmandayım, akşam konuşalım", "Tamam, bekliyorum.", "g-1"]],
    ["", "Tatil için deniz mi, dağ mı?", ["Deniz, güneşe ihtiyacım var", "Rezervasyona bakıyorum!", "g+2,m+2"], ["Dağ, kafa dinleriz", "Kayak da öğrenirsin, ama sakatlanma.", "g+2,m+1"]],
    ["", "Beraber yemek kursuna yazılalım mı?", ["Yazılalım, sana makarna yaparım", "Anlaştık, önlük senden.", "g+3,e-4"], ["Mutfakta işim olmaz", "Ben öğrenirim o zaman.", "g-1"]],
    ["", "Eski sevgilin bana mesaj attı, garip şeyler yazıyor.", ["Engelle, hiç muhatap olma", "Engelledim, rahatladım.", "g+2"], ["Ben onunla konuşayım, bir daha yazmaz", "Tamam ama kavga çıkmasın.", "g+1,m-1"]],
    ["", "Fotoğrafımızı paylaşabilir miyim?", ["Paylaş, herkes görsün", "Kalp yağıyor, çok mutluyum!", "g+3,f+0.6"], ["Özel hayatımızı gizli tutalım", "Anladım, haklısın.", "g-2"]],
    ["", "Doğum günün için bir sürprizim var ama ipucu vermeyeceğim.", ["Sabırsızlanıyorum", "Beklemeye değecek.", "g+2,m+2"], ["Bir ipucu ver lütfen", "Hayır, ama mavi bir şey.", "g+1"]],
    ["", "Maç günleri seninle hiç konuşamıyoruz, biraz kırıldım.", ["Haklısın, maçtan sonra hep seni ararım", "Söz mü, tamam.", "g+3"], ["İşim bu, lütfen anlayışlı ol", "Anlıyorum ama ben de buradayım.", "g-3"]],
    ["", "Beraber spor salonuna gidelim mi?", ["Gel, sana antrenman yaptırayım", "Sert hoca olma ama!", "g+3,e-4"], ["Antrenman yeterince yoruyor beni", "Peki, yürüyüş yaparız.", "g-1,e+2"]],
    ["single", "Arkadaşlarım ne zaman evleneceğimizi soruyor.", ["Zamanı gelince, acele yok", "Bilmiyorum, sadece merak ediyorum.", "g-1"], ["Belki düşündüğünden yakındır", "Kalbim durdu, ciddi misin?", "g+5,m+2"]],
    ["married", "Ev için yeni koltuk bakıyorum, bütçemiz ne kadar?", ["Sen seç, bütçe sorun değil", "Sen bir tanesin!", "g+3,$-1.5"], ["Makul bir şey alalım", "Tamam, indirime bakarım.", "g+1,$-0.5"]],
    ["married", "Çocuk konusunu ne zaman konuşacağız?", ["Bu akşam konuşalım", "Bu akşam sana sarılıp konuşacağım.", "g+4"], ["Kariyerim bitince düşünelim", "Peki, biraz bekleriz.", "g-2"]],
    ["", "Çok güzel bir elbise gördüm ama çok pahalı.", ["Al, benden hediye", "Ciddi misin, sen harikasın!", "g+4,$-1"], ["Biraz bekle, indirime girer", "Haklısın, sabredeceğim.", "g-1"]],
    ["", "Bugün tribünde biri sana küfür etti, çok kötü oldum.", ["Duymazdan gel, ben hep seninleyim", "Sen yanımdayken korkmuyorum.", "g+2"], ["Bir daha o tribüne oturmayalım", "Tamam, aile tribününe geçerim.", "g+1,m-1"]],
    ["", "Benim için bir şarkı seçer misin?", ["Gönderdim, sözlerini dinle", "Ağlattın beni.", "g+3"], ["Sen seç, ben dinlerim", "Peki, hiç romantik değilsin.", "g-1"]],
    ["", "Annenle telefonda konuştuk, çok iyi anlaştık.", ["Buna çok sevindim", "Annen bana tarif verecek.", "g+2,m+2"], ["Arkamdan konuşmayın ama", "Hiç konuşmadık, şakaydı.", "g+1"]],
    ["", "Bu akşam dans etmeye gitmek istiyorum, gelir misin?", ["Gelirim ama erken çıkarız", "Tamam, iki saat yeter.", "g+2,e-8"], ["Yarın maç var, sen arkadaşlarınla git", "Peki, keşke gelsen.", "g-2,e+2"]],
    ["", "Hafta sonu kayak yapalım mı?", ["Riskli, sakatlanırsam hoca kızar", "Haklısın, kızakla yetiniriz.", "g+1"], ["Hadi gidelim, dikkatli olurum", "Harika, çok eğleneceğiz!", "g+4,m+3,e-6"]],
    ["", "Sokakta bir kedi buldum, bizde kalabilir mi?", ["Kalsın, adını sen koy", "Adı Penaltı oldu!", "g+3,m+2"], ["Alerjim var, ona yuva bulalım", "Tamam, ilan veriyorum.", "g+1"]],
    ["", "Bugün kendimi çok yalnız hissettim.", ["Akşam yanındayım", "Kapıyı açık bırakıyorum.", "g+5,e-4"], ["Kamp bitince telafi edeceğim", "Biliyorum, bekleyeceğim.", "g-1"]],
    ["", "Bir dergi bizi beraber röportaja çağırdı.", ["Beraber gidelim, eğlenceli olur", "Kıyafetleri ben seçiyorum!", "g+3,f+1,e-3"], ["Özel hayatımızı ortaya dökmeyelim", "Haklısın, reddettim.", "g-1"]],
    ["", "Yeni saç modelimi beğendin mi?", ["Çok yakışmış", "Beğeneceğini biliyordum.", "g+3"], ["Eskisi daha iyiydi sanki", "Peki, bir daha kestirmem.", "g-3"]],
    ["", "Maçına gelirken trafikte kaldım, ilk yarıyı kaçırdım.", ["Önemli değil, sen geldin ya", "Tribünde yüzümü gördün mü?", "g+2"], ["Ben de gözlerimle seni arıyordum", "Çok tatlısın.", "g+2,m+1"]],
    ["", "Ailem kavga etti, birkaç gün sende kalabilir miyim?", ["Tabii, kapım hep açık", "Sen olmasan ne yapardım.", "g+5,e-3"], ["Kampa giriyorum ama anahtarı bırakırım", "Sağ ol, çok iyisin.", "g+3"]],
  ],
  coach: [
    ["", "Yarın sabah 7'de ekstra antrenman var, gelir misin?", ["Orada olacağım hocam", "Bu tavrı seviyorum.", "c+4,e-8"], ["Dinlenmem lazım hocam", "Peki, ama göze batıyor.", "c-2,e+4"]],
    ["", "Dün gece geç saatte dışarıda görülmüşsün, doğru mu?", ["Haklısınız hocam, bir daha olmaz", "Son uyarı, aklında olsun.", "c-1,m-1"], ["Erken döndüm hocam, yanlış anlaşılmış", "Umarım öyledir, takipteyim.", "c-2"]],
    ["pro", "Takımdaki gençlere örnek olmanı istiyorum.", ["Elimden geleni yaparım hocam", "Bunu duymak istiyordum.", "c+3,t+3,e-3"], ["Önce kendime odaklanayım hocam", "Takım oyununu da unutma.", "c-2"]],
    ["", "Kilona dikkat et, beslenme uzmanıyla görüş.", ["Bu hafta görüşüyorum hocam", "Aferin, farkı göreceksin.", "c+2,e+3"], ["Kilom normal hocam", "Testler öyle demiyor.", "c-2"]],
    ["", "Rakibin sol bekini iyi izle, zayıf noktası orası.", ["Videolarını izleyeceğim hocam", "Bu ciddiyet hoşuma gidiyor.", "c+3,e-2"], ["Sahada görürüz hocam", "Hazırlıksız gelme.", "c-1"]],
    ["", "Basına takım içinden bilgi sızıyor, bir şey biliyor musun?", ["Bilmiyorum hocam, ben kimseyle konuşmuyorum", "Biliyorum, sana güveniyorum.", "c+2"], ["Tahminim var ama isim vermem", "Arkadaşını korumak güzel ama dikkat et.", "c-1,t+3"]],
    ["pro", "Kaptan bu hafta yok, soyunma odasında konuşmayı sen yapar mısın?", ["Tabii hocam, sorumluluk alırım", "Liderlik ruhu bu işte.", "c+3,t+2,m+2"], ["Bu rolde rahat değilim hocam", "Zamanla öğrenirsin.", "c-1"]],
    ["", "Yeni taktik çalışmalarına ne diyorsun, açık konuş.", ["Bana uyuyor hocam, keyif alıyorum", "Güzel, devam ediyoruz.", "c+2"], ["Açıkçası biraz zorlanıyorum hocam", "Dürüstlüğün için sağ ol, bireysel çalışalım.", "c+1,e-4"]],
    ["", "Antrenmanda takım arkadaşınla tartışmışsın, ne oldu?", ["Benim hatamdı hocam, özür dileyeceğim", "Olgunca bir tavır.", "c+3,t+2"], ["O başlattı hocam", "İkinizi de odama çağırıyorum.", "c-2,t-2"]],
    ["pro", "Bu sezon hedefin ne, kaç dakika oynamak istiyorsun?", ["Her dakikayı hak ederek almak", "İşte doğru cevap.", "c+3"], ["İlk 11'de olmak istiyorum hocam", "Hırslısın, antrenmanda göster.", "c+1,m+1"]],
    ["", "Sosyal medyada hakemi eleştirmişsin, kulüp rahatsız.", ["Haklısınız hocam, sildim", "Akıllıca, ceza almayalım.", "c+1,s-1"], ["Doğruyu yazdım hocam", "Doğru da olsa ceza gelir, dikkat et.", "c-2,s+2"]],
    ["", "Milli maç arasında dinlenmek mi, çalışmak mı istersin?", ["Çalışmak hocam", "Bu açlığı seviyorum.", "c+2,e-6"], ["Biraz dinlenmem lazım hocam", "Tamam, ama formdan düşme.", "e+8"]],
    ["", "Kampa gelecek bir gençle ilgilenir misin, sana çok benziyor.", ["İlgilenirim hocam, ağabeylik yaparım", "Bu çocuk şanslı.", "c+2,f+0.3,e-3"], ["Şu an kendi işim çok yoğun hocam", "Anlaşıldı.", "c-1"]],
    ["", "Penaltıları kimin atacağını konuşacağız, istekli misin?", ["İstekliyim hocam, sorumluluk alırım", "Not ettim.", "c+2,m+2"], ["Takımın en iyi atıcısı atsın", "Takım düşüncen güzel.", "c+2"]],
    ["pro", "Bir yardım kuruluşu için kulüp etkinliği var, katılır mısın?", ["Katılırım hocam", "Başkan da çok sevinecek.", "c+2,f+0.8,s+3,e-4"], ["O gün ailemle sözüm var", "Anlıyorum.", "c-1"]],
    ["", "Yorgun görünüyorsun, bu hafta antrenmanı hafif tutalım mı?", ["Gerek yok hocam, iyiyim", "Kendini zorlama ama.", "c+1,e-3"], ["Olur hocam, iyi gelir", "Tamam, sağlık önce gelir.", "e+10,c-1"]],
    ["", "Maç öncesi soyunma odasında yüksek sesle müzik açmak yasak, arkadaşlarını uyar.", ["Tamam hocam, söylerim", "Sağ ol.", "c+2,t-2"], ["Müzik motive ediyor hocam ama", "Kural kuraldır.", "c-2,t+2"]],
    ["", "Antrenmanı videoya çektim, hareketlerin çok iyiydi.", ["Teşekkürler hocam, daha iyisi gelecek", "Bekliyorum.", "c+2,m+3"], ["Kendimi izlemek garip geliyor", "Alışırsın, gelişmenin yolu bu.", "m+1"]],
    ["", "Yeni gelen oyuncuya şehri gezdirir misin?", ["Gezdiririm hocam, yemeği de ben ısmarlarım", "Takım ruhu böyle oluşur.", "t+4,e-3,$-0.3"], ["Başkası gezdirsin hocam", "Peki, ama bir merhaba de.", "t-1"]],
    ["pro", "Yönetim sözleşmen hakkında fikrimi sordu.", ["Olumlu konuşursanız sevinirim hocam", "Hak ettiğini söyleyeceğim.", "c+1,m+2"], ["Önemli olan sahada ne yaptığım", "Bu cevabı sevdim.", "c+2"]],
  ],
  team: [
    ["", "Kanka bu akşam oyun turnuvası var, geliyor musun?", ["Geliyorum, kupayı ben alırım", "Bekliyoruz, kaybedince ağlama.", "t+3,e-3,m+2"], ["Erken yatacağım bu akşam", "Sıkıcısın ama haklısın.", "t-1,e+3"]],
    ["", "Yarın kahvaltıyı kim ısmarlıyor, sıra sende galiba?", ["Benden, herkes gelsin", "Kral hareket!", "t+4,$-0.3"], ["Geçen hafta ben ısmarlamıştım", "Yalan söyleme, kimse hatırlamıyor.", "t-1"]],
    ["adult", "Maçtan sonra gece dışarı çıkıyoruz, takılır mısın?", ["Gelirim ama erken kaçarım", "Tamam, bir saat bile yeter.", "t+3,e-8,c-1"], ["Hoca duyarsa yanarız, gelmiyorum", "Aslında haklısın, ben de vazgeçtim.", "t-1,c+1"]],
    ["", "Kaleciyle iddiaya girdik, kim daha çok penaltı atacak?", ["Varım, kaybeden yemek ısmarlar", "Kapıştık, hazırlan.", "t+3,e-3"], ["Sakatlık riski var, girmeyeyim", "Korkak!", "t-1"]],
    ["", "Biri soyunma odasında ayakkabıma yapıştırıcı sürmüş, sen misin?", ["Yemin ederim ben değilim", "Bakışların şüpheli ama.", "t+1"], ["Evet benim, nasıl anladın?", "İntikamım soğuk olacak kanka.", "t+2,m+2"]],
    ["adult", "Kanka acil biraz borç lazım, ay sonunda öderim.", ["Gönderdim, acele etme", "Hayatımı kurtardın.", "t+4,$-1"], ["Kusura bakma, ben de sıkışığım", "Anlıyorum, sorun değil.", "t-2"]],
    ["", "Hocanın yeni taktiğini anladın mı, ben hiçbir şey anlamadım.", ["Akşam beraber üzerinden geçelim", "Kralsın, pizza benden.", "t+4,e-3,c+1"], ["Ben de anlamadım açıkçası", "Batıyoruz kanka.", "t+1,m-1"]],
    ["", "Yeni transfer çok yalnız görünüyor, onu aramıza alalım mı?", ["Ben yemeğe çağırırım", "İyi fikir, ben de gelirim.", "t+4,e-2"], ["Önce sahada kendini göstersin", "Biraz soğuksun ama tamam.", "t-1"]],
    ["adult", "Bir tanıdık iddia sitesine üye olalım diyor, girer misin?", ["Asla, futbolcu bahis oynamaz", "Haklısın, ben de vazgeçtim.", "c+1,m+1"], ["Bunu hocaya söylemem lazım", "Abartma kanka, şakaydı.", "t-2,c+2"]],
    ["", "Formamı unuttum, yedeğin var mı?", ["Var, çantamdan al", "Hayat kurtardın!", "t+3"], ["Yok kanka, malzemeciye sor", "Tamam, koşuyorum.", ""]],
    ["", "Bizi tartışan bir video çıkmış, gördün mü?", ["Boş ver, maça odaklanalım", "Haklısın, uygulamayı sildim.", "m+1"], ["Gördüm ve çok sinirlendim", "Sakin ol kanka, cevap verme.", "m-2"]],
    ["", "Kaptanın doğum günü, hediye için para topluyoruz.", ["Benden de olsun", "Hep beraber güzel bir şey aldık.", "t+3,$-0.3"], ["Ben ayrı bir şey alacağım", "Tamam, sürpriz olsun.", "t+2,$-0.4"]],
    ["", "Hocayla aram bozuk, beni kadrodan çıkaracak gibi.", ["Git konuş, ben de arkanda olurum", "Sen gerçek dostsun.", "t+4,c-1"], ["Antrenmanda göster, en iyi cevap o", "Haklısın, susup çalışacağım.", "t+2"]],
    ["", "Deplasman otobüsünde bu sefer DJ sen ol.", ["Tamam, listeyi hazırlıyorum", "Efsane bir yolculuk olacak!", "t+3,m+2"], ["Ben yolda uyuyacağım", "Yine mi uyku?", "e+3"]],
    ["adult", "Bir arkadaşım restoran açtı, takımca gidelim mi?", ["Gidelim, hesabı paylaşırız", "Pazar akşamı, herkese yazdım.", "t+3,e-2,$-0.3"], ["Diyetteyim kanka", "Salata da var!", ""]],
    ["", "Taraftar grubundan biri antrenmanı izlemek istiyor, aracı olur musun?", ["Konuşurum, gelsinler", "Seni çok sevecekler.", "s+4,c-1"], ["Hoca kapalı antrenman istiyor", "Doğru, ben söylerim.", "c+1"]],
    ["", "Derbi yaklaşıyor, gece uyuyamıyorum, sen nasılsın?", ["Ben de heyecanlıyım, nefes egzersizi yap", "Denedim, işe yarıyor.", "t+2,m+1"], ["Ben mışıl mışıl uyuyorum", "Taş kalpli!", "e+3"]],
    ["", "Sakatlığımdan sonra hiç gol atamadım, moralim bozuk.", ["Bir sonraki pozisyonda topu sana atacağım", "Söz mü, bekliyorum.", "t+4"], ["Herkes bunu yaşıyor, sabret", "Haklısın, sağ ol.", "t+2"]],
    ["adult", "Hafta sonu takımca paintball yapalım mı?", ["Varım, takımı ben seçiyorum", "Vuruşmaya hazır ol!", "t+4,e-6,m+3"], ["Sakatlanmayalım, bowling olsun", "Bowling de olur.", "t+2,e-2"]],
    ["", "Yeni kramponumu beğendin mi, çok pahalıydı.", ["Efsane görünüyor", "Gol atamazsam iade ederim.", "t+2"], ["Krampon değil ayak önemli", "Çok bilmiş!", "t-1"]],
    ["", "Soyunma odasının müziği yine çok kötü, bir şey yap.", ["Ben hallederim", "Kurtarıcımız!", "t+3"], ["Kaptanın listesi, karışmayayım", "Cesaretsiz.", "t-1"]],
    ["", "Maçta neden o pası bana vermedin, boştum.", ["Haklısın kanka, görmedim", "Tamam, bir dahakine.", "t+2"], ["Şut açısını ben daha iyi görmüştüm", "Bencillik yapma ama.", "t-3"]],
    ["adult", "Kanka yeni araba alacağım, hangi modeli önerirsin?", ["Gel beraber bakalım", "Galeride buluşuyoruz.", "t+3,e-3"], ["Ekonomik bir şey al", "Sen ne sıkıcısın.", "t+1"]],
    ["", "Yarın sabah koşuya beraber çıkalım mı?", ["Çıkalım, 7'de kapındayım", "Gelmezsen ararım.", "t+3,e-5,c+1"], ["Ben akşam koşarım", "Tembel!", "e+2"]],
    ["", "Kulüp yeni eşofman vermiş, rengi korkunç.", ["Ben beğendim aslında", "Zevkine kurban.", "t+1"], ["Fotoğraf çekip dalga geçelim", "Paylaştım, taraftar gülmekten öldü.", "s+3,c-1"]],
    ["", "Hoca kimseye izin vermiyor, birlikte konuşalım mı?", ["Kaptanla beraber gidelim", "Mantıklı.", "t+3,c-1"], ["Kural kuraldır kanka", "Hocanın adamı.", "t-2,c+2"]],
    ["", "Antrenmandan sonra ek şut çalışması yapalım mı?", ["Yapalım, kaleciyi de çağır", "Kale başında buluşalım.", "t+3,e-5,c+2"], ["Bugün bacaklarım bitti", "Yarın o zaman.", "e+2"]],
    ["adult", "Takımdan biri seni basına kötü anlatmış, duydun mu?", ["Önce onunla yüz yüze konuşacağım", "Olgunluk bu işte.", "t+2,m-1"], ["Umursamıyorum, sahada konuşurum", "Bu kafayla devam.", "m+1"]],
    ["", "Taraftarlar maç sonu bizi bekliyor, imza dağıtalım mı?", ["Dağıtalım, onlar sayesindeyiz", "Çocukların yüzü güldü.", "s+5,e-3,f+0.4"], ["Çok yorgunum, sadece el sallarım", "Anlıyorlar.", "s+1"]],
    ["", "Yarın kim erken gelirse topları o toplar, haberin olsun.", ["Ben erkenciyim, sorun değil", "Kahraman!", "t+2,c+1,e-2"], ["Ben geç gelirim o zaman", "Kurnaz!", "t-1"]],
  ],
  agent: [
    ["pro", "Bir spor içeceği markası reklam yüzü arıyor, çekim bir gün sürer.", ["Kabul et, iyi para", "Anlaşmayı imzaladım.", "$+3,f+1,e-6"], ["Maç haftasında olmaz", "Erteleyemiyorlar, fırsat kaçtı.", "m-1"]],
    ["pro", "Bir televizyon programı konuk olmanı istiyor.", ["Giderim, eğlenceli olur", "Pazartesi akşamı canlı yayın.", "f+1.5,e-5,s+2"], ["Şu an kamera önüne çıkmayalım", "Doğru, sessiz kalmak da bir strateji.", ""]],
    ["pro", "Bir yatırımcı gece kulübüne ortak olmanı teklif ediyor.", ["Futbolcu imajına uymaz, reddet", "Akıllıca, reddettim.", "m+1,c+1"], ["İyi para kazandırır, değerlendirelim", "Riskli ama anlaştım.", "$+2,c-2,f-0.5"]],
    ["", "Bir yayınevi hayatını kitap yapmak istiyor.", ["Erken ama düşünebiliriz", "Sezon sonuna erteledim.", "m+1"], ["Hemen başlayalım", "Bir yazar ayarladım, haftada bir saat konuşacaksınız.", "f+1,$+1,e-4"]],
    ["pro", "Bir hayır kurumuyla imza günü düzenleyelim mi?", ["Varım, ücret istemiyorum", "Herkes çok etkilendi.", "f+1,s+4,e-4"], ["Bu ay takvim dolu", "Bir dahaki sefere.", ""]],
    ["pro", "Bir oyun şirketi seni kapak sporcusu yapmak istiyor.", ["Harika, şartları gönder", "Anlaşma tamam!", "$+2.5,f+1.5"], ["Oyundaki puanım düşük olursa kızarım", "Haha, yüksek puan şartı koydum.", "m+2,$+2"]],
    ["pro", "Kulübe daha yakın yeni bir ev buldum.", ["Taşınalım, yol yormasın", "Nakliye şirketini ayarladım.", "e+5,$-2"], ["Mahallemi seviyorum", "Peki, kalıyoruz.", "m+1"]],
    ["pro", "Basın transfer olacağını yazıyor, açıklama yapalım mı?", ["Kulübümdeyim diye açıklama yap", "Taraftar çok mutlu.", "s+4,c+2"], ["Hiçbir şey söyleme", "Spekülasyon büyüyor ama.", "m-1,f+0.5"]],
    ["pro", "Bir moda markası seni defileye davet etti.", ["Giderim, tarzıma güvenirim", "Fotoğraflar her yerde!", "f+1.5,e-5"], ["Bana göre değil", "Peki, reddettim.", ""]],
    ["", "Kişisel antrenör tutmayı düşünür müsün?", ["Tutalım, gelişmek istiyorum", "En iyisini buldum.", "$-1.5,e-3,m+2"], ["Kulübün antrenörleri yeter", "Tasarruf iyidir.", ""]],
    ["pro", "Bir saat markası adına özel seri yapmak istiyor.", ["Kabul, adım saatte olsun", "Satışlar başladı!", "$+3,f+1"], ["Şimdilik marka işi istemiyorum", "Anlaşıldı.", ""]],
    ["", "Sosyal medya hesaplarını bir ajansa yönettirelim mi?", ["Yönettirelim, daha profesyonel olur", "Takipçiler artıyor.", "$-1,f+1"], ["Kendim yönetirim, samimi olsun", "Taraftar samimiyeti sever.", "s+2"]],
    ["pro", "Bir siyasetçi seninle fotoğraf çektirmek istiyor.", ["Siyasete karışmayalım, reddet", "Doğru karar.", "s+2"], ["Bir fotoğraf zarar vermez", "Taraftar ikiye bölündü.", "s-3,f+0.5"]],
    ["pro", "Mali danışman yeni bir plan hazırladı, imzalar mısın?", ["Önce okuyup anlamam lazım", "Akıllıca, toplantı ayarladım.", "e-2,m+1"], ["Sana güveniyorum, imzalarım", "İmzaladın, her şey yolunda.", "$+1"]],
    ["", "Çocuklar için ücretsiz futbol kampı açalım mı?", ["Açalım, geri vermek önemli", "Çocuklar sırada bekliyor!", "f+1.2,s+4,$-1.5,e-4"], ["Şu an zamanım yok", "Sezon sonu belki.", ""]],
    ["pro", "Bir belgesel ekibi sezon boyunca seni takip etmek istiyor.", ["Kabul, hikayemi anlatalım", "Çekimler başladı.", "f+2,e-4,m+1"], ["Kamera her yerde olmasın", "Haklısın, reddettim.", "m+1"]],
    ["pro", "Rakip bir kulüp seninle gizlice görüşmek istiyor.", ["Kulübüme saygısızlık olur, görüşmem", "Doğru, bilgi bende kalsın.", "c+2"], ["Bir kahve içmekten zarar gelmez", "Görüştük, ilgileri büyük.", "m+2,c-2"]],
    ["", "Bir podcast için sorular gönderdiler.", ["Cevaplarım, eğlenceli olur", "Bölüm çok dinlendi.", "f+0.8,e-2"], ["Röportajlar bana göre değil", "Peki.", ""]],
  ],
  friend: [
    ["adult", "Kanka düğünüm var, sağdıcım olur musun?", ["Onur duyarım", "Kardeşimsin sen.", "r+6,e-6,$-0.5"], ["Maç takvimim çok yoğun kanka", "Anlıyorum ama kırıldım.", "r-4"]],
    ["adult", "Kanka iş kuruyorum, biraz sermaye lazım.", ["Planını gönder, bakarım", "Gönderdim, çok heyecanlıyım!", "r+2"], ["Arkadaşlıkta para işi olmaz", "Haklısın, aramız bozulmasın.", "r-2"]],
    ["", "Eski okul takımımız maç yapıyor, sen de gel.", ["Gelirim, eski günlerdeki gibi", "Herkes çıldıracak!", "r+5,e-5,m+3"], ["Sakatlanmayayım, izlemeye gelirim", "Kenardan bağırman yeter.", "r+2"]],
    ["", "Sevgilimden ayrıldım, çok kötüyüm.", ["Akşam geliyorum, konuşuruz", "Sen olmasan ne yapardım.", "r+6,e-4"], ["Geçer kanka, zaman her şeyin ilacı", "Biliyorum ama çok zor.", "r+1"]],
    ["", "Maç biletine ihtiyacım var, dört kişiyiz.", ["Ayarlarım, misafirimsiniz", "Kralsın, herkes bayılacak.", "r+5,$-0.5"], ["Kulüp ancak iki bilet veriyor", "İki de olur, sağ ol.", "r+2"]],
    ["adult", "Kanka bu gece büyük bir parti var, geliyorsun!", ["Bu hafta olmaz, maç var", "Peki, sen bilirsin.", "r-2,c+1"], ["Geliyorum ama gece yarısı çıkarım", "Söz verdin kanka!", "r+4,e-8,c-1"]],
    ["", "Annem seni çok soruyor, bir ara bize gel.", ["Bu hafta uğrarım", "Annem börek yapıyor!", "r+4,m+2,e-2"], ["Selam söyle, sezon arası gelirim", "Söylerim.", "r+1"]],
    ["", "Yeni bir oyun çıktı, online beraber oynayalım mı?", ["Akşam bağlanırım", "Takım arkadaşı olalım.", "r+3,m+2,e-2"], ["Ekran başında çok kalmamalıyım", "Sıkıcısın ama haklısın.", "e+2"]],
    ["adult", "Kanka hafta sonu arabanı ödünç verir misin?", ["Al ama dikkatli kullan", "Çizik bile olmayacak.", "r+4"], ["Arabamı kimseye vermiyorum", "Tamam, anlarım.", "r-2"]],
    ["", "Senin hakkında internette bir dedikodu çıkmış, yalan değil mi?", ["Tamamen yalan, takma", "Biliyordum zaten.", "r+1"], ["Bana öyle şeyler sorma", "Peki, karışmıyorum.", "r-1"]],
    ["", "Çocukluk fotoğrafımızı paylaştım, kızmazsın değil mi?", ["Çok güzel, ben de yorum yazdım", "Herkes seni tanıdı!", "r+3,f+0.4"], ["Bana sormadan paylaşma ama", "Sildim, haklısın.", "r-2"]],
    ["", "Kanka antrenmana gelip seni ziyaret edebilir miyim?", ["Gel, tesisleri gezdiririm", "Her yerde fotoğraf çekeceğim!", "r+5,c-1"], ["Antrenmanlar kapalı kanka, sezon sonu", "Tamam, bekliyorum.", "r-1"]],
    ["adult", "Bir arkadaşım dizide oynuyor, set ziyaretine gidelim mi?", ["Gidelim, çok merak ediyorum", "Sette herkes seni sordu.", "r+3,f+0.6,e-4"], ["Kameralardan uzak durmam lazım", "Anlaştık.", ""]],
    ["", "Mahallede çocuklar için turnuva yapıyoruz, ödülleri verir misin?", ["Kupaları ben alırım", "Çocuklar hayatlarının gününü yaşayacak.", "r+3,s+3,f+0.5,$-0.6"], ["İmzalı top gönderirim", "Çok sevinecekler.", "r+2,s+1"]],
    ["", "Hatırlıyor musun, ilk maçımızda kendi kalemize vurmuştun.", ["Hâlâ utanıyorum", "Asla unutmayacağım!", "r+3,m+1"], ["Sen de penaltı kaçırmıştın", "Haha, berabereyiz.", "r+2"]],
    ["adult", "Kanka hastaneye kaldırıldım, ciddi bir şey yok ama.", ["Hemen geliyorum", "Seni görünce iyileştim.", "r+7,e-5"], ["Geçmiş olsun, çiçek gönderiyorum", "Çok naziksin.", "r+3,$-0.2"]],
    ["", "Yarın sınavım var, bana şans dile.", ["Bol şans, sen yaparsın", "Sayende geçtim!", "r+3"], ["Gol atarsam sana armağan edeceğim", "Söz mü, izliyorum!", "r+4,m+1"]],
    ["", "Senin forma numaranı dövme yaptıracağım!", ["Çılgınsın ama çok duygulandım", "Fotoğrafını gönderdim.", "r+4,m+2"], ["Sakın, transfer olursam ne yapacaksın?", "Haha, haklısın.", "r+1"]],
    ["adult", "Kanka başka bir şehirde iş buldum, taşınıyorum.", ["Üzüldüm ama senin adına çok sevindim", "Her maçına geleceğim.", "r+3,m-1"], ["Veda yemeği benden", "Unutulmaz bir akşamdı.", "r+5,e-3,$-0.4"]],
    ["", "Bir yardım kampanyası için video çeker misin?", ["Çekerim, metni gönder", "Bağışlar ikiye katlandı!", "r+3,f+0.8,e-2"], ["Şu an olmaz kanka", "Peki.", "r-1"]],
    ["", "Seni televizyonda gördüm, çok havalı konuşmuşsun.", ["Heyecandan titriyordum", "Hiç belli olmadı.", "r+2,m+2"], ["Menajerim ezberletti", "Haha, belliydi.", "r+2"]],
    ["", "Kanka eski öğretmenimiz emekli oluyor.", ["Hediyesini ben alayım", "Çok duygulanacak.", "r+3,m+2,$-0.4"], ["Bir mesaj atarım", "Mutlu olur.", "r+1"]],
    ["adult", "Biri senin adınla sahte hesap açmış, ne yapalım?", ["Kulübün avukatına bildireyim", "Hesap kapandı.", "r+2,e-1"], ["Takma, çok önemli değil", "Ama insanları dolandırıyorlar.", "f-0.4"]],
    ["", "Hafta sonu kamp ateşi yapacağız, sen de gel.", ["Gelirim, gitarı getiririm", "Şarkıları sen söylüyorsun!", "r+5,e-6,m+3"], ["Maçtan sonra çok yorgun olurum", "Sonra gel o zaman.", "r-1,e+3"]],
    ["", "Senin için bir tezahürat besteledim, dinle!", ["Efsane olmuş", "Tribüne göndereceğim!", "r+4,s+2"], ["Biraz utandım", "Utanma, hep beraber söyleyecekler.", "r+2"]],
    ["adult", "Kanka evleniyorum, nikah şahidim olur musun?", ["Seve seve", "Kardeşimsin.", "r+7,e-4,$-0.6"], ["O hafta kampta olabilirim", "Tarihe beraber bakalım.", "r+1"]],
  ],
};

const MsgX = {
  // koşul etiketleri
  flags() {
    const s = Game.state, p = s.player, L = typeof Life !== 'undefined' ? Life.ensure(p) : {};
    const r = s.lastReport, f = !!(r && r.w && String(r.w).indexOf(String(s.season.year)) === 0 && s.season.round > 0);
    let wk = 0; try { wk = Game.weeklyIncome(); } catch (e) { wk = 0; }
    const street = Game.inStreet(), youth = Game.isYouth();
    return {
      young: p.age <= 17, kid: p.age <= 12, adult: p.age >= 18,
      gf: !!L.gf, nogf: !L.gf, married: !!(L.gf && L.gf.married), single: !!(L.gf && !L.gf.married),
      pro: !street && !youth, rich: p.money >= Math.max(20000, wk * 20), f20: (p.fame || 0) >= 20,
      win: f && r.res === 'W', loss: f && r.res === 'L',
    };
  },
  ok(cond, F) { return !cond || cond.split(' ').every((c) => F[c]); },
  pool(id) { return id === 'mom' || id === 'dad' || id === 'gf' || id === 'coach' || id === 'team' || id === 'agent' ? id : /^fr?\d/.test(id) ? 'friend' : null; },
  // phone.js conv(): mevcut listeye eklenecek mesajlar
  list(id) {
    try {
      const k = MsgX.pool(id), arr = k && MSGX[k];
      if (!arr || !Game.state || !Game.state.player) return [];
      const F = MsgX.flags();
      return arr.filter((m) => MsgX.ok(m[0], F)).map((m) => ({ k: 'mx', t: m[1], x: /\b(win|loss)\b/.test(m[0]), r: [m[2], m[3]].map((q) => ({ t: q[0], ok: q[1], fx: q[2] || '-' })) }));
    } catch (e) { return []; }
  },
  // haftanın mesajı günlüğe yazıldıktan sonra koşullar değişse de cevaplar doğru soruya bağlı kalır
  byText(txt) {
    for (const k in MSGX) {
      const m = MSGX[k].find((x) => x[1] === txt);
      if (m) return [m[2], m[3]].map((q) => ({ t: q[0], ok: q[1], fx: q[2] || '-' }));
    }
    return null;
  },
  // cevabın etkisi; telefonda küçük not olarak gösterilecek satırları döner
  apply(fx, id) {
    const s = Game.state, p = s && s.player;
    if (!p || !fx || fx === '-') return [];
    const L = typeof Life !== 'undefined' ? Life.ensure(p) : {};
    const out = [];
    const T = (x) => (typeof I18N !== 'undefined' && I18N.t ? I18N.t(x) : x);
    const sg = (v) => (v > 0 ? '+' : '') + (Math.abs(v) < 1 ? v.toFixed(1) : Math.round(v));
    fx.split(',').forEach((part) => {
      const m = /^([mefctsgr$])([+-][\d.]+)$/.exec(part.trim());
      if (!m) return;
      const k = m[1], v = parseFloat(m[2]);
      if (!isFinite(v) || !v) return;
      if (k === 'm') { Player.addMorale(p, v); out.push(`${T('Moral')} ${sg(v)}`); }
      else if (k === 'e') { Player.addEnergy(p, v); out.push(`${T('Enerji')} ${sg(v)}`); }
      else if (k === 'f') { Player.addFame(p, v); out.push(`${T('Ün')} ${sg(v)}`); }
      else if (k === 'c' || k === 't' || k === 's') {
        if (k === 'c' && Game.inStreet()) return;
        const key = { c: 'coach', t: 'team', s: 'fans' }[k];
        Player.addRel(p, key, v);
        out.push(`${T({ c: 'Hoca', t: 'Takım', s: 'Taraftar' }[k])} ${sg(v)}`);
      } else if (k === 'g') {
        if (!L.gf) return;
        L.gf.rel = U.clamp((L.gf.rel || 50) + v, 0, 100);
        out.push(`${T('İlişki')} ${sg(v)}`);
      } else if (k === 'r') {
        const f = typeof Friends !== 'undefined' && Friends.list ? Friends.list().find((x, i) => 'fr' + (x.id || i) === id || 'f' + (x.id != null ? x.id : i) === id) : null;
        if (!f) return;
        f.rel = U.clamp((f.rel || 60) + v, 0, 100);
        out.push(`${T('Arkadaşlık')} ${sg(v)}`);
      } else if (k === '$') {
        let wk = 0; try { wk = Game.weeklyIncome(); } catch (e) { wk = 0; }
        let amt = Math.round(Math.max(wk, 300) * Math.abs(v) / 50) * 50;
        if (v < 0) { amt = Math.min(amt, Math.max(0, Math.floor(p.money))); if (!amt) return; p.money -= amt; out.push(`-${U.money(amt)}`); }
        else { p.money += amt; out.push(`+${U.money(amt)}`); }
      }
    });
    return out;
  },
};
