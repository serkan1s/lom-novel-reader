# LOM

Kişisel, İngilizce–Türkçe novel okuyucusu. Yayın öncesinde ilk bölümü
karşılaştırılmış geniş katalogdan novel ekler, açılan bölümü kalıcı saklar ve
sonraki beş bölümü hazırlar.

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
- Katalogdaki 70 novelin İngilizce kaynağı NovelBin; Türkçe kaynağı Novel Oku
  TR veya Novel Gecesi’dir.
- İlk bölümün iki dilde hikâye akışı yayın öncesinde kontrol edilir. Anlamlı
  kayma oluşturmayan küçük paragraf bölme farkları kabul edilir.
- Novel metadata'sı ve okuma ilerlemesi tarayıcının `localStorage` alanında,
  hazırlanan bölümler ise daha geniş kapasiteli `IndexedDB` alanında saklanır.
- Bölüm ilk açılışında kaynaktan alınır ve aynı tarayıcıda kalıcı saklanır.
- Açılan bölümden sonraki beş bölüm arka planda hazırlanır.
- Sonraki bir bölüm eşleşmezse içerik gizlenmez; okuyucunun üstünde neden ve iki
  kaynak bağlantısı gösterilir.
- Dil düğmesi mevcut LOM okuyucu deneyimindeki gibi sayfayı yeniden indirmeden
  İngilizce ve Türkçe arasında geçiş yapar.

Katalog kayıtları yalnızca kaynak kimliklerini saklar; binlerce bölümün adresi
gerektiğinde üretilir. Bu sayede büyük noveller `localStorage` sınırını
doldurmaz.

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
