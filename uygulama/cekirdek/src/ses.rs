//! ElevenLabs ile seslendirme. Kullanıcı kendi anahtarını bağlarsa çalışır; bağlamazsa buradan hiçbir istek çıkmaz.
//! Üretilen her ses diske konur (sesler/<ders>/<parmak izi>.mp3): aynı yazı ikinci kez para harcamaz, sonra internetsiz de okunur.
//! Dışarıya yalnız okunacak yazı gider, öğrenenin adı gitmez. Çocuk dersinde okunan ipucu ve açıklama, verilen cevaba göre değişir.
use crate::{
    ag::{gonder, Cevap, Istek},
    anahtar::{gecerli, Kasa, ELEVENLABS},
    depo::{ad_gecerli, guvenli_yaz},
};
use serde::Serialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, HashSet},
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::{Condvar, Mutex, MutexGuard},
    time::{SystemTime, UNIX_EPOCH},
};

pub const ADRES: &str = "https://api.elevenlabs.io";
/// İyiden ucuza. İyisiyle üretilmiş ses, ucuzunu isteyene de yeter; tersi olmaz.
const MODELLER: [&str; 2] = ["eleven_v4", "eleven_flash_v2_5"];
const METIN_EN_COK: usize = 5000;
/// Üretim biçimi değişirse artar; eski sesler yeni sesin yerine geçmez.
const BICIM: &str = "1";
/// Ses seçerken okunan kısa cümlelerin yeri; böyle adlı ders olmaz (ekran/kunye.js).
const DENEME: &str = "deneme";
const YER_YOK: &str = "Ses bu Mac’e yazılamıyor. Diskte yer açın.";

/// `tur` ekranın ne diyeceğini belirler (ses.js); `soz` ElevenLabs'in kendi cümlesidir.
#[derive(Debug, Serialize)]
pub struct Hata {
    pub tur: &'static str,
    pub soz: String,
}

fn hata<T>(tur: &'static str, soz: impl ToString) -> Result<T, Hata> {
    Err(Hata { tur, soz: soz.to_string() })
}

#[derive(Serialize)]
pub struct Hesap {
    plan: String,
    kullanilan: u64,
    sinir: u64,
    yenilenme: Option<u64>,
}

#[derive(Serialize)]
pub struct Konusan {
    id: String,
    ad: String,
    aciklama: String,
    cinsiyet: String,
    yas: String,
    kullanim: String,
    dil: String,
    ornek: String,
    /// kitaplıktaki sesin sahibi; hesaptaki seste boş
    sahip: String,
    ucretsize: bool,
    /// ek ücretli ses: tahmin bunun gerisinde kalır
    ek: bool,
}

#[derive(Serialize)]
pub struct Ozet {
    dosya: u64,
    bayt: u64,
    /// model → üretilen harf (silinen sesler de sayılır: parası ödendi)
    harf: BTreeMap<String, u64>,
    /// model → harf başına düşen kredi (ElevenLabs'in bildirdiği)
    oran: BTreeMap<String, f64>,
}

pub struct Ses {
    kok: PathBuf,
    kasa: Kasa,
    adres: String,
    /// Anahtar bir kez okunur; her cümlede sistem aracı çalışmaz. Dıştaki boşluk "daha bakılmadı" demektir.
    bellek: Mutex<Option<Option<String>>>,
    suren: Mutex<HashSet<String>>,
    bitti: Condvar,
    ornekler: Mutex<HashSet<String>>,
    /// harcama ve aksaklık kayıtları sırayla yazılır
    kalem: Mutex<()>,
}

fn kilitle<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|z| z.into_inner())
}

/// Sunucunun hatası: kod ile durum birlikte bakılır, çünkü "hak bitti" eski sürümde 401, yenisinde 402 gelir.
fn cozumle(c: &Cevap, anahtar: &str) -> Hata {
    let g: Value = serde_json::from_slice(&c.govde).unwrap_or(Value::Null);
    let d = &g["detail"];
    let kod = format!("{} {}", d["code"].as_str().unwrap_or(""), d["status"].as_str().unwrap_or("")).to_lowercase();
    let soz = d["message"].as_str().or(d.as_str()).or(d[0]["msg"].as_str()).unwrap_or("");
    let var = |l: &[&str]| l.iter().any(|x| kod.contains(x));
    let tur = if var(&["permission"]) {
        "izin"
    } else if var(&["quota", "credit"]) {
        "kredi"
    } else if var(&["payment_issue", "invoice"]) {
        "odeme"
    } else if var(&["unusual_activity"]) {
        "engel"
    } else if var(&["already_cloned", "already_added"]) {
        "ekli"
    } else if var(&["voice_limit"]) {
        "yer"
    } else if var(&["voice_not_found", "voice_does_not_exist"]) {
        "ses"
    } else if var(&["paid_plan", "voice_access_denied", "free_users", "only_for", "subscription_required"]) {
        "plan"
    } else if var(&["api_key"]) || (c.durum == 401 && kod.trim().is_empty()) {
        "anahtar"
    } else {
        // nedeni tanınmayan ret: ekran ElevenLabs'in kendi cümlesini gösterir
        match c.durum {
            401..=403 => "red",
            404 => "ses",
            429 => "cok",
            400 | 422 => "istek",
            _ => "sunucu",
        }
    };
    let mut soz: String = soz.replace(anahtar, "…").chars().take(300).collect();
    if soz.is_empty() {
        soz = format!("HTTP {}", c.durum);
    }
    Hata { tur, soz }
}

fn simdi() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// Sesin sığacağı kadar yeri gerçekten yazarak ayırır: saniyede 16 KB, yavaş okunan harf 0,1 saniye.
fn yer_ayir(gecici: &Path, harf: usize) -> std::io::Result<()> {
    gecici.parent().map_or(Ok(()), fs::create_dir_all)?;
    let mut f = fs::File::create(gecici)?;
    for _ in 0..=(harf * 1600) >> 16 {
        f.write_all(&[1; 1 << 16])?;
    }
    f.sync_all()
}

fn kimlik_gecerli(id: &str) -> bool {
    (8..=80).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn ek_ucretli(v: &Value) -> bool {
    v["rate"].as_f64().unwrap_or(1.0) > 1.0 || v["fiat_rate"].is_number()
}

fn soz(v: &Value) -> String {
    v.as_str().unwrap_or("").chars().take(400).collect()
}

impl Ses {
    pub fn new(veri: PathBuf, adres: String, dosya: Option<PathBuf>) -> Self {
        Ses {
            kok: veri.join("sesler"),
            kasa: Kasa { dosya, yer: &ELEVENLABS },
            adres,
            bellek: Mutex::new(None),
            suren: Mutex::new(HashSet::new()),
            bitti: Condvar::new(),
            ornekler: Mutex::new(HashSet::new()),
            kalem: Mutex::new(()),
        }
    }

    // ---- bağlantı

    fn anahtar(&self) -> Result<String, Hata> {
        let mut b = kilitle(&self.bellek);
        if b.is_none() {
            *b = Some(self.kasa.oku().or_else(|h| hata("saklama", h))?);
        }
        b.clone().flatten().ok_or(Hata { tur: "yok", soz: "anahtar bağlı değil".into() })
    }

    pub fn bagli(&self) -> Result<bool, Hata> {
        match self.anahtar() {
            Err(h) if h.tur == "yok" => Ok(false),
            a => a.map(|_| true),
        }
    }

    fn sor(&self, yol: &str, govde: Option<Value>, saniye: u64, anahtar: &str) -> Result<Cevap, Hata> {
        let i = Istek { adres: &format!("{}{yol}", self.adres), anahtar: Some(anahtar), basliklar: &[], govde: govde.map(|g| g.to_string()), saniye };
        let (durum, h) = match gonder(i) {
            Err(h) => (0, Hata { tur: "ag", soz: h.0 }),
            Ok(c) if c.durum == 200 => return Ok(c),
            Ok(c) => (c.durum, cozumle(&c, anahtar)),
        };
        self.hata_yaz(yol, durum, &h);
        Err(h)
    }

    /// Son aksaklıklar: kullanıcı "okumadı" derse nedenine buradan bakılır. Anahtar ve okunan yazı yazılmaz; dosya küçük kalır.
    fn hata_yaz(&self, yol: &str, durum: u16, h: &Hata) {
        let _k = kilitle(&self.kalem);
        let y = self.kok.join("hatalar.jsonl");
        let eski = fs::read_to_string(&y).unwrap_or_default();
        let satir = json!({ "t": simdi(), "yol": yol.split('?').next(), "durum": durum, "tur": h.tur, "soz": h.soz }).to_string();
        let mut son: Vec<&str> = eski.lines().rev().take(49).collect();
        son.reverse();
        son.push(&satir);
        let _ = fs::create_dir_all(&self.kok).and_then(|_| guvenli_yaz(&y, (son.join("\n") + "\n").as_bytes()));
    }

    fn json(&self, yol: &str, govde: Option<Value>) -> Result<Value, Hata> {
        let c = self.sor(yol, govde, 30, &self.anahtar()?)?;
        serde_json::from_slice(&c.govde).or_else(|_| hata("sunucu", "cevap okunamadı"))
    }

    /// Anahtar önce denenir, çalışırsa saklanır. Hesap bilgisini görme izni olmayan anahtar da geçerlidir.
    pub fn bagla(&self, a: &str) -> Result<(), Hata> {
        let a = a.trim();
        if !gecerli(a) {
            return hata("anahtar", "biçimi anahtara benzemiyor");
        }
        match self.sor("/v1/user/subscription", None, 30, a) {
            Err(h) if h.tur == "izin" => match self.sor("/v2/voices?page_size=1", None, 30, a) {
                Err(h) if h.tur != "izin" => return Err(h),
                _ => {}
            },
            Err(h) => return Err(h),
            Ok(_) => {}
        }
        self.kasa.yaz(a).or_else(|h| hata("saklama", h))?;
        *kilitle(&self.bellek) = Some(Some(a.to_string()));
        Ok(())
    }

    pub fn kes(&self) -> Result<(), Hata> {
        // kilit silme bitene kadar durur: araya giren bir okuma, silinmekte olan anahtarı yeniden belleğe alamaz
        let mut b = kilitle(&self.bellek);
        self.kasa.sil().or_else(|h| hata("saklama", h))?;
        *b = Some(None);
        Ok(())
    }

    pub fn hesap(&self) -> Result<Option<Hesap>, Hata> {
        let v = match self.json("/v1/user/subscription", None) {
            Err(h) if h.tur == "izin" => return Ok(None),
            v => v?,
        };
        Ok(Some(Hesap {
            plan: soz(&v["tier"]),
            kullanilan: v["character_count"].as_u64().unwrap_or(0),
            sinir: v["character_limit"].as_u64().unwrap_or(0),
            yenilenme: v["next_character_count_reset_unix"].as_u64(),
        }))
    }

    // ---- sesler

    fn konusan(&self, v: &Value) -> Option<Konusan> {
        let (id, e) = (soz(&v["voice_id"]), &v["labels"]);
        // hesaptaki seste etiketler ayrı bir kutudadır, kitaplıktakinde doğrudan sesin üstünde
        let al = |ad: &str| [&v[ad], &e[ad]].into_iter().map(soz).find(|s| !s.is_empty()).unwrap_or_default();
        let dil = al("language");
        let ornek = v["verified_languages"]
            .as_array()
            .and_then(|l| l.iter().find(|d| d["language"] == "tr" && d["preview_url"].is_string()))
            .map(|d| soz(&d["preview_url"]))
            .unwrap_or_else(|| soz(&v["preview_url"]));
        if self.ornek_gecerli(&ornek) {
            kilitle(&self.ornekler).insert(ornek.clone());
        }
        kimlik_gecerli(&id).then(|| Konusan {
            id,
            ad: soz(&v["name"]),
            aciklama: soz(&v["description"]),
            cinsiyet: al("gender"),
            yas: al("age"),
            kullanim: al("use_case"),
            dil,
            ornek,
            sahip: soz(&v["public_owner_id"]),
            ucretsize: v["free_users_allowed"].as_bool().unwrap_or(true),
            ek: ek_ucretli(v) || ek_ucretli(&v["sharing"]),
        })
    }

    /// Hesaptaki sesler.
    pub fn sesler(&self) -> Result<Vec<Konusan>, Hata> {
        let (mut hepsi, mut sonraki) = (Vec::new(), String::new());
        for _ in 0..3 {
            let v = self.json(&format!("/v2/voices?page_size=100{sonraki}"), None)?;
            hepsi.extend(v["voices"].as_array().into_iter().flatten().filter_map(|x| self.konusan(x)));
            match v["next_page_token"].as_str() {
                Some(t) if v["has_more"] == true && t.bytes().all(|b| b.is_ascii_graphic() && !b"&#?% ".contains(&b)) => sonraki = format!("&next_page_token={t}"),
                _ => break,
            }
        }
        Ok(hepsi)
    }

    /// ElevenLabs kitaplığındaki Türkçe sesler, en çok kullanılan önce, yüzer yüzer; `ara` boş değilse adında geçenler.
    /// Ek ücret isteyen sesler istenmez. İkinci değer: arkası var mı.
    pub fn kitaplik(&self, ara: &str, sayfa: u32) -> Result<(Vec<Konusan>, bool), Hata> {
        let ara: String = ara.trim().chars().take(60).collect::<String>().bytes().map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
        let ek = if ara.is_empty() { String::new() } else { format!("&search={ara}") };
        let v = self.json(&format!("/v1/shared-voices?page_size=100&language=tr&sort=usage_character_count_1y&include_custom_rates=false&page={sayfa}{ek}"), None)?;
        Ok((v["voices"].as_array().into_iter().flatten().filter(|x| !ek_ucretli(x)).filter_map(|x| self.konusan(x)).collect(), v["has_more"] == true))
    }

    /// Kitaplıktaki sesi hesaba ekler; bazı sesler ancak böyle okutulabilir. Hesaptaki kimliği döner.
    pub fn ekle(&self, sahip: &str, id: &str, ad: &str) -> Result<String, Hata> {
        if !kimlik_gecerli(sahip) || !kimlik_gecerli(id) {
            return hata("istek", "sesin kimliği geçersiz");
        }
        let v = self.json(&format!("/v1/voices/add/{sahip}/{id}"), Some(json!({ "new_name": ad, "bookmarked": false })))?;
        let yeni = soz(&v["voice_id"]);
        kimlik_gecerli(&yeni).then_some(yeni).ok_or(Hata { tur: "ses", soz: "ses eklenemedi".into() })
    }

    fn ornek_gecerli(&self, url: &str) -> bool {
        let Some(k) = url.strip_prefix("https://").and_then(|u| u.split('/').next()) else {
            return self.adres != ADRES && url.starts_with(&format!("{}/", self.adres));
        };
        k == "storage.googleapis.com" || k == "elevenlabs.io" || k.ends_with(".elevenlabs.io")
    }

    /// Sesin hazır örneği; ücretsizdir. Yalnız listeden gelen adres açılır, anahtar bu adrese gönderilmez.
    pub fn ornek(&self, url: &str) -> Result<Vec<u8>, Hata> {
        if !kilitle(&self.ornekler).contains(url) {
            return hata("istek", "bilinmeyen örnek");
        }
        match gonder(Istek { adres: url, anahtar: None, basliklar: &[], govde: None, saniye: 20 }) {
            Err(h) => hata("ag", h.0),
            Ok(c) if c.durum == 200 && (200..16 << 20).contains(&c.govde.len()) => Ok(c.govde),
            Ok(c) => hata("sunucu", format!("HTTP {}", c.durum)),
        }
    }

    // ---- okutmak

    fn iz(ses: &str, model: &str, metin: &str) -> String {
        let mut h = Sha256::new();
        for p in [BICIM, model, ses, metin] {
            h.update(p.as_bytes());
            h.update([0]);
        }
        h.finalize().iter().take(20).map(|b| format!("{b:02x}")).collect()
    }

    fn yol(&self, ders: &str, ses: &str, model: &str, metin: &str) -> Result<PathBuf, Hata> {
        if !ad_gecerli(ders) || !kimlik_gecerli(ses) || !MODELLER.contains(&model) || metin.trim().is_empty() || metin.len() > METIN_EN_COK {
            return hata("istek", "okunacak yazı ya da ses geçersiz");
        }
        Ok(self.kok.join(ders).join(Self::iz(ses, model, metin) + ".mp3"))
    }

    /// Bu yazının diskteki sesi: istenen kalitede ya da daha iyisinde. Deneme cümlesinde kalitenin kendisi duyulsun diye yalnız istenen.
    /// `olan`: derste dinlerken. Parası ödenmiş ses hangi kalitede olursa olsun çalar; iyisiyle yeniden okutmak ayrı bir karardır.
    fn diskte(&self, ders: &str, ses: &str, model: &str, metin: &str, olan: bool) -> Option<PathBuf> {
        let n = MODELLER.iter().position(|m| *m == model)?;
        let bas = if ders == DENEME { n } else { 0 };
        let son = if olan && ders != DENEME { MODELLER.len() - 1 } else { n };
        let sira = MODELLER[bas..=n].iter().rev().chain(&MODELLER[n + 1..=son.max(n)]);
        sira.filter_map(|m| self.yol(ders, ses, m, metin).ok()).find(|y| y.is_file())
    }

    /// Hangileri diskte hazır.
    pub fn hazir(&self, ders: &str, ses: &str, model: &str, metinler: &[String], olan: bool) -> Vec<bool> {
        metinler.iter().map(|m| self.diskte(ders, ses, model, m, olan).is_some()).collect()
    }

    pub fn oku(&self, ders: &str, ses: &str, model: &str, metin: &str, olan: bool) -> Result<Vec<u8>, Hata> {
        self.getir(ders, ses, model, metin, olan).map(|(v, _)| v)
    }

    /// Dersi önceden seslendirirken: ses diske girmediyse hatadır, iş durur ve boşuna ödenmez.
    pub fn hazirla(&self, ders: &str, ses: &str, model: &str, metin: &str) -> Result<(), Hata> {
        match self.getir(ders, ses, model, metin, false)? {
            (_, true) => Ok(()),
            _ => hata("saklama", YER_YOK),
        }
    }

    /// Diskte varsa oradan, yoksa ElevenLabs'ten; ikinci değer sesin diskte olup olmadığıdır.
    /// Aynı yazı aynı anda iki kez istenirse ikincisi birincinin bitmesini bekler.
    fn getir(&self, ders: &str, ses: &str, model: &str, metin: &str, olan: bool) -> Result<(Vec<u8>, bool), Hata> {
        let yol = self.yol(ders, ses, model, metin)?;
        let ad = yol.to_string_lossy().into_owned();
        let mut s = kilitle(&self.suren);
        while s.contains(&ad) {
            s = self.bitti.wait(s).unwrap_or_else(|z| z.into_inner());
        }
        if let Some(v) = self.diskte(ders, ses, model, metin, olan).and_then(|y| fs::read(y).ok()) {
            return Ok((v, true));
        }
        s.insert(ad.clone());
        drop(s);
        let sonuc = self.uret(ders, ses, model, metin, &yol);
        kilitle(&self.suren).remove(&ad);
        self.bitti.notify_all();
        sonuc
    }

    fn uret(&self, ders: &str, ses: &str, model: &str, metin: &str, yol: &Path) -> Result<(Vec<u8>, bool), Hata> {
        let a = self.anahtar()?;
        let harf = metin.chars().count();
        // paralı istekten önce diskte yer ayrılır; yer yoksa istek hiç gitmez
        let gecici = yol.with_extension("yeni");
        let birak = |h: Hata| {
            let _ = fs::remove_file(&gecici);
            Err(h)
        };
        if yer_ayir(&gecici, harf).is_err() {
            return birak(Hata { tur: "saklama", soz: YER_YOK.into() });
        }
        let govde = json!({ "text": metin, "model_id": model, "language_code": "tr", "voice_settings": { "stability": 0.5, "similarity_boost": 0.75 } });
        let c = match self.sor(&format!("/v1/text-to-speech/{ses}?output_format=mp3_44100_128"), Some(govde), 120, &a) {
            Ok(c) if c.tur.starts_with("audio/") && c.govde.len() >= 200 => c,
            Ok(_) => return birak(Hata { tur: "sunucu", soz: "ses yerine başka bir cevap geldi".into() }),
            Err(h) => return birak(h),
        };
        // parası ödendi: önce harcama yazılır; ses diske yazılamasa da çalınır
        let _ = self.harcama_yaz(ders, ses, model, harf, c.kredi);
        let yazildi = guvenli_yaz(yol, &c.govde).is_ok();
        if !yazildi {
            let _ = fs::remove_file(&gecici);
        }
        Ok((c.govde, yazildi))
    }

    fn harcama_yaz(&self, ders: &str, ses: &str, model: &str, harf: usize, kredi: Option<u64>) -> std::io::Result<()> {
        let _k = kilitle(&self.kalem);
        let mut f = fs::OpenOptions::new().create(true).append(true).open(self.kok.join("harcama.jsonl"))?;
        writeln!(f, "{}", json!({ "t": simdi(), "ders": ders, "ses": ses, "model": model, "harf": harf, "kredi": kredi }))
    }

    pub fn ozet(&self) -> Ozet {
        let mut o = Ozet { dosya: 0, bayt: 0, harf: Default::default(), oran: Default::default() };
        let mut olculen: BTreeMap<String, (f64, f64)> = Default::default();
        for d in fs::read_dir(&self.kok).into_iter().flatten().flatten().filter(|d| d.path().is_dir()) {
            for f in fs::read_dir(d.path()).into_iter().flatten().flatten().filter(|f| f.path().extension().is_some_and(|u| u == "mp3")) {
                o.dosya += 1;
                o.bayt += f.metadata().map_or(0, |m| m.len());
            }
        }
        for s in fs::read_to_string(self.kok.join("harcama.jsonl")).unwrap_or_default().lines() {
            if let Ok(v) = serde_json::from_str::<Value>(s) {
                let (m, h) = (soz(&v["model"]), v["harf"].as_u64().unwrap_or(0));
                *o.harf.entry(m.clone()).or_default() += h;
                if let Some(k) = v["kredi"].as_f64() {
                    let t = olculen.entry(m).or_default();
                    *t = (t.0 + k, t.1 + h as f64);
                }
            }
        }
        o.oran = olculen.into_iter().filter(|(_, (_, h))| *h > 0.0).map(|(m, (k, h))| (m, k / h)).collect();
        o
    }

    /// Kayıtlı sesleri siler; harcama kaydı durur.
    pub fn sil(&self) -> Result<(), Hata> {
        // yoldaki ses parası ödenmiş sestir: yeri silinmeden önce gelmesi beklenir
        let mut s = kilitle(&self.suren);
        while !s.is_empty() {
            s = self.bitti.wait(s).unwrap_or_else(|z| z.into_inner());
        }
        for d in fs::read_dir(&self.kok).into_iter().flatten().flatten().filter(|d| d.path().is_dir()) {
            fs::remove_dir_all(d.path()).or_else(|_| hata("saklama", "Kayıtlı sesler silinemedi."))?;
        }
        Ok(())
    }
}

#[cfg(test)]
pub(crate) mod sinama {
    use super::*;
    use std::{
        io::Read,
        net::TcpListener,
        sync::{Arc, Mutex},
        thread,
    };

    pub type Kayit = Arc<Mutex<Vec<String>>>;

    /// Küçük bir sunucu: gelen her isteği yazar, `f`'nin verdiği cevabı döner.
    pub fn sunucu(f: impl Fn(&str) -> (u16, &'static str, Vec<u8>, String) + Send + 'static) -> (String, Kayit) {
        let d = TcpListener::bind("127.0.0.1:0").unwrap();
        let (adres, k) = (format!("http://localhost:{}", d.local_addr().unwrap().port()), Kayit::default());
        let kk = k.clone();
        thread::spawn(move || {
            for b in d.incoming() {
                let (mut b, mut ham) = (b.unwrap(), Vec::new());
                let mut t = [0; 4096];
                loop {
                    let n = b.read(&mut t).unwrap_or(0);
                    ham.extend_from_slice(&t[..n]);
                    let m = String::from_utf8_lossy(&ham).into_owned();
                    let Some(i) = m.find("\r\n\r\n") else {
                        if n == 0 {
                            break;
                        }
                        continue;
                    };
                    let boy = m.to_lowercase().split("content-length: ").nth(1).and_then(|x| x.split("\r\n").next()?.parse::<usize>().ok()).unwrap_or(0);
                    if ham.len() >= i + 4 + boy || n == 0 {
                        break;
                    }
                }
                let m = String::from_utf8_lossy(&ham).into_owned();
                let (durum, tur, govde, ek) = f(&m);
                kk.lock().unwrap().push(m);
                let _ = b.write_all(format!("HTTP/1.1 {durum} X\r\nContent-Type: {tur}\r\nContent-Length: {}\r\nConnection: close\r\n{ek}\r\n", govde.len()).as_bytes());
                let _ = b.write_all(&govde);
            }
        });
        (adres, k)
    }

    const A: &str = "sk_sinama_0123456789abcdef";
    const S: &str = "sesSinama12345678";

    fn kur(ad: &str, adres: String) -> Ses {
        let k = std::env::temp_dir().join(format!("tmh-ses-{ad}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&k);
        fs::create_dir_all(&k).unwrap();
        Ses::new(k.clone(), adres, Some(k.join("anahtar")))
    }

    fn kaldir(s: &Ses) {
        let _ = fs::remove_dir_all(s.kok.parent().unwrap());
    }

    #[test]
    fn ayni_yazi_bir_kez_uretilir() {
        let (adres, k) = sunucu(|m| {
            if m.starts_with("GET /v1/user/subscription") {
                return (200, "application/json", br#"{"tier":"starter","character_count":5,"character_limit":100}"#.to_vec(), String::new());
            }
            thread::sleep(std::time::Duration::from_millis(150));
            (200, "audio/mpeg", vec![7; 900], "character-cost: 3\r\n".into())
        });
        let s = Arc::new(kur("bir", adres));
        assert!(!s.bagli().unwrap());
        assert_eq!(s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap_err().tur, "yok");
        s.bagla(&format!("  {A}\n")).unwrap();
        assert!(s.bagli().unwrap());
        assert_eq!(s.hazir("ders", S, "eleven_v4", &["Merhaba".into()], false), [false]);
        let l: Vec<_> = (0..4).map(|_| { let s = s.clone(); thread::spawn(move || s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap().len()) }).collect();
        assert!(l.into_iter().all(|t| t.join().unwrap() == 900));
        assert_eq!(s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap().len(), 900);
        let istek: Vec<_> = k.lock().unwrap().iter().filter(|m| m.contains("text-to-speech")).cloned().collect();
        assert_eq!(istek.len(), 1, "aynı yazı bir kez ödenir");
        assert!(istek[0].starts_with(&format!("POST /v1/text-to-speech/{S}?output_format=mp3_44100_128 ")));
        assert!(istek[0].to_lowercase().contains(&format!("xi-api-key: {A}").to_lowercase()));
        assert!(istek[0].contains(r#""language_code":"tr""#) && istek[0].contains(r#""text":"Merhaba""#));
        assert_eq!(s.hazir("ders", S, "eleven_v4", &["Merhaba".into(), "Başka".into()], false), [true, false]);
        // başka ses, model ya da ders ayrı sestir
        assert_eq!(s.hazir("ders", "baskaSes12345678", "eleven_v4", &["Merhaba".into()], false), [false]);
        // iyisi diskteyse ucuzu için yeniden ödenmez; ucuzu iyisinin yerine geçmez
        assert_eq!(s.hazir("ders", S, "eleven_flash_v2_5", &["Merhaba".into()], false), [true]);
        assert_eq!(s.oku("ders", S, "eleven_flash_v2_5", "Merhaba", false).unwrap().len(), 900);
        assert_eq!(k.lock().unwrap().iter().filter(|m| m.contains("text-to-speech")).count(), 1);
        s.hazirla("ders", S, "eleven_flash_v2_5", "Ucuz").unwrap();
        assert_eq!(s.hazir("ders", S, "eleven_v4", &["Ucuz".into()], false), [false]);
        // derste ise parası ödenmiş ses hangi kalitede olursa olsun çalar
        let once = k.lock().unwrap().len();
        assert_eq!(s.oku("ders", S, "eleven_v4", "Ucuz", true).unwrap().len(), 900);
        assert_eq!(s.oku("deneme", S, "eleven_v4", "Tat", false).unwrap().len(), 900);
        assert_eq!(s.hazir("deneme", S, "eleven_flash_v2_5", &["Tat".into()], true), [false], "deneme cümlesi öteki kaliteyle geçiştirilmez");
        assert_eq!(k.lock().unwrap().len(), once + 1);
        fs::remove_dir_all(s.kok.join("deneme")).unwrap();
        fs::remove_file(s.diskte("ders", S, "eleven_flash_v2_5", "Ucuz", false).unwrap()).unwrap();
        let o = s.ozet();
        assert_eq!((o.dosya, o.bayt, o.harf["eleven_v4"]), (1, 900, 10), "harf yazıdan sayılır, kredi ayrıdır");
        assert!((o.oran["eleven_v4"] - 6.0 / 10.0).abs() < 1e-9);
        assert!(fs::read_dir(s.kok.join("ders")).unwrap().flatten().all(|f| f.path().extension().unwrap() == "mp3"), "ayrılan yer geride kalmaz");
        // bağlantı kesilince hazır ses yine okunur, yenisi istenmez
        s.kes().unwrap();
        assert!(!s.bagli().unwrap());
        assert_eq!(s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap().len(), 900);
        assert_eq!(s.oku("ders", S, "eleven_v4", "Yeni", false).unwrap_err().tur, "yok");
        s.sil().unwrap();
        let o = s.ozet();
        assert_eq!((o.dosya, o.harf["eleven_v4"]), (0, 10));
        kaldir(&s);
    }

    #[test]
    fn diske_yazilamayacaksa_para_harcanmaz() {
        let (adres, k) = sunucu(|_| (200, "audio/mpeg", vec![7; 900], String::new()));
        let s = kur("yer", adres);
        s.kasa.yaz(A).unwrap();
        fs::create_dir_all(&s.kok).unwrap();
        fs::write(s.kok.join("ders"), "klasör yerine dosya").unwrap();
        assert_eq!(s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap_err().tur, "saklama");
        assert_eq!(s.hazirla("ders", S, "eleven_v4", "Merhaba").unwrap_err().tur, "saklama");
        assert!(k.lock().unwrap().is_empty(), "istek hiç gitmedi");
        kaldir(&s);
    }

    #[test]
    fn yonlendirme_izlenmez_anahtar_baska_yere_gitmez() {
        let (baska, bk) = sunucu(|_| (200, "audio/mpeg", vec![1; 900], String::new()));
        let (adres, _) = sunucu(move |_| (302, "text/plain", vec![], format!("Location: {baska}/cal\r\n")));
        let s = kur("yon", adres);
        s.kasa.yaz(A).unwrap();
        assert_eq!(s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap_err().tur, "sunucu");
        assert!(bk.lock().unwrap().is_empty(), "ikinci sunucuya hiç gidilmedi");
        kaldir(&s);
    }

    #[test]
    fn hatalar_ayirt_edilir() {
        let c = |durum, g: &str| cozumle(&Cevap { durum, tur: String::new(), kredi: None, govde: g.as_bytes().to_vec() }, A);
        for (durum, g, tur) in [
            (401, r#"{"detail":{"status":"invalid_api_key","message":"Invalid API key"}}"#, "anahtar"),
            (401, r#"{"detail":{"status":"quota_exceeded","message":"x"}}"#, "kredi"),
            (402, r#"{"detail":{"type":"payment_required","code":"insufficient_credits","message":"x"}}"#, "kredi"),
            (402, r#"{"detail":{"code":"paid_plan_required","message":"x"}}"#, "plan"),
            (403, r#"{"detail":{"code":"voice_access_denied","message":"x"}}"#, "plan"),
            (401, r#"{"detail":{"status":"missing_permissions","message":"x"}}"#, "izin"),
            (404, r#"{"detail":{"status":"voice_not_found","message":"x"}}"#, "ses"),
            (401, r#"{"detail":{"status":"payment_issue","message":"Complete the latest invoice"}}"#, "odeme"),
            (401, r#"{"detail":{"status":"detected_unusual_activity","message":"x"}}"#, "engel"),
            (400, r#"{"detail":{"status":"voice_limit_reached","message":"x"}}"#, "yer"),
            (401, r#"{"detail":{"status":"baska_neden","message":"x"}}"#, "red"),
            (403, r#"{"detail":{"code":"ip_not_allowed","message":"x"}}"#, "red"),
            (401, "", "anahtar"),
            (429, r#"{"detail":{"code":"rate_limit_exceeded","message":"x"}}"#, "cok"),
            (422, r#"{"detail":[{"loc":["body"],"msg":"bad","type":"v"}]}"#, "istek"),
            (500, "<html>", "sunucu"),
        ] {
            assert_eq!(c(durum, g).tur, tur, "{durum} {g}");
        }
        assert_eq!(c(422, r#"{"detail":[{"msg":"bad"}]}"#).soz, "bad");
        assert!(!c(401, &format!(r#"{{"detail":{{"message":"key {A} is wrong"}}}}"#)).soz.contains(A), "anahtar hata sözünde görünmez");
        let s = kur("ag", "http://localhost:9".into());
        s.kasa.yaz(A).unwrap();
        for _ in 0..60 {
            assert_eq!(s.oku("ders", S, "eleven_v4", "Merhaba", false).unwrap_err().tur, "ag");
        }
        let g = fs::read_to_string(s.kok.join("hatalar.jsonl")).unwrap();
        assert_eq!(g.lines().count(), 50, "aksaklık kaydı büyümez");
        assert!(g.contains(r#""tur":"ag""#) && !g.contains(A) && !g.contains("Merhaba"));
        kaldir(&s);
    }

    #[test]
    fn klasorden_cikilmaz_bilinmeyen_istenmez() {
        let s = kur("yol", ADRES.into());
        for (d, i, m, t) in [("../x", S, "eleven_v4", "a"), ("ders", "../../x/y/z", "eleven_v4", "a"), ("ders", S, "baska", "a"), ("ders", S, "eleven_v4", "  ")] {
            assert_eq!(s.oku(d, i, m, t, false).unwrap_err().tur, "istek");
        }
        assert_eq!(s.ornek("https://storage.googleapis.com/x.mp3").unwrap_err().tur, "istek", "listeden gelmeyen örnek açılmaz");
        for (u, iyi) in [("https://storage.googleapis.com/a.mp3", true), ("https://api.elevenlabs.io/a", true), ("https://kotuelevenlabs.io/a", false), ("https://elevenlabs.io.kotu.com/a", false), ("http://localhost/a", false), ("file:///etc/passwd", false)] {
            assert_eq!(s.ornek_gecerli(u), iyi, "{u}");
        }
        kaldir(&s);
    }
}
