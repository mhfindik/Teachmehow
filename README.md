# Teachmehow

Mac için ders uygulaması. Ders yalnız okunmaz: öğrenen adımların çoğunda bir iş yapar (paylaştırır, yerleştirir, hesaplar, karar verir) ve her soruda beklenir. Çocuk için ayrı, genç ve yetişkin için ayrı oynatıcı vardır; dil yaşa göre değişir.

Geliştirme sürüyor. Yalnız macOS'ta denendi. Seslendirme hizmeti ile soru sorma henüz gerçek hesapla denenmedi.

## Bu depoda ne var

- `uygulama/cekirdek/`: uygulamanın çekirdeği (Rust, Tauri): kayıtlar, ders rafı, seslendirme, derste soru sorma, Anahtar Zinciri.
- `uygulama/ekran/`: ana ekran, ders künyesi, ayarlar (düz HTML, CSS, JavaScript).
- `oynatici-genel/`: iki ders oynatıcısı ve elle yapılan etkinlikler.
- `panel/`: ders isteme ekranı.

## Bu depoda ne yok

Dersi hazırlayan bölüm, dersler ve kaynakları, ders dosyasının imzası ve şifresi, yapım ve sınama betikleri burada değildir. Bu depo kodu göstermek içindir; olduğu gibi derlenip çalışmaz.

## Nasıl davranır

- İnternetsiz açılır, dersler oynanır; ilerleme bu Mac'te durur.
- Dersleri Mac'in kendi sesi ücretsiz okur. ElevenLabs sesi ve derste soru sorma isteğe bağlıdır, kişinin kendi anahtarıyla çalışır. Anahtar bir kez girilir, Mac'in Anahtar Zinciri'nde durur, ekrana geri dönmez.
- Para harcatan hiçbir iş kişi istemeden başlamaz.

## Lisans

Bu kod için bir lisans verilmedi, bütün hakları saklıdır. Yazı tipleri (Barlow, Barlow Condensed, Grandstander, Lexend) SIL Open Font License 1.1 ile gelir: `uygulama/ekran/yazi/lisans.txt`.
