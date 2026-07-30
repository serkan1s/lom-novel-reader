# LOM

Kişisel, İngilizce–Türkçe novel okuyucusu. Novel adıyla iki kaynağı bulur,
ilk üç bölümü paragraf bazında doğrular, açılan bölümü kalıcı saklar ve sonraki
beş bölümü hazırlar.

## Yerel geliştirme

```bash
npm install
npm run dev
```

`http://localhost:3000` adresindeki geliştirme hesabı:

- Kullanıcı adı: `serkan`
- Parola: `lom`

Yerelde hazırlanan kütüphane `.lom-data/` altında JSON olarak saklanır. Mevcut
Lord of Mysteries seed verisi ilk açılışta otomatik olarak kütüphaneye eklenir.

## Akış

- Ana sayfa her novel için son okunan bölümü ve toplam bölüm sayısını gösterir.
- “Yeni novel” Royal Road ve Novel Türk üzerinde ayrı arama yapar.
- İlk üç bölümün iki dilde paragraf sayıları birebir eşleşirse novel yayınlanır.
- Bölüm ilk açılışında kaynaktan alınır ve kalıcı saklanır.
- Açılan bölümden sonraki beş bölüm arka planda hazırlanır.
- Sonraki bir bölüm eşleşmezse içerik gizlenmez; okuyucunun üstünde neden ve iki
  kaynak bağlantısı gösterilir.
- Dil düğmesi mevcut LOM okuyucu deneyimindeki gibi sayfayı yeniden indirmeden
  İngilizce ve Türkçe arasında geçiş yapar.

## Production ayarları

`.env.example` dosyasını temel al. Production ortamında şunlar gerekir:

- `LOM_USERNAME`
- `LOM_PASSWORD_SCRYPT`
- `LOM_SESSION_SECRET`
- `BLOB_READ_WRITE_TOKEN`

Dağıtık login deneme sınırlaması istersen ayrıca
`UPSTASH_REDIS_REST_URL` ve `UPSTASH_REDIS_REST_TOKEN` ekleyebilirsin. Bunlar
olmadan uygulama Vercel instance’ı içinde çalışan yerel sınıra geri döner; login
sayfası çökmez.

Parola hash’i üretmek için:

```bash
npm run auth:hash -- "güçlü-parolan"
```

Vercel Blob, novel metadata’sını, bölüm içeriklerini, hazırlama durumunu ve okuma
ilerlemesini private objeler olarak kalıcı saklar. Upstash yalnızca isteğe bağlı
dağıtık login deneme sınırlaması için kullanılır.

## Kontrol

```bash
npm run check
npm audit --omit=dev
```

`npm run check` typecheck, 12 otomatik test ve production build çalıştırır.
