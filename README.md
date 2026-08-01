# LOM

Kişisel, İngilizce–Türkçe novel okuyucusu. Her production build öncesinde
kaynaklardan yeniden doğrulanan katalogdan novel ekler, açılan bölümü kalıcı
saklar ve sonraki beş bölümü hazırlar.

## Yerel geliştirme

```bash
npm install
npm run dev
```

`http://localhost:3000` adresini doğrudan aç. Login, `.env`, veritabanı veya
harici storage kurulumu gerekmez.

## Akış

- Ana sayfa her novel için son okunan bölümü ve toplam bölüm sayısını gösterir.
- “Yeni novel” çalışma anında kaynak araması yapmadan doğrulanmış kataloğu
  gösterir.
- Build üreticisi 100 adayı kontrol eder ve iki dilde kullanılabilir en az 90
  novel bulamazsa build’i durdurur. Güncel başarılı üretim 94 novel içerir.
- 16 sitelik kaynak havuzunun çalışan adaptörleri İngilizce için NovelBin,
  NovelFull, NovelRoll ve Royal Road; Türkçe için Novel Oku TR, Novel Türk ve
  Novel Gecesi’dir. Diğer kayıtlar yedek kaynak araştırması için tutulur.
- İlk bölümün iki dilde hikâye akışı build sırasında kontrol edilir. Metinler
  dolu ve uzunlukları uyumluysa yalnızca paragraf bölme farkı novelin
  reddedilmesine neden olmaz; katalogda uyarılı olarak işaretlenir.
- Novel metadata'sı ve okuma ilerlemesi tarayıcının `localStorage` alanında,
  hazırlanan bölümler ise daha geniş kapasiteli `IndexedDB` alanında saklanır.
- Bölüm ilk açılışında kaynaktan alınır ve aynı tarayıcıda kalıcı saklanır.
- Açılan bölümden sonraki beş bölüm arka planda hazırlanır.
- Sonraki bir bölüm eşleşmezse içerik gizlenmez; okuyucunun üstünde neden ve iki
  kaynak bağlantısı gösterilir.
- Dil düğmesi mevcut LOM okuyucu deneyimindeki gibi sayfayı yeniden indirmeden
  İngilizce ve Türkçe arasında geçiş yapar.

Repoda statik `data/catalog.json` bulunmaz. `scripts/catalog/seeds.ts` yalnızca
100 adayın kaynak ipuçlarını tutar; `scripts/build-catalog.ts` gerçek kataloğu
her build’de yeniden üretir. Katalog kayıtları yalnızca kaynak kimliklerini
saklar; binlerce bölümün adresi gerektiğinde üretilir. Bu sayede büyük noveller
`localStorage` sınırını doldurmaz.

```bash
npm run catalog:build
```

## Kalıcılık

Veriler sunucuda değil tarayıcı profilinde tutulur. Aynı cihaz ve aynı tarayıcı
profilinde sayfa yenilense veya site yeniden deploy edilse de kalır. Gizli mod,
tarayıcı verilerini temizleme ya da farklı cihaz/tarayıcı kullanma ayrı bir
kütüphane oluşturur.

## Kontrol

```bash
npm run check
npm audit --omit=dev
```

`npm run check` typecheck, otomatik testler ve production build çalıştırır.
