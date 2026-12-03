# Kitaplığım — çalışma notları

Kullanıcının kişisel kitap takip uygulaması. Bu dosyayı her yeni sohbet otomatik okur.

## Kullanıcıyla konuşma
- **Türkçe** yaz, Türkçe imla kurallarına uy. "Metin" büyük M ile.
- **Kısa cevap ver.** Uzun açıklama istemiyor; isterse sorar. Yaptığını birkaç madde ile söyle.
- Kullanıcının e-posta adresi gizli; hiçbir dış isteğe, commit'e, dosyaya koyma.
- Sohbette API anahtarı / parola / token **isteme**.
- "Ana ekrandaki uygulamayı sil" deme (veriler kaybolabilir).
- Firebase işi şimdilik bekliyor; önerme, ekleme.
- Korsan dosya ya da hayran (fan) çevirisi ekleme, açma, arama. Adı z-library vb. olan yüklemeleri açma.

## Depolar
- **Uygulama:** `SanukiVox/bookticker` (bu depo). Vanilla JS PWA, GitHub Pages'te yayında. Derleme yok.
  Geliştirme dalı: `claude/program-yazma-8tqnyq` (Pages buradan yayınlanıyor).
- **Veri:** `SanukiVox/bookticker-data` (`main`). `kitapligim.json` = tüm kitaplar, `covers/` = kapaklar.
  Uygulama bu dosyayla eşitlenir.

## Uygulama değişikliği yayınlarken
1. `sw.js` içindeki `VERSION` ve `js/views/settings.js` içindeki `APP_VERSION` sürümünü birlikte artır.
2. Yeni JS dosyası eklediysen `sw.js` önbellek listesine de ekle.
3. Test: `python3 -m http.server 8765` + Playwright (Chromium hazır kurulu). Veri gerekirse `kitapligim.json`'u
   geçici olarak `_t/k.json`'a kopyala, iş bitince depodan çıkar.
4. Commit → push. Push reddedilirse `git fetch` + merge, sonra tekrar push (force yok).

## Önemli dosyalar
- `js/store.js` — veri modeli, `CRITERIA`, `SPICY_LABELS`. Puanlama tanımları: `DEGERLENDIRME_SISTEMI.md`.
- `js/sync.js` — GitHub eşitleme; alan alan birleştirir, `fieldAt` zaman damgalarına bakar.
- `js/views/reader.js` — EPUB/PDF okuyucu; sözlük (`wordpick.js`), bölüm çevirisi (`chaptr.js`, Google translate **GET** + MyMemory yedek; Safari POST'u engelliyor).
- `js/views/hall.js` + `house.js` — three.js (r160, `vendor/`) 3D ev: alt kat = eğlence katı (bar, oturma alanı, sinema, kış bahçesi; batı ve uç duvar boydan cam), 1. kat, 2. kat, çatı = çalışma odası (U kitaplık + şehre bakan masa; `UO`/`uX`/`uZ` ile eski oda düzeni çatıya döndürülür), asansör, merdiven, Puhu baykuş maskotu.
  `makeWarp` binayı genişletir; son ölçülerle elle yerleştirilen eşyalar `userData.fixed = true` ile işaretlenir.
- `js/ambience.js` — ortam sesleri/müzik (WebAudio, dosyasız).
- `js/pdfshrink.js` + `views/shrinkpdf.js` — PDF küçültme. `views/detail.js` — "✈️ Telegram'da ara" (iOS'ta başlığı panoya kopyalayıp Telegram'ı açar).

## Kitap eklerken (veri deposu)
- Kitap eklenince **kapak (`coverOrig`), Goodreads puanı (`goodreads`) ve oy sayısı (`goodreadsVotes`)** mutlaka doldurulsun.
- **Serinin diğer kitaplarını da ekle** (seri adı `series`, sıra `seriesOrder`). Tek kitapsa `series` boş.
- Bulunamayan kitabı zorlama; uydurma bilgi yazma, bilinmeyeni notta belirt.
- Türkçesi varsa Türkçe başlık + yayınevi; yoksa `translation: 'Yok'` ve notta "Türkçesi yok".
- Aynı ad başka kitapta olabilir: varlık kontrolünü `originalTitle` + yazar ile yap.
- Mevcut verilerde **yalnızca boş alanları doldur**; dolu alanı ancak açıkça yanlışsa ya da kullanıcı onaylarsa değiştir.
- Elle değiştirilen her alana `fieldAt[alan] = şimdi` vur (`tools/kstamp.py` → `stamp(book, alanlar, now)`), yoksa eşitlemede geri döner.
  Silinen kitap: `d['deleted'][id] = zaman`.
- JSON'u **`indent=1`, `ensure_ascii=False`** ile yaz (başka girinti tüm dosyayı değişmiş gösterir).
- Örnek kayıt için dosyadaki son kitaplara bak (puan alanları `scores`, `quality`, `spicy`, `tags`, `warnings`, `summary`, `review`).
- Kapak/puan için: `gh api -X POST repos/SanukiVox/bookticker-data/actions/workflows/kapak-bul.yml/dispatches -f ref=main`.
  İş 40 dk ile sınırlı; listenin sonundaki yeni kitaplara sıra gelmeyebilir. Gelmezse Goodreads sayfasından
  (`og:image`, `ratingValue`, `ratingCount`) kendin çekip yaz.
- Diğer işler: `yenilikler.yml` (aylık yeni çıkan kitap kontrolü).

## Commit
Commit mesajı Türkçe ve kısa. Mesajlara model adı yazma (yalnızca ortamın istediği imza satırları).
