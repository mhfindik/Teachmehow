//! Kullanıcının API anahtarları: ElevenLabs (seslendirme) ve Claude (derste soru sormak). Mac'in Anahtar Zinciri'nde ayrı ayrı durur; ekrana, kayda ve günlüğe hiç geçmez.
//! Sistemin kendi `security` aracı kullanılır: imzasız uygulama her güncellemede başka uygulama sayıldığı için
//! doğrudan yazılan anahtar her sürümde yeniden izin sorardı. Anahtar bu araca komut satırından değil girişinden verilir.
//! Bu Mac'in ders imzası da (imza.rs) burada durur. Onu kullanıcı girmez, uygulama üretir ve hiçbir zaman üstüne yazmaz: kaybolursa bu Mac'te hazırlanmış dersler açılmaz.
use std::{io::ErrorKind, path::PathBuf};

/// Anahtar Zinciri'ndeki kaydın yeri
pub struct Yer {
    hesap: &'static str,
    hizmet: &'static str,
    etiket: &'static str,
    cins: &'static str,
}
pub const ELEVENLABS: Yer = Yer { hesap: "elevenlabs", hizmet: "app.teachmehow.elevenlabs", etiket: "Teachmehow: ElevenLabs", cins: "API anahtarı" };
pub const CLAUDE: Yer = Yer { hesap: "claude", hizmet: "app.teachmehow.claude", etiket: "Teachmehow: Claude", cins: "API anahtarı" };
pub const BU_MAC: Yer = Yer { hesap: "bu-mac", hizmet: "app.teachmehow.bu-mac", etiket: "Teachmehow: bu Mac’in ders imzası", cins: "ders imzası" };

/// Saklanan yerin dört hâli. `Yok` ancak kayıt gerçekten yoksa söylenir: kapalı zincir ya da okunmayan değer "yok" sayılırsa üstüne yenisi yazılır.
#[derive(Debug, PartialEq)]
pub enum Kayit {
    Yok,
    Var(String),
    Bozuk,
    Acilamadi,
}

pub struct Kasa {
    pub yer: &'static Yer,
    /// yalnız sınamada: anahtarı Anahtar Zinciri yerine bu dosyada tutar
    pub dosya: Option<PathBuf>,
}

/// Harf, rakam, tire ve alt çizgi; komuta karışabilecek boşluk ya da tırnak taşıyan yazı anahtar sayılmaz.
pub fn gecerli(a: &str) -> bool {
    (20..=200).contains(&a.len()) && a.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

impl Kasa {
    pub fn bak(&self) -> Kayit {
        let k = match &self.dosya {
            Some(d) => match std::fs::read(d) {
                Ok(b) => String::from_utf8(b).map_or(Kayit::Bozuk, Kayit::Var),
                Err(h) if h.kind() == ErrorKind::NotFound => Kayit::Yok,
                Err(_) => Kayit::Acilamadi,
            },
            None => sistem::oku(self.yer, None),
        };
        match k {
            Kayit::Var(a) if gecerli(a.trim()) => Kayit::Var(a.trim().to_string()),
            Kayit::Var(_) => Kayit::Bozuk,
            k => k,
        }
    }

    /// Anahtar yoksa `None`. Okunamıyorsa hata: kilitli zincir "anahtar yok" sayılmaz.
    pub fn oku(&self) -> Result<Option<String>, String> {
        match self.bak() {
            Kayit::Var(a) => Ok(Some(a)),
            Kayit::Yok | Kayit::Bozuk => Ok(None),
            Kayit::Acilamadi => Err("Mac’in Anahtar Zinciri açılamadı.".into()),
        }
    }

    /// Kayıt yoksa yazar, varsa dokunmaz. Sonucunu söylemez: o arada başka biri de yazmış olabilir, hangisinin durduğuna `bak` ile bakılır.
    pub fn ekle(&self, a: &str) {
        if !gecerli(a) {
            return;
        }
        let Some(d) = &self.dosya else {
            let _ = sistem::yaz(self.yer, a, false, None);
            return;
        };
        let gecici = d.with_extension(format!("{}-{:?}", std::process::id(), std::thread::current().id()));
        let _ = d.parent().map_or(Ok(()), std::fs::create_dir_all).and_then(|_| std::fs::write(&gecici, a)).and_then(|_| std::fs::hard_link(&gecici, d));
        let _ = std::fs::remove_file(gecici);
    }

    pub fn yaz(&self, a: &str) -> Result<(), String> {
        if !gecerli(a) {
            return Err("Anahtar geçersiz.".into());
        }
        match &self.dosya {
            Some(d) => std::fs::write(d, a).map_err(|h| h.to_string())?,
            None => sistem::yaz(self.yer, a, true, None)?,
        }
        // araç hatayı her zaman söylemez; gerçekten yazıldığına bakılır
        (self.oku()?.as_deref() == Some(a)).then_some(()).ok_or("Anahtar bu Mac’te saklanamadı.".into())
    }

    pub fn sil(&self) -> Result<(), String> {
        match &self.dosya {
            Some(d) => drop(std::fs::remove_file(d)),
            None => sistem::sil(self.yer, None),
        }
        self.oku()?.is_none().then_some(()).ok_or("Anahtar bu Mac’ten silinemedi.".into())
    }
}

#[cfg(target_os = "macos")]
mod sistem {
    use std::{
        io::Write,
        process::{Command, Stdio},
    };
    const ARAC: &str = "/usr/bin/security";
    use super::{Kayit, Yer};
    fn yeri(y: &Yer) -> [&str; 4] {
        ["-a", y.hesap, "-s", y.hizmet]
    }

    /// 44: böyle bir kayıt yok. Gerisi (kapalı zincir, vazgeçilen parola, çalışmayan araç) "açılamadı"dır.
    fn anla(kod: Option<i32>, cikti: Vec<u8>) -> Kayit {
        match kod {
            Some(0) => String::from_utf8(cikti).map_or(Kayit::Bozuk, Kayit::Var),
            Some(44) => Kayit::Yok,
            _ => Kayit::Acilamadi,
        }
    }

    /// `zincir`: sınamada kullanılan ayrı bir anahtar zinciri dosyası; boşsa kullanıcınınki.
    /// Olmayan ya da bozuk dosya verilmez: araç bunu söylemez, okurken "yok" der, yazarken kullanıcının zincirine yazar (ölçüldü).
    pub fn oku(y: &Yer, zincir: Option<&str>) -> Kayit {
        match Command::new(ARAC).arg("find-generic-password").args(yeri(y)).arg("-w").args(zincir).stderr(Stdio::null()).output() {
            Ok(c) => anla(c.status.code(), c.stdout),
            Err(_) => Kayit::Acilamadi,
        }
    }

    /// `ustune`: kayıt varsa değiştirir. Yoksa araç var olana dokunmaz ve hata verir.
    pub fn yaz(y: &Yer, a: &str, ustune: bool, zincir: Option<&str>) -> Result<(), String> {
        let mut p = Command::new(ARAC).arg("-i").stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|h| h.to_string())?;
        let komut = format!(
            "add-generic-password {} {} -l \"{}\" -D \"{}\" -w {a} {}\n",
            if ustune { "-U" } else { "" },
            yeri(y).join(" "),
            y.etiket,
            y.cins,
            zincir.unwrap_or("")
        );
        p.stdin.take().ok_or("giriş açılamadı")?.write_all(komut.as_bytes()).map_err(|h| h.to_string())?;
        p.wait().map(drop).map_err(|h| h.to_string())
    }

    pub fn sil(y: &Yer, zincir: Option<&str>) {
        let _ = Command::new(ARAC).arg("delete-generic-password").args(yeri(y)).args(zincir).stdout(Stdio::null()).stderr(Stdio::null()).status();
    }

    #[cfg(test)]
    mod sinama {
        use super::*;

        /// Kullanıcının Anahtar Zinciri'ne dokunmaz: kendi geçici zincir dosyasını kurar ve kaldırır.
        fn gecici_zincirde(ad: &str, is: impl FnOnce(&str)) {
            let z = std::env::temp_dir().join(format!("tmh-sinama-{ad}-{}.keychain-db", std::process::id()));
            let z = z.to_str().unwrap();
            let arac = |a: &[&str]| Command::new(ARAC).args(a).stdout(Stdio::null()).stderr(Stdio::null()).status().unwrap().success();
            // kurulamadıysa durulur: olmayan dosyaya yazılan, kullanıcının zincirine düşer
            assert!(arac(&["create-keychain", "-p", "sinama", z]) && std::fs::read(z).unwrap().starts_with(b"kych"));
            is(z);
            assert!(arac(&["delete-keychain", z]));
        }
        fn var(k: Kayit) -> String {
            let Kayit::Var(a) = k else { panic!("{k:?}") };
            a.trim().to_string()
        }

        #[test]
        fn anahtar_zincirine_yazilir_okunur_silinir() {
            gecici_zincirde("yaz", |z| {
                let sahte = "sk_sinama_0123456789abcdef-A_B";
                let (e, c) = (&crate::anahtar::ELEVENLABS, &crate::anahtar::CLAUDE);
                assert_eq!(oku(e, Some(z)), Kayit::Yok);
                yaz(e, sahte, true, Some(z)).unwrap();
                assert_eq!(var(oku(e, Some(z))), sahte);
                // iki anahtar birbirini ezmez
                yaz(c, "sk-ant-sinama-0123456789", true, Some(z)).unwrap();
                yaz(e, "sk_ikinci_0123456789abcdef", true, Some(z)).unwrap();
                assert_eq!(var(oku(e, Some(z))), "sk_ikinci_0123456789abcdef");
                sil(e, Some(z));
                assert_eq!(oku(e, Some(z)), Kayit::Yok);
                assert_eq!(var(oku(c, Some(z))), "sk-ant-sinama-0123456789");
            });
        }

        /// Bu Mac'in imzası: var olan kayda, aynı anda yazmak isteyen kaç kişi olursa olsun, dokunulmaz.
        #[test]
        fn zincirdeki_imza_anahtarinin_ustune_yazilmaz() {
            gecici_zincirde("ekle", |z| {
                let (b, uzun) = (&crate::anahtar::BU_MAC, |n: usize| format!("B{n}{}", "x-_9".repeat(32)));
                std::thread::scope(|s| (0..4).for_each(|n| drop(s.spawn(move || yaz(b, &uzun(n), false, Some(z)).unwrap()))));
                let duran = var(oku(b, Some(z)));
                assert!((0..4).any(|n| uzun(n) == duran) && duran.len() == 130, "{duran}");
                yaz(b, &uzun(7), false, Some(z)).unwrap();
                assert_eq!(var(oku(b, Some(z))), duran);
            });
        }

        #[test]
        fn yalniz_44_yok_demektir() {
            assert_eq!(anla(Some(44), vec![]), Kayit::Yok);
            // 36: soru sorulamıyor, 51: parola yanlış, 128: vazgeçildi; kod yoksa araç öldürülmüştür
            for k in [Some(1), Some(36), Some(50), Some(51), Some(128), None] {
                assert_eq!(anla(k, b"x".to_vec()), Kayit::Acilamadi, "{k:?}");
            }
            assert_eq!(anla(Some(0), vec![0xff, 0xfe]), Kayit::Bozuk);
            assert_eq!(anla(Some(0), b"abc\n".to_vec()), Kayit::Var("abc\n".into()));
        }
    }
}

#[cfg(not(target_os = "macos"))]
mod sistem {
    use super::{Kayit, Yer};
    pub fn oku(_: &Yer, _: Option<&str>) -> Kayit {
        Kayit::Yok
    }
    pub fn yaz(_: &Yer, _: &str, _: bool, _: Option<&str>) -> Result<(), String> {
        Err("bu sistemde henüz yok".into())
    }
    pub fn sil(_: &Yer, _: Option<&str>) {}
}

#[cfg(test)]
mod sinama {
    use super::*;

    #[test]
    fn komuta_karisabilecek_yazi_anahtar_sayilmaz() {
        for a in ["", "kısa", "sk_0123456789 0123456789", "sk_0123456789\"; delete", "sk_0123456789\nquit-0123456789", &"a".repeat(201)] {
            assert!(!gecerli(a), "{a:?}");
        }
        assert!(gecerli("sk_0123456789abcdef0123456789abcdef"));
        assert!(gecerli("0123456789abcdef0123456789abcdef"));
    }

    #[test]
    fn dort_hal_birbirine_karismaz() {
        let d = std::env::temp_dir().join(format!("tmh-kasa-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let k = Kasa { yer: &BU_MAC, dosya: Some(d.join("anahtar")) };
        let (a, b) = ("a".repeat(130), "b".repeat(130));
        assert_eq!(k.bak(), Kayit::Yok);
        k.ekle("kısa");
        assert_eq!(k.bak(), Kayit::Yok);
        k.ekle(&a);
        k.ekle(&b);
        assert_eq!(k.bak(), Kayit::Var(a));
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 1, "ara dosya kalmaz");
        for bozuk in [&b"yar"[..], b"", &[0xff; 130]] {
            std::fs::write(d.join("anahtar"), bozuk).unwrap();
            k.ekle(&b);
            assert_eq!((k.bak(), k.oku()), (Kayit::Bozuk, Ok(None)));
        }
        std::fs::remove_file(d.join("anahtar")).unwrap();
        std::fs::create_dir(d.join("anahtar")).unwrap();
        assert_eq!(k.bak(), Kayit::Acilamadi);
        assert!(k.oku().is_err());
        std::fs::remove_dir_all(d).unwrap();
    }
}
