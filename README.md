# Nöbette

Türkiye'de nöbetçi eczane aramak için geliştirilmiş bir Next.js prototipi.
İl ve ilçe seçimi, isteğe bağlı konum izni, harita, adres ve telefon bilgileri
ile son sorguların çevrimdışı önbelleğini bir araya getirir.

**Durum:** Geliştirme aşamasında. Canlı veri, önbellek ve demo kayıtları aynı
şey değildir. Bir eczanenin nöbet saatini veya açık olduğunu uygulama tek başına
garanti etmez. Yola çıkmadan önce resmi nöbet listesi veya eczane ile doğrulayın.
Acil sağlık durumunda bu prototipe güvenmeyin; uygulama tıbbi tavsiye sunmaz.

## Yerel kurulum

Desteklenen Node.js 26 LTS sürümü ve npm kullanın. Projenin Next.js sürümünün
teknik alt sınırı 20.9 olsa da bu bir güncel runtime önerisi değildir.

```sh
npm ci
npm run dev
```

Tarayıcıda http://localhost:3000 adresini açın.

İsteğe bağlı veri sağlayıcılarını yapılandırmak için `.env.example` dosyasını
`.env.local` olarak kopyalayın. Anahtarları yalnızca kendi yerel ortamınızda
veya dağıtım ortamının gizli değişkenlerinde saklayın. Sağlayıcıları
yapılandırmadan alınan sonuçları gerçek nöbet verisi kabul etmeyin.

## Verinin kaynağı

- İzmir Büyükşehir Belediyesi açık veri kaynağı (İzmir).
- CollectAPI (anahtar gerektiren ticari kaynak).
- Supabase (yapılandırıldığında yedek veya önbellek kaynağı).
- Demo sağlayıcı (gerçek nöbet bilgisi olarak kullanılmamalı).

Harita, konum, paylaşım kartı, OCR ve önbellek bileşenleri kaynak kodda bulunur.
Bunların varlığı üretim güvenilirliği, eksiksiz ülke kapsamı, güncel veri veya
KVKK uyumluluğunun bağımsız olarak doğrulandığı anlamına gelmez.

## Geliştirme

```sh
npm run lint
npm run test
npm run build
npx playwright test
```

Playwright için tarayıcı kurulumunun ayrıca yapılması gerekebilir.
CI yapılandırması ve güncel sonuçlar [Actions](https://github.com/creativedictatr/nobette/actions) bölümündedir.
Bu README sabit bir başarılı test sayısı iddia etmez.

## Lisans

Depoda ayrı bir açık kaynak lisans dosyası henüz bulunmuyor. Herkese açık kaynak
kod, kendiliğinden yeniden dağıtım lisansı anlamına gelmez.
