# Sipariş Hazırlama

Cari, marka ve ürün seçerek sipariş sepeti hazırlama uygulaması. Hem web sitesi hem Android uygulaması olarak çalışır.

- **Web:** https://deenizacar.github.io/siparishazirlama/
- **Android APK:** https://deenizacar.github.io/siparishazirlama/apk/

## Ekran

- **Üst panel:** günün tarihi (`Tarih:`).
- **Sekmeler:** en baştaki **+** sekmesi her dokunuşta en sağa yeni bir **Yeni Sipariş** sekmesi açar ve ona geçer.
  Aktif sekmenin iki yanındaki oklar sekmeyi sola / sağa taşır; + sekmesi taşınamaz, hiçbir sekme onun soluna geçemez.
  Carisi seçilmemiş bir sipariş varken yeni sipariş açılamaz (o siparişe geçilir).
  Her sekmedeki **×** siparişi siler: cari seçilmemiş ve sepet boşsa sormadan, değilse onay alarak.
- **Sipariş sekmesi – üst panel:** `Cari :` (cari adı, alt satırda semt / ilçe / il) ve **Seç** düğmesi,
  altında **Şoför** ve **Plaka** seçim kutuları (Teslim Formu ile aynı: Şoför = Personel'de aktif ve görevi Şoför olanlar,
  Plaka = Araçlar'da Sevkiyat Aracı işaretli olanlar). **Seç**, **Cari Arama programının kendisini** seçim modunda açar; cariye çift dokununca
  cari buraya gelir. Arama ekranı bu programda yazılmaz, Cari Arama'daki her değişiklik burada da geçerlidir
  (`www/js/cari-sec.js`, Cari Arama deposundaki `entegrasyon/` klasöründen `kur.mjs` ile kopyalanır).
- **Sipariş sekmesi – alt panel:**
  - **Markalar:** en üstte **KARIŞIK**, altında Markalar programındaki aktif markalar; tek seçimli radio.
    Yeni sekmede, sekmeler arası her geçişte ve program açılışında **KARIŞIK** seçili gelir.
    Sığmayan marka adı `...` ile kısaltılır.
  - **Ürünler**, Ürünler programındaki sekmelerle aynı sırada (altında ürün olmayan sekmeler gösterilmez); ilk satır seçili gelir.
    Ürüne çift dokununca adet penceresi açılır (en fazla 4 hane) ve ürün sepete atılır.
    Aynı ürün aynı markayla ikinci kez atılamaz.
  - **Sepet:** ürün adı (KARIŞIK dışında bir marka seçiliyken atıldıysa `Ürün - Marka`); ilk sekme dışındaki ürünlerde
    alt satırda sekme başlığı; adet `5 adet` şeklinde. Adede çift dokununca adet değiştirilir,
    son kolondaki sil simgesi yalnızca aktif satırda görünür ve onay alarak siler.

Açık siparişler cihazda saklanır; uygulama kapanıp açılınca kaldığı yerden devam eder.

## Veriler nereden gelir?

**Web sürümü**, aynı adreste (deenizacar.github.io) çalışan diğer programların verilerini doğrudan okur:

| Program | Kayıt anahtarı |
|---|---|
| [Markalar](https://deenizacar.github.io/Markalar/) | `mk_marka` |
| [Ürünler](https://deenizacar.github.io/Urunler/) | `urunler:katalog` |

Diğer programlarda yapılan değişiklikler sayfaya dönülünce kendiliğinden görünür (aynı tarayıcıda kullanılmalıdır).

Cari seçimi için Cari Arama sayfası (`/cariarama/`) tam ekran bir pencerede açılır.

**Android uygulaması** veriyi aynı telefondaki Markalar ve Ürünler uygulamalarından canlı okur.
Cari seçimi için telefondaki Cari Arama uygulaması (1.0.18+) açılır.
Her birinde `VeriPaylasim` adlı bir paylaşım noktası vardır. Bu nokta yalnızca Sipariş Hazırlama'ya cevap verir:
çağıranın paket adı ve imza parmak izi kontrol edilir. Okuma, `android/.../KaynakPlugin.java` ile yapılır ve
uygulamaya her dönüldüğünde tekrarlanır.

| Uygulama | Paylaşım adresi | Gereken sürüm |
|---|---|---|
| Markalar | `com.deenizacar.markalar.paylasim` | paylaşımlı ilk CI sürümü (bir kez açılmalı) |
| Ürünler | `com.babamaku.urunler.paylasim` | 1.2.4+ |

Bir uygulama kurulu değilse ya da eski sürümse, o listenin yerinde kısa bir açıklama gösterilir.

## Geliştirme

```bash
npm install
npm run web        # http://localhost:5190 adresinde web sürümünü açar
npm run apk        # Android APK'yı derler ve site/apk/siparis-hazirlama.apk olarak kaydeder
```

`main` dalına gönderilen her değişiklik GitHub Actions ile otomatik olarak GitHub Pages'te yayınlanır.
APK'yı güncellemek için önce `npm run apk` çalıştırıp çıkan dosyayı da commit edin.

> **Önemli:** `keystore/` klasöründeki imza anahtarı GitHub'a gönderilmez. Bu klasörü güvenli bir
> yere yedekleyin. Anahtar kaybolursa yeni sürümler telefondaki eski sürümün üzerine kurulamaz.
