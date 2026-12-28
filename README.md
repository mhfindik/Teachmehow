# Teachmehow

Mac için ders uygulaması. Ders yalnız okunmaz: öğrenen adımların çoğunda bir iş yapar (paylaştırır, yerleştirir, hesaplar, karar verir) ve her soruda beklenir. Çocuk için ayrı, genç ve yetişkin için ayrı oynatıcı vardır; dil yaşa göre değişir.

Deneme sürümüdür, geliştirme sürüyor.

## İndir

**[Teachmehow 0.4.0, Mac](https://github.com/mhfindik/Teachmehow/releases/download/v0.4.0/Teachmehow-0.4.0-mac-arm64.zip)** (4 MB). Apple işlemcili Mac (M1 ve sonrası) ve macOS 14.5 ya da üstü gerekir; Intel'de açılmaz. Şimdiye kadar yalnız macOS 26'da denendi.

Uygulama Apple'a onaylatılmadığı için ilk açılışta macOS onu durdurur. Açmak için bir kez açmayı deneyin, sonra **Sistem Ayarları → Gizlilik ve Güvenlik** sayfasının altında **Yine de Aç**'a basın.

İçinde bir ders gelir: UN R118, otobüs iç malzemelerinin yanması (yetişkin, yaklaşık iki saat). Konuyu bilen bir uzman bu dersi onaylamadı; işte kullanılacaksa önce uzmanına okutun.

**Ders hazırlatmak** şimdilik yalnız R118 konusunda çalışır ve kendi Claude API anahtarınızı ister. Uzun bir ders yaklaşık 52 dolar tutar; uygulama tutarı gösterir, sınırı siz yazarsınız. Bu bölüm gerçek bir hesapla daha denenmedi.

## Nasıl davranır

- İnternetsiz açılır, dersler oynanır; ilerleme bu Mac'te durur.
- Dersleri Mac'in kendi sesi ücretsiz okur. ElevenLabs sesi ve derste soru sorma isteğe bağlıdır, kendi anahtarınızla çalışır; ikisi de gerçek hesapla daha denenmedi.
- Anahtar bir kez girilir, Mac'in Anahtar Zinciri'nde durur, ekrana geri dönmez.
- Para harcatan hiçbir iş siz istemeden başlamaz.

## Bu depodaki kod

- `uygulama/cekirdek/`: uygulamanın çekirdeği (Rust, Tauri): kayıtlar, ders rafı, seslendirme, derste soru sorma, Anahtar Zinciri.
- `uygulama/ekran/`: ana ekran, ders künyesi, ayarlar (düz HTML, CSS, JavaScript).
- `oynatici-genel/`: iki ders oynatıcısı ve elle yapılan etkinlikler.
- `panel/`: ders isteme ekranı.

Dersi hazırlayan bölümün kodu, ders dosyasının imzası ve şifresi, yapım ve sınama betikleri burada değildir. Kod incelemek içindir, olduğu gibi derlenmez.

## Kaynak ve lisans

R118 metni Avrupa Birliği Resmî Gazetesi'ndendir: © Avrupa Birliği, https://eur-lex.europa.eu. Bağlayıcı olan yalnız orada yayımlanan metindir.

Bu kod için bir lisans verilmedi, bütün hakları saklıdır. Yazı tipleri (Barlow, Barlow Condensed, Grandstander, Lexend) SIL Open Font License 1.1 ile gelir: `uygulama/ekran/yazi/lisans.txt`. Uygulamada kullanılan açık kaynak paketlerin lisansları uygulamanın içindedir: `Teachmehow.app/Contents/Resources/acik-kaynak.txt`.
