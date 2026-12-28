//! Uygulamanın diskteki yeri: kayitlar/ (ilerleme, görüşler, istekler) ve dersler/ (sonradan eklenen ve bu Mac'te hazırlanan dersler, imzalı hâlleriyle).
//! Ekrandan gelen ad dosya yoluna dönüştüğü için sıkı denetlenir; yarım kalan yazma eskisini bozmaz.
use crate::imza::{ac, bir_macin, red, Acik, Anahtarlik, Red, BAS, DOSYA_EN_COK};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashMap},
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::SystemTime,
};

pub type Sonuc<T> = Result<T, String>;

const KAYIT_EN_COK: usize = 4 << 20;
const SURUM: &str = env!("CARGO_PKG_VERSION");

/// Eklenen dersin klasöründe: imzalı dosyanın kendisi ve adı.
const DERS: &str = "ders.ders";
const AD: &str = "ad.txt";

pub struct Depo {
    kok: PathBuf,
    /// Yazma işleri sırayla yürür: aynı dosyaya iki yazma birbirine karışmasın.
    kilit: Mutex<()>,
    anahtarlik: Anahtarlik,
    /// Raf her açılışta her dersin imzasına bakar; dosyası değişmeyene (zamanı ve boyu aynıysa) yeniden bakılmaz. Ders açılırken hep yeniden bakılır.
    bakilan: Mutex<HashMap<String, Bakis>>,
}

type Bakis = (SystemTime, u64, Result<Value, &'static str>);

/// Eklenmeden önce gösterilen ders: künyesi ve içi. İkisi de imzanın altındadır.
#[derive(Serialize)]
pub struct Bakilan {
    pub kunye: Value,
    pub ders: String,
}

/// Yalnız küçük harf, rakam ve tire; tireyle başlamaz. Nokta ve bölü olmadığı için klasörden çıkamaz.
pub fn ad_gecerli(ad: &str) -> bool {
    (1..=100).contains(&ad.len())
        && !ad.starts_with('-')
        && ad.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Önce yanına yazar, sonra yerine geçirir: elektrik kesilse de ya eskisi ya yenisi durur, yarısı değil.
pub fn guvenli_yaz(yol: &Path, veri: &[u8]) -> std::io::Result<()> {
    let gecici = yol.with_extension("yeni");
    let mut f = fs::File::create(&gecici)?;
    f.write_all(veri)?;
    f.sync_all()?;
    drop(f);
    fs::rename(&gecici, yol)
}

fn json_mu(metin: &str) -> bool {
    serde_json::from_str::<serde::de::IgnoredAny>(metin).is_ok()
}

impl Depo {
    /// Sınama derlemelerinde bu Mac'in imza anahtarı da kayıtların yanında bir dosyadadır: kullanıcının Anahtar Zinciri'ne hiç gidilmez.
    pub fn new(kok: PathBuf, anahtarlik: Anahtarlik) -> Self {
        let anahtarlik = if cfg!(any(test, feature = "sina")) { anahtarlik.dosyada(kok.join("sina-anahtar-bu-mac")) } else { anahtarlik };
        Depo { kok, kilit: Mutex::new(()), anahtarlik, bakilan: Mutex::default() }
    }

    fn klasor(&self, ad: &str) -> PathBuf {
        self.kok.join(ad)
    }

    fn kilitle(&self) -> std::sync::MutexGuard<'_, ()> {
        self.kilit.lock().unwrap_or_else(|z| z.into_inner())
    }

    /// Bütün kayıtlar: ad → JSON metni. Okunamayan dosya atlanır ve yanına ".bozuk" diye konur, silinmez.
    pub fn kayitlar(&self) -> BTreeMap<String, String> {
        let _k = self.kilitle();
        let mut hepsi = BTreeMap::new();
        for g in fs::read_dir(self.klasor("kayitlar")).into_iter().flatten().flatten() {
            let yol = g.path();
            let ad = yol.file_stem().and_then(|s| s.to_str()).unwrap_or("").to_string();
            if yol.extension().is_none_or(|u| u != "json") || !ad_gecerli(&ad) {
                continue;
            }
            match fs::read_to_string(&yol) {
                Ok(m) if json_mu(&m) => {
                    hepsi.insert(ad, m);
                }
                _ => {
                    let _ = fs::rename(&yol, yol.with_extension("bozuk"));
                }
            }
        }
        hepsi
    }

    /// veri yoksa kayıt silinir (öğrenen ilerlemesini kendisi sıfırladıysa).
    pub fn kayit_yaz(&self, ad: &str, veri: Option<&str>) -> Sonuc<()> {
        if !ad_gecerli(ad) {
            return Err("kayıt adı geçersiz".into());
        }
        let _k = self.kilitle();
        let yol = self.klasor("kayitlar").join(format!("{ad}.json"));
        let Some(veri) = veri else {
            return match fs::remove_file(&yol) {
                Err(h) if h.kind() != std::io::ErrorKind::NotFound => Err(h.to_string()),
                _ => Ok(()),
            };
        };
        if veri.len() > KAYIT_EN_COK || !json_mu(veri) {
            return Err("kayıt okunamıyor ya da çok büyük".into());
        }
        fs::create_dir_all(self.klasor("kayitlar"))
            .and_then(|_| guvenli_yaz(&yol, veri.as_bytes()))
            .map_err(|h| h.to_string())
    }

    fn ders_yeri(&self, id: &str) -> Result<PathBuf, Red> {
        if ad_gecerli(id) { Ok(self.klasor("dersler").join(id)) } else { red("yok", "ders kimliği geçersiz") }
    }

    /// Dosyayı bir Mac'in kendi anahtarı imzaladıysa bu Mac'in anahtarı belleğe alınır.
    /// Zincir kapalıysa sistem parola sorar: `kilit` alınmadan çağrılır ki o sürede öğrenenin ilerlemesi yazılabilsin.
    fn tani(&self, bir_macin: bool) {
        if bir_macin {
            self.anahtarlik.bu_mac_tani();
        }
    }

    /// Ekrana giden ders nesnesi: bu Mac'te imzalandıysa `kendi` taşır.
    fn oge(&self, mut o: Value, bas: &[u8]) -> Value {
        if let Some(o) = o.as_object_mut().filter(|_| self.anahtarlik.kendi_mi(bas)) {
            o.insert("kendi".into(), true.into());
        }
        o
    }

    /// Diskteki dosyayı baştan doğrular; klasörün adı dersin imzalı kimliğiyle aynı olmalıdır.
    fn ders_ac(&self, id: &str) -> Result<Acik, Red> {
        let yol = self.ders_yeri(id)?.join(DERS);
        match fs::metadata(&yol) {
            Ok(m) if m.len() > DOSYA_EN_COK as u64 => return red("degismis", "dosya büyümüş"),
            Ok(_) => {}
            Err(h) if h.kind() == std::io::ErrorKind::NotFound => return red("yok", h),
            Err(h) => return red("okunamadi", h),
        }
        let dosya = fs::read(&yol).or_else(|h| red("okunamadi", h))?;
        match ac(&dosya, &self.anahtarlik, SURUM) {
            Ok(a) if a.id == id => Ok(a),
            Ok(a) => red("degismis", format!("başka dersin dosyası: {}", a.id)),
            // diske girerken sağlamdı: yarım, tanınmayan ya da imzasız hâli sonradan olmuştur
            Err(h) if matches!(h.tur, "yarim" | "degil" | "imzasiz" | "buyuk") => red("degismis", h.soz),
            Err(h) => Err(h),
        }
    }

    /// Sonradan eklenen dersler: { id, kunye } ya da dosyası açılmıyorsa { id, kusur, ad }; bu Mac'in dersinde `kendi: true` da vardır. Açılmayan ders sessizce kaybolmaz.
    pub fn dersler(&self) -> Vec<Value> {
        self.tani(fs::read_dir(self.klasor("dersler")).into_iter().flatten().flatten().any(|g| bir_macin(&bas_oku(&g.path().join(DERS)))));
        let _k = self.kilitle();
        let mut bakilan = self.bakilan.lock().unwrap_or_else(|z| z.into_inner());
        let mut hepsi: Vec<Value> = fs::read_dir(self.klasor("dersler"))
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|g| {
                let id = g.file_name().to_str().filter(|a| ad_gecerli(a))?.to_string();
                let m = fs::metadata(g.path().join(DERS)).ok()?;
                let (an, boy) = (m.modified().unwrap_or(SystemTime::UNIX_EPOCH), m.len());
                let eski = bakilan.get(&id).filter(|b| b.0 == an && b.1 == boy).map(|b| b.2.clone());
                let sonuc = eski.unwrap_or_else(|| {
                    let s = self.ders_ac(&id).map(|a| a.kunye).map_err(|h| h.tur);
                    // bunlar dosyanın kusuru değildir, dosya değişmeden de geçer: her seferinde yeniden bakılır
                    if !matches!(s, Err("zincir" | "baska_mac" | "okunamadi")) {
                        bakilan.insert(id.clone(), (an, boy, s.clone()));
                    }
                    s
                });
                let o = match sonuc {
                    Ok(kunye) => json!({ "id": id, "kunye": kunye }),
                    Err(kusur) => json!({ "ad": ad_oku(&g.path()).unwrap_or_else(|| id.clone()), "id": id, "kusur": kusur }),
                };
                Some(self.oge(o, &bas_oku(&g.path().join(DERS))))
            })
            .collect();
        hepsi.sort_by(|a, b| a["id"].as_str().cmp(&b["id"].as_str()));
        hepsi
    }

    pub fn ders_oku(&self, id: &str) -> Result<String, Red> {
        self.tani(self.ders_yeri(id).is_ok_and(|d| bir_macin(&bas_oku(&d.join(DERS)))));
        let _k = self.kilitle();
        self.ders_ac(id).map(|a| a.ders)
    }

    pub fn ders_bak(&self, dosya: &[u8]) -> Result<Bakilan, Red> {
        self.tani(bir_macin(dosya));
        ac(dosya, &self.anahtarlik, SURUM).map(|a| Bakilan { kunye: a.kunye, ders: a.ders })
    }

    /// Dosyayı doğrular ve olduğu gibi, imzasıyla saklar. Ders diskteyken de değiştirilemesin diye içi ayrıca yazılmaz.
    pub fn ders_ekle(&self, dosya: &[u8]) -> Result<Value, Red> {
        self.tani(bir_macin(dosya));
        let a = ac(dosya, &self.anahtarlik, SURUM)?;
        let _k = self.kilitle();
        let d = self.ders_yeri(&a.id)?;
        // adı, dosyası bir gün bozulursa hangi ders olduğu söylenebilsin diye yanında durur; başka işe yaramaz
        let ad = a.kunye["raf"]["baslik"].as_str().unwrap_or(&a.id);
        fs::create_dir_all(&d).and_then(|_| guvenli_yaz(&d.join(AD), ad.as_bytes())).and_then(|_| guvenli_yaz(&d.join(DERS), dosya)).or_else(|h| red("saklama", h))?;
        self.unut(&a.id);
        Ok(self.oge(json!({ "id": a.id, "kunye": a.kunye }), dosya))
    }

    /// Bu Mac'te hazırlanan ders: imzalar, geri açıp karşılaştırır, rafa koyar. Döndürdüğü: imzalı dosya ile raftaki ders nesnesi ({ id, kunye, kendi }).
    /// Raftan kaldırılınca aynı baytlar `ders_ekle` ile geri konur.
    pub fn kendi_dersi(&self, kunye: Value, ders: &str) -> Result<(Vec<u8>, Value), Red> {
        let metin = kunye.to_string();
        let dosya = self.anahtarlik.imzala(metin.as_bytes(), ders)?;
        let a = ac(&dosya, &self.anahtarlik, SURUM)?;
        // künye metninden karşılaştırılır: kesirli sayı okunup yazılırken son hanesi değişebilir
        if a.ders != ders || serde_json::from_str::<Value>(&metin).ok() != Some(a.kunye) {
            return red("icerik", "imzalanan ders geri açılınca aynı çıkmadı");
        }
        let oge = self.ders_ekle(&dosya)?;
        Ok((dosya, oge))
    }

    /// Ders hazırlamaya para harcanmadan önce: bu Mac dersi imzalayabiliyor mu? İlk seferinde anahtarı üretir.
    pub fn hazir_et(&self) -> Result<(), Red> {
        self.anahtarlik.hazir_et()
    }

    /// Dosyası raftaki yerinde mi? Açılıp açılmadığına bakmaz.
    pub fn rafta_mi(&self, id: &str) -> bool {
        self.ders_yeri(id).is_ok_and(|d| d.join(DERS).is_file())
    }

    fn unut(&self, id: &str) {
        self.bakilan.lock().unwrap_or_else(|z| z.into_inner()).remove(id);
    }

    /// Yalnız sonradan eklenen ders kaldırılır; öğrenenin ilerlemesi durur, ders yeniden eklenirse sürer.
    pub fn ders_kaldir(&self, id: &str) -> Sonuc<()> {
        if !ad_gecerli(id) {
            return Err("ders kimliği geçersiz".into());
        }
        let _k = self.kilitle();
        self.unut(id);
        fs::remove_dir_all(self.klasor("dersler").join(id)).map_err(|h| h.to_string())
    }
}

/// Dosyanın başlığı okunacak kadarı; okunamıyorsa boş.
fn bas_oku(yol: &Path) -> Vec<u8> {
    let mut v = Vec::new();
    if let Ok(f) = fs::File::open(yol) {
        let _ = f.take(BAS as u64).read_to_end(&mut v);
    }
    v
}

/// Tek satır, en çok 200 harf: dosyayı kim değiştirmiş olursa olsun ekrana yalnız kısa bir söz çıkar.
fn ad_oku(klasor: &Path) -> Option<String> {
    let t = fs::read_to_string(klasor.join(AD)).ok()?;
    let ad: String = t.chars().map(|c| if c.is_control() { ' ' } else { c }).take(200).collect();
    Some(ad.trim().to_string()).filter(|a| !a.is_empty())
}

#[cfg(test)]
mod sinama {
    use super::*;
    use crate::imza::sinama::{anahtarlik, ORNEK};

    fn gecici(ad: &str) -> Depo {
        let k = std::env::temp_dir().join(format!("tmh-depo-{ad}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&k);
        Depo::new(k, anahtarlik())
    }

    #[test]
    fn klasorden_cikan_ad_gecmez() {
        for ad in ["", "../x", "a/b", "a.b", "-a", "A", "ş", "a b", "a\0", &"a".repeat(101)] {
            assert!(!ad_gecerli(ad), "{ad:?}");
        }
        for ad in ["tmh-panel", "tmh-r118-yetiskin", "a", &"a".repeat(100)] {
            assert!(ad_gecerli(ad), "{ad:?}");
        }
    }

    #[test]
    fn kayit_yazilir_okunur_silinir() {
        let d = gecici("kayit");
        assert!(d.kayitlar().is_empty());
        d.kayit_yaz("tmh-a", Some(r#"{"i":1,"söz":"çğış"}"#)).unwrap();
        d.kayit_yaz("tmh-a", Some(r#"{"i":2}"#)).unwrap();
        d.kayit_yaz("tmh-b", Some("[]")).unwrap();
        assert_eq!(d.kayitlar().get("tmh-a").unwrap(), r#"{"i":2}"#);
        assert_eq!(d.kayitlar().len(), 2);
        d.kayit_yaz("tmh-a", None).unwrap();
        d.kayit_yaz("tmh-a", None).unwrap();
        assert_eq!(d.kayitlar().keys().collect::<Vec<_>>(), ["tmh-b"]);
        assert!(d.kayit_yaz("tmh-c", Some("{bozuk")).is_err());
        assert!(d.kayit_yaz("../c", Some("{}")).is_err());
        fs::remove_dir_all(&d.kok).unwrap();
    }

    #[test]
    fn bozuk_kayit_otekileri_engellemez_ve_silinmez() {
        let d = gecici("bozuk");
        d.kayit_yaz("tmh-saglam", Some("{}")).unwrap();
        fs::write(d.kok.join("kayitlar/tmh-bozuk.json"), "{yarim").unwrap();
        fs::write(d.kok.join("kayitlar/tmh-saglam.yeni"), "{yarim").unwrap();
        assert_eq!(d.kayitlar().keys().collect::<Vec<_>>(), ["tmh-saglam"]);
        assert!(d.kok.join("kayitlar/tmh-bozuk.bozuk").is_file());
        fs::remove_dir_all(&d.kok).unwrap();
    }

    #[test]
    fn ders_imzali_dosyasiyla_durur() {
        let d = gecici("ders");
        assert_eq!(d.ders_bak(ORNEK).unwrap().kunye["raf"]["id"], "ornek-ders");
        assert!(d.dersler().is_empty(), "bakmak diske yazmaz");
        assert_eq!(d.ders_ekle(ORNEK).unwrap()["kunye"]["raf"]["kitle"], "yetiskin");
        d.ders_ekle(ORNEK).unwrap();
        assert_eq!(d.dersler().len(), 1);
        assert_eq!(d.dersler()[0]["kunye"]["raf"]["baslik"], "Örnek ders: çığ, şöyle böyle");
        assert!(d.ders_oku("ornek-ders").unwrap().contains("\"id\":\"ornek-ders\""));
        assert_eq!(fs::read(d.kok.join("dersler/ornek-ders/ders.ders")).unwrap(), ORNEK);
        for kotu in ["../kayitlar", "", "yok-boyle", "ORNEK"] {
            assert_eq!(d.ders_oku(kotu).unwrap_err().tur, "yok", "{kotu:?}");
        }
        assert!(d.ders_kaldir("..").is_err());
        d.ders_kaldir("ornek-ders").unwrap();
        assert!(d.dersler().is_empty());
        assert_eq!(d.ders_oku("ornek-ders").unwrap_err().tur, "yok");
        fs::remove_dir_all(&d.kok).unwrap();
    }

    #[test]
    fn diskte_degistirilen_ders_gorunur_ama_acilmaz() {
        let d = gecici("bozulan");
        d.ders_ekle(ORNEK).unwrap();
        let yol = d.kok.join("dersler/ornek-ders/ders.ders");
        let zaman = fs::metadata(&yol).unwrap().modified().unwrap();
        assert!(d.dersler()[0].get("kunye").is_some());
        let mut b = ORNEK.to_vec();
        b[ORNEK.len() / 2] ^= 4;
        fs::write(&yol, &b).unwrap();
        // saati de geri alsa ders yine açılmaz: açarken her seferinde imzaya bakılır
        fs::File::options().write(true).open(&yol).unwrap().set_modified(zaman).unwrap();
        assert_eq!(d.ders_oku("ornek-ders").unwrap_err().tur, "degismis");
        fs::File::options().write(true).open(&yol).unwrap().set_modified(zaman + std::time::Duration::from_secs(5)).unwrap();
        let l = d.dersler();
        assert_eq!((l[0]["kusur"].as_str(), l[0]["ad"].as_str(), l[0].get("kunye")), (Some("degismis"), Some("Örnek ders: çığ, şöyle böyle"), None));
        // yeniden açılan uygulama da aynısını söyler
        assert_eq!(Depo::new(d.kok.clone(), anahtarlik()).dersler()[0]["kusur"], "degismis");
        for bozuk in [&b""[..], b"{\"tmh\":1}", &ORNEK[..ORNEK.len() - 1], b"baska bir sey"] {
            fs::write(&yol, bozuk).unwrap();
            assert_eq!(d.ders_oku("ornek-ders").unwrap_err().tur, "degismis");
        }
        // sağlam dosya yeniden eklenince ders geri gelir
        d.ders_ekle(ORNEK).unwrap();
        assert!(d.dersler()[0].get("kunye").is_some() && d.ders_oku("ornek-ders").is_ok());
        d.ders_kaldir("ornek-ders").unwrap();
        fs::remove_dir_all(&d.kok).unwrap();
    }

    #[test]
    fn baska_adla_konan_ve_eski_bicimli_klasor() {
        let d = gecici("baska");
        for (k, dosya, veri) in [("baska-ders", "ders.ders", ORNEK), ("eski-ders", "ders.json", &b"{}"[..]), ("BUYUK", "ders.ders", ORNEK)] {
            fs::create_dir_all(d.kok.join("dersler").join(k)).unwrap();
            fs::write(d.kok.join("dersler").join(k).join(dosya), veri).unwrap();
        }
        let l = d.dersler();
        assert_eq!(l.len(), 1, "eski düz biçim ve geçersiz ad okunmaz");
        // adı yazılı değilse kimliği söylenir
        assert_eq!((l[0]["kusur"].as_str(), l[0]["ad"].as_str()), (Some("degismis"), Some("baska-ders")));
        assert_eq!(d.ders_oku("baska-ders").unwrap_err().tur, "degismis");
        fs::remove_dir_all(&d.kok).unwrap();
    }

    // ---- bu Mac'te hazırlanan ders

    const ANAHTAR: &str = "sina-anahtar-bu-mac";

    fn dersim(id: &str) -> (Value, String) {
        let kunye = json!({ "b": 2, "uygulama": "0.3.0", "raf": { "id": id, "baslik": "Bölme: çığ gibi", "oran": 0.1 }, "hazirlik": { "yol": "api" } });
        (kunye, json!({ "id": id, "plan": { "baslik": "Bölme: çığ gibi" } }).to_string())
    }
    fn yolu(d: &Depo, id: &str) -> PathBuf {
        d.kok.join("dersler").join(id).join(DERS)
    }
    /// uygulama yeniden açılmış gibi: bellek boş
    fn yeniden(d: &Depo) -> Depo {
        Depo::new(d.kok.clone(), anahtarlik())
    }

    #[test]
    fn kendi_dersi_rafa_girer_kaldirilir_geri_konur() {
        let d = gecici("kendi");
        let (kunye, ders) = dersim("bolme-7-9-2612281015");
        assert!(!d.rafta_mi("bolme-7-9-2612281015") && !d.rafta_mi("../kayitlar"));
        let (dosya, oge) = d.kendi_dersi(kunye.clone(), &ders).unwrap();
        assert_eq!(oge, json!({ "id": "bolme-7-9-2612281015", "kunye": kunye, "kendi": true }));
        assert_eq!(fs::read(yolu(&d, "bolme-7-9-2612281015")).unwrap(), dosya);
        d.ders_ekle(ORNEK).unwrap();
        for d in [&d, &yeniden(&d)] {
            assert_eq!(d.dersler()[0], oge);
            assert!(d.dersler()[1].get("kendi").is_none(), "dışarıdan gelen ders bu Mac'in değildir");
            assert_eq!(d.ders_oku("bolme-7-9-2612281015").unwrap(), ders);
            assert!(d.rafta_mi("bolme-7-9-2612281015"));
        }
        d.ders_kaldir("bolme-7-9-2612281015").unwrap();
        assert!(!d.rafta_mi("bolme-7-9-2612281015") && d.dersler().len() == 1);
        // geri koymak yeniden imzalamak değildir: aynı baytlar, uygulama kapanıp açılmış olsa da
        assert_eq!(yeniden(&d).ders_ekle(&dosya).unwrap(), oge);
        assert_eq!(d.ders_oku("bolme-7-9-2612281015").unwrap(), ders);
        fs::remove_dir_all(&d.kok).unwrap();
    }

    #[test]
    fn iceri_tutmayan_ders_rafa_girmez() {
        let d = gecici("tutmaz");
        let (kunye, ders) = dersim("bir-ders");
        assert_eq!(d.kendi_dersi(kunye.clone(), &dersim("iki-ders").1).unwrap_err().tur, "icerik");
        assert_eq!(d.kendi_dersi(json!({ "b": 2 }), &ders).unwrap_err().tur, "icerik");
        let mut ileri = kunye;
        ileri["uygulama"] = "99.0".into();
        assert_eq!(d.kendi_dersi(ileri, &ders).unwrap_err().tur, "yeni");
        assert!(d.dersler().is_empty() && !d.rafta_mi("bir-ders"));
        fs::remove_dir_all(&d.kok).unwrap();
    }

    /// Kapalı zincirin yerini, var olan ama okunamayan bir anahtar dosyası tutar: çekirdeğin gördüğü hâl ikisinde de `Acilamadi`dır.
    #[test]
    fn zincir_kapaliyken_oteki_dersler_gorunur_acilinca_duzelir() {
        use std::os::unix::fs::PermissionsExt;
        let d = gecici("kapali");
        let (kunye, ders) = dersim("kendi-dersim");
        d.kendi_dersi(kunye, &ders).unwrap();
        d.ders_ekle(ORNEK).unwrap();
        let (a, izin) = (d.kok.join(ANAHTAR), |k| fs::Permissions::from_mode(k));
        let eski = fs::read(&a).unwrap();
        fs::set_permissions(&a, izin(0)).unwrap();
        let d = yeniden(&d);
        for _ in 0..2 {
            let l = d.dersler();
            assert_eq!(l[0], json!({ "id": "kendi-dersim", "ad": "Bölme: çığ gibi", "kusur": "zincir", "kendi": true }));
            assert!(l[1].get("kunye").is_some());
        }
        assert_eq!(d.ders_oku("kendi-dersim").unwrap_err().tur, "zincir");
        assert!(d.ders_oku("ornek-ders").is_ok());
        assert_eq!(d.hazir_et().unwrap_err().tur, "zincir");
        assert_eq!(d.kendi_dersi(dersim("yeni-ders").0, &dersim("yeni-ders").1).unwrap_err().tur, "zincir");
        fs::set_permissions(&a, izin(0o600)).unwrap();
        assert_eq!(fs::read(&a).unwrap(), eski, "kapalıyken üretilmez");
        assert!(d.dersler()[0].get("kunye").is_some(), "uygulama kapanmadan düzelir");
        assert_eq!(d.ders_oku("kendi-dersim").unwrap(), ders);
        fs::remove_dir_all(&d.kok).unwrap();
    }

    /// Sistem parola sorarken: anahtarın yerinde, biri yazana kadar okuyanı bekleten bir boru durur.
    #[test]
    fn zincir_cevap_beklerken_kayit_yazilir_oteki_ders_acilir() {
        let d = gecici("bekleyen");
        d.kendi_dersi(dersim("kendi-dersim").0, &dersim("kendi-dersim").1).unwrap();
        d.ders_ekle(ORNEK).unwrap();
        let a = d.kok.join(ANAHTAR);
        let anahtar = fs::read(&a).unwrap();
        fs::remove_file(&a).unwrap();
        assert!(std::process::Command::new("/usr/bin/mkfifo").arg(&a).status().unwrap().success());
        let d = yeniden(&d);
        std::thread::scope(|s| {
            let raf = s.spawn(|| d.dersler());
            let (ver, al) = std::sync::mpsc::channel();
            let d = &d;
            s.spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(100));
                d.kayit_yaz("tmh-a", Some("{}")).unwrap();
                ver.send(d.kayitlar().len() == 1 && d.ders_oku("ornek-ders").is_ok()).unwrap();
            });
            let oldu = al.recv_timeout(std::time::Duration::from_secs(5));
            let bekliyordu = !raf.is_finished();
            fs::write(&a, &anahtar).unwrap();
            assert_eq!((oldu, bekliyordu), (Ok(true), true));
            assert!(raf.join().unwrap().iter().all(|o| o.get("kunye").is_some()));
        });
        fs::remove_dir_all(&d.kok).unwrap();
    }

    #[test]
    fn baska_macin_dersi_anahtar_urettirmez() {
        let (d, baska) = (gecici("burasi"), gecici("orasi"));
        let (dosya, _) = baska.kendi_dersi(dersim("onun-dersi").0, &dersim("onun-dersi").1).unwrap();
        assert_eq!(d.ders_bak(&dosya).err().unwrap().tur, "baska_mac");
        assert_eq!(d.ders_ekle(&dosya).unwrap_err().tur, "baska_mac");
        // kayıt klasörü başka Mac'e taşınmış gibi
        fs::create_dir_all(d.kok.join("dersler/onun-dersi")).unwrap();
        fs::write(yolu(&d, "onun-dersi"), &dosya).unwrap();
        assert_eq!(d.dersler(), [json!({ "id": "onun-dersi", "ad": "onun-dersi", "kusur": "baska_mac" })]);
        assert_eq!(d.ders_oku("onun-dersi").unwrap_err().tur, "baska_mac");
        assert!(!d.kok.join(ANAHTAR).exists(), "bakmak anahtar üretmez");
        d.hazir_et().unwrap();
        assert_eq!(d.dersler()[0]["kusur"], "baska_mac");
        // anahtar da taşınınca ders açılır
        fs::copy(baska.kok.join(ANAHTAR), d.kok.join(ANAHTAR)).unwrap();
        assert_eq!(yeniden(&d).dersler()[0]["kendi"], true);
        fs::remove_dir_all(&d.kok).unwrap();
        fs::remove_dir_all(&baska.kok).unwrap();
    }

    #[test]
    fn degistirilen_kendi_dersi_bizim_diye_taninir_ama_acilmaz() {
        let d = gecici("kendi-bozuk");
        let (dosya, _) = d.kendi_dersi(dersim("kendi-dersim").0, &dersim("kendi-dersim").1).unwrap();
        let mut b = dosya.clone();
        *b.last_mut().unwrap() ^= 1;
        fs::write(yolu(&d, "kendi-dersim"), &b).unwrap();
        let d = yeniden(&d);
        assert_eq!(d.dersler(), [json!({ "id": "kendi-dersim", "ad": "Bölme: çığ gibi", "kusur": "degismis", "kendi": true })]);
        assert_eq!(d.ders_oku("kendi-dersim").unwrap_err().tur, "degismis");
        d.ders_ekle(&dosya).unwrap();
        assert!(d.ders_oku("kendi-dersim").is_ok());
        fs::remove_dir_all(&d.kok).unwrap();
    }
}
