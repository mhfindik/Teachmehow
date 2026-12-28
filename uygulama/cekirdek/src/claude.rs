//! Yetişkinin derste yazdığı soruyu Claude'a götürür, cevabı geldikçe ekrana verir. Yalnız kullanıcı kendi Claude API anahtarını bağladıysa çalışır.
//! - Anahtar ekrana hiç dönmez (anahtar.rs); istek buradan çıkar, web görünümü ağa çıkamaz.
//! - 18 yaş altının dersinden istek kabul edilmez. Kural burada, dersin kendi dosyasına bakılarak uygulanır; sayfadaki bir işaret onu açamaz.
//! - Her sorudan önce en kötü bedeli diske yazılır: aylık sınırı aşabilecek soru hiç gönderilmez, yarıda kapanan uygulama da harcamayı unutmaz. Bitince yerini sunucunun bildirdiği jetonlardan hesaplanan tutar alır.
//! - Soru yolunda araç, dosya ve web yoktur: dışarıdan gelen bir dersin içine yazılmış talimat en çok kendi cevabını bozar.
use crate::{
    ag::{akit, gonder, AkanIstek, Istek},
    anahtar::{gecerli, Kasa, CLAUDE},
    depo::guvenli_yaz,
    ses::Hata,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    fs,
    io::Write,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex, MutexGuard,
    },
    time::{SystemTime, UNIX_EPOCH},
};

#[cfg_attr(feature = "sina", allow(dead_code))]
pub const ADRES: &str = "https://api.anthropic.com";
const SURUM: &str = "2026-10-21";
/// Güvenlik sınıflandırıcısının geri çevirdiği soruyu Anthropic'in önerdiği başka model cevaplar
const YEDEK: &str = "server-side-fallback-2026-07-01";
const EN_COK_CIKTI: u64 = 6000;
/// Dersin kartı ve kuralları
const EN_COK_SABIT: usize = 300_000;
/// Bir söz: kişinin sorusu ile bulunduğu adımın verileri
const EN_COK_SOZ: usize = 60_000;

/// (model, girdi, önbelleğe yazma, önbellekten okuma, çıktı): 1 milyon jeton başına dolar. platform.claude.com fiyat sayfası, 25 Aralık 2026
const FIYAT: [(&str, f64, f64, f64, f64); 7] = [
    ("claude-sonnet-5-6", 2.0, 2.5, 0.1, 10.0),
    ("claude-opus-5-6", 4.0, 5.0, 0.2, 20.0),
    ("claude-sonnet-5-5", 2.0, 2.5, 0.1, 10.0),
    ("claude-sonnet-5", 2.0, 2.5, 0.2, 10.0),
    ("claude-opus-5-5", 4.0, 5.0, 0.2, 20.0),
    ("claude-opus-5", 5.0, 6.25, 0.5, 25.0),
    ("claude-opus-4-8", 5.0, 6.25, 0.5, 25.0),
];
pub const MODELLER: [&str; 2] = ["claude-sonnet-5-6", "claude-opus-5-6"];

/// Listede olmayan model (yedek değişmiş olabilir) en pahalısıyla sayılır: harcama az gösterilmez
fn fiyat(model: &str) -> (f64, f64, f64, f64) {
    let f = FIYAT.iter().find(|f| model == f.0 || model.starts_with(&format!("{}-20", f.0))).unwrap_or(&FIYAT[6]);
    (f.1, f.2, f.3, f.4)
}

fn bedel(model: &str, u: &Value) -> f64 {
    let n = |k: &str| u[k].as_u64().unwrap_or(0) as f64;
    let (g, y, o, c) = fiyat(model);
    (n("input_tokens") * g + n("cache_creation_input_tokens") * y + n("cache_read_input_tokens") * o + n("output_tokens") * c) / 1e6
}

/// "Yalnız ABD" ayarlı çalışma alanında jetonlar bu katla ücretlenir; hangisi olduğunu yanıt söyler
const ABD: f64 = 1.1;

/// Yedek model devreye girdiyse her denemenin bedeli ayrı sayılır
fn tutar(model: &str, u: &Value) -> f64 {
    let kat = if u["inference_geo"] == "us" { ABD } else { 1.0 };
    kat * match u["iterations"].as_array() {
        Some(l) if !l.is_empty() => l.iter().map(|x| bedel(x["model"].as_str().unwrap_or(model), x)).sum::<f64>(),
        _ => bedel(model, u),
    }
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Ayar {
    pub model: String,
    /// ayda en çok kaç dolar
    pub sinir: f64,
}

impl Default for Ayar {
    fn default() -> Self {
        Ayar { model: MODELLER[0].into(), sinir: 5.0 }
    }
}

#[derive(Serialize)]
pub struct Ozet {
    bu_ay: f64,
    soru: u64,
    #[serde(flatten)]
    ayar: Ayar,
    /// seçilebilen modellerin fiyatı: ekran bir sorunun bedelini bununla tahmin eder
    fiyat: BTreeMap<&'static str, [f64; 4]>,
}

/// Ekranın gönderdiği bir söz: kişi mi, Claude mu
#[derive(Deserialize)]
pub struct Soz {
    role: String,
    content: String,
}

pub struct Claude {
    kok: PathBuf,
    kasa: Kasa,
    adres: String,
    bellek: Mutex<Option<Option<String>>>,
    kalem: Mutex<()>,
    /// ders kapanınca ya da bağlantı kaldırılınca artar: o anda süren cevaplar kesilir
    nesil: AtomicU64,
    /// bu açılışta sorulan sorunun sırası: harcama satırlarını eşler
    sayac: AtomicU64,
}

const DISK: &str = "Bu Mac’e yazılamadı. Diskte yer kalmamış olabilir.";

fn kilitle<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|z| z.into_inner())
}

fn hata<T>(tur: &'static str, soz: impl ToString) -> Result<T, Hata> {
    Err(Hata { tur, soz: soz.to_string() })
}

/// Durum koduna, hatanın türüne ve koduna bakılır. İletinin sözüne yalnız belgede yazan beş yerde bakılır (koyduğunuz sınır, biten kredi, alanı seçilmemiş anahtar, veri saklaması kapalı alan, kapatılmış kurum);
/// söz değişirse "istek" denir ve ekran Claude'un kendi cümlesini gösterir.
fn cozumle(durum: u16, govde: &[u8], anahtar: &str) -> Hata {
    let g: Value = serde_json::from_slice(govde).unwrap_or(Value::Null);
    let (tip, kod, ileti) = (g["error"]["type"].as_str().unwrap_or(""), g["error"]["details"]["error_code"].as_str().unwrap_or(""), g["error"]["message"].as_str().unwrap_or(""));
    let tur = match (durum, tip) {
        (_, "authentication_error") | (401, _) => "anahtar",
        (_, "billing_error") | (402, _) => "kredi",
        _ if ileti.contains("credit balance") => "kredi",
        _ if kod == "enforced_spend_limit_reached" || ileti.starts_with("You have reached your specified") => "kota",
        _ if ileti.contains("not scoped to a workspace") => "alan",
        _ if ileti.contains("must have data retention enabled") => "saklamasiz",
        _ if ileti.contains("organization has been disabled") => "anahtar",
        (_, "permission_error") | (403, _) => "izin",
        (_, "not_found_error") | (404, _) => "model",
        (_, "rate_limit_error") | (429, _) => "cok",
        (_, "overloaded_error") | (529, _) => "mesgul",
        (_, "invalid_request_error") | (400, _) | (413, _) => "istek",
        _ => "sunucu",
    };
    let soz: String = ileti.replace(anahtar, "…").chars().take(300).collect();
    Hata { tur, soz: if soz.is_empty() { format!("HTTP {durum}") } else { soz } }
}

/// Akan cevabın satırlarını biriktirir. Parça bir harfin ortasından bölünebilir; satır tamamlanmadan çevrilmez.
#[derive(Default)]
struct Akis {
    artan: Vec<u8>,
    metin: String,
    model: String,
    kullanim: Value,
    neden: String,
    hata: Option<Hata>,
    /// yedek model devraldı
    yedek: bool,
    bitti: bool,
}

impl Akis {
    /// Yeni gelen yazıyı döndürür
    fn ye(&mut self, b: &[u8], anahtar: &str) -> bool {
        self.artan.extend_from_slice(b);
        let mut degisti = false;
        while let Some(i) = self.artan.iter().position(|&x| x == b'\n') {
            let satir: Vec<u8> = self.artan.drain(..=i).collect();
            let Ok(s) = std::str::from_utf8(&satir) else { continue };
            let Some(v) = s.trim().strip_prefix("data:").and_then(|d| serde_json::from_str::<Value>(d.trim()).ok()) else { continue };
            match v["type"].as_str() {
                Some("message_start") => {
                    self.model = v["message"]["model"].as_str().unwrap_or("").into();
                    self.kullanim = v["message"]["usage"].clone();
                }
                // yedek model ilk modelin yazdığını silmez, kaldığı yerden sürdürür (platform.claude.com, server-side-fallback/responses)
                Some("content_block_start") if v["content_block"]["type"] == "fallback" => {
                    self.yedek = true;
                    if let Some(m) = v["content_block"]["to"]["model"].as_str() {
                        self.model = m.into();
                    }
                }
                Some("content_block_delta") if v["delta"]["type"] == "text_delta" => {
                    self.metin.push_str(v["delta"]["text"].as_str().unwrap_or(""));
                    degisti = true;
                }
                Some("message_delta") => {
                    if let Some(n) = v["delta"]["stop_reason"].as_str() {
                        self.neden = n.into();
                    }
                    // sayılar birikimlidir: son bildirilen geçerlidir
                    if let (Some(yeni), Some(k)) = (v["usage"].as_object(), self.kullanim.as_object_mut()) {
                        k.extend(yeni.clone());
                    } else if v["usage"].is_object() {
                        self.kullanim = v["usage"].clone();
                    }
                }
                Some("message_stop") => self.bitti = true,
                Some("error") => self.hata = Some(cozumle(0, s.trim().trim_start_matches("data:").trim().as_bytes(), anahtar)),
                _ => {}
            }
        }
        degisti
    }
}

fn gun() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// Yıl ve ay (UTC): "2026-12"
fn ay(sn: u64) -> String {
    let g = (sn / 86400) as i64 + 719_468;
    let c = g.div_euclid(146_097);
    let d = g.rem_euclid(146_097);
    let y = (d - d / 1460 + d / 36_524 - d / 146_096) / 365;
    let gy = d - (365 * y + y / 4 - y / 100);
    let m = (5 * gy + 2) / 153;
    let ay = if m < 10 { m + 3 } else { m - 9 };
    format!("{}-{:02}", y + c * 400 + i64::from(ay <= 2), ay)
}

/// Dersin kendisi söyler: yalnız yetişkin oynatıcısındaki, serbest soruya açık ders sorabilir
pub fn sorabilir(ders: &str) -> bool {
    let d: Value = serde_json::from_str(ders).unwrap_or(Value::Null);
    let k = &d["kitle"];
    k["id"] == "yetiskin" && k["oynatici"] == "yetiskin" && k["serbest_soru"] == true
}

impl Claude {
    pub fn new(veri: PathBuf, adres: String, dosya: Option<PathBuf>) -> Self {
        Claude { kok: veri.join("claude"), kasa: Kasa { dosya, yer: &CLAUDE }, adres, bellek: Mutex::new(None), kalem: Mutex::new(()), nesil: AtomicU64::new(0), sayac: AtomicU64::new(0) }
    }

    /// Ders hazırlamak da bu anahtarla yürür (hazirla.rs); çekirdeğin dışına çıkmaz.
    pub(crate) fn anahtar(&self) -> Result<String, Hata> {
        let mut b = kilitle(&self.bellek);
        if b.is_none() {
            *b = Some(self.kasa.oku().or_else(|h| hata("saklama", h))?);
        }
        b.clone().flatten().map_or_else(|| hata("yok", "anahtar bağlı değil"), Ok)
    }

    pub fn bagli(&self) -> Result<bool, Hata> {
        match self.anahtar() {
            Ok(_) => Ok(true),
            Err(h) if h.tur == "yok" => Ok(false),
            Err(h) => Err(h),
        }
    }

    pub(crate) fn adres(&self) -> &str {
        &self.adres
    }

    /// Anahtar bu modeli açabiliyor mu? Ücretsiz sorulur; ders hazırlamaya para harcanmadan önce bakılır.
    pub(crate) fn model_var(&self, a: &str, model: &str) -> Result<(), Hata> {
        let c = gonder(Istek { adres: &format!("{}/v1/models/{model}", self.adres), anahtar: None, basliklar: &[("x-api-key", a), ("anthropic-version", SURUM)], govde: None, saniye: 20 }).or_else(|h| hata("ag", h.0))?;
        if c.durum == 200 {
            return Ok(());
        }
        let h = cozumle(c.durum, &c.govde, a);
        if h.tur == "anahtar" {
            *kilitle(&self.bellek) = None;
        }
        Err(Hata { tur: if h.tur == "istek" { "sunucu" } else { h.tur }, soz: h.soz })
    }

    /// Anahtar önce sorulur (model listesi, ücretsiz), sonra saklanır.
    pub fn bagla(&self, a: &str) -> Result<(), Hata> {
        let a = a.trim();
        if !gecerli(a) || !a.starts_with("sk-ant-") {
            return hata("anahtar", "bu bir Claude API anahtarına benzemiyor");
        }
        let c = gonder(Istek { adres: &format!("{}/v1/models?limit=1", self.adres), anahtar: None, basliklar: &[("x-api-key", a), ("anthropic-version", SURUM)], govde: None, saniye: 20 }).or_else(|h| hata("ag", h.0))?;
        if c.durum != 200 {
            return Err(cozumle(c.durum, &c.govde, a));
        }
        self.kasa.yaz(a).or_else(|h| hata("saklama", h))?;
        *kilitle(&self.bellek) = Some(Some(a.into()));
        Ok(())
    }

    pub fn kes(&self) -> Result<(), Hata> {
        self.dur();
        self.kasa.sil().or_else(|h| hata("saklama", h))?;
        *kilitle(&self.bellek) = Some(None);
        Ok(())
    }

    /// Süren cevap varsa kesilir; gelen kadarının parası yazılır
    pub fn dur(&self) {
        self.nesil.fetch_add(1, Ordering::SeqCst);
    }

    fn ayar(&self) -> Ayar {
        fs::read_to_string(self.kok.join("ayar.json")).ok().and_then(|t| serde_json::from_str::<Ayar>(&t).ok()).filter(|a| MODELLER.contains(&a.model.as_str()) && a.sinir > 0.0).unwrap_or_default()
    }

    pub fn ayarla(&self, a: Ayar) -> Result<Ozet, Hata> {
        if !MODELLER.contains(&a.model.as_str()) || !(1.0..=500.0).contains(&a.sinir) {
            return hata("istek", "ayar geçersiz");
        }
        fs::create_dir_all(&self.kok).and_then(|_| guvenli_yaz(&self.kok.join("ayar.json"), serde_json::to_string(&a).unwrap_or_default().as_bytes())).or_else(|_| hata("saklama", DISK))?;
        Ok(self.ozet())
    }

    /// Bu ayın harcaması ve soru sayısı, kendi kaydımızdan. Aynı anahtar başka yerde de kullanılıyorsa orası sayılmaz.
    /// Her sorunun iki satırı vardır: gitmeden "ayrildi" (en kötü bedel), bitince "dolar". İkincisi yoksa ilki sayılır.
    fn bu_ay(&self) -> (f64, u64) {
        let b = ay(gun());
        let mut sorular: BTreeMap<String, (bool, f64)> = BTreeMap::new();
        for (i, l) in fs::read_to_string(self.kok.join("harcama.jsonl")).unwrap_or_default().lines().enumerate() {
            let Ok(v) = serde_json::from_str::<Value>(l) else { continue };
            let no = v["no"].as_str().map_or_else(|| format!("satir-{i}"), str::to_string);
            if v["gitmedi"] == true {
                sorular.remove(&no);
            } else if let Some(d) = v["dolar"].as_f64().or(v["ayrildi"].as_f64()) {
                sorular.insert(no, (v["ay"] == b.as_str(), d));
            }
        }
        sorular.values().filter(|s| s.0).fold((0.0, 0), |(t, n), s| (t + s.1, n + 1))
    }

    pub fn ozet(&self) -> Ozet {
        let (bu_ay, soru) = self.bu_ay();
        let fiyat = MODELLER.iter().map(|&m| (m, fiyat(m))).map(|(m, (g, y, o, c))| (m, [g, y, o, c])).collect();
        Ozet { bu_ay, soru, ayar: self.ayar(), fiyat }
    }

    /// Harcama defterine bir satır; diske indiği görülmeden dönmez.
    fn deftere(&self, mut v: Value) -> std::io::Result<()> {
        let t = gun();
        v["t"] = json!(t);
        v["ay"] = json!(ay(t));
        fs::create_dir_all(&self.kok)?;
        let mut d = fs::OpenOptions::new().create(true).append(true).open(self.kok.join("harcama.jsonl"))?;
        writeln!(d, "{v}")?;
        d.sync_data()
    }

    /// Sorunun gerçek tutarını deftere yazar. Yazılamazsa ayrılan en kötü bedel durur; harcama az görünmez.
    fn kapat(&self, no: &str, id: &str, secili: &str, akis: &Akis, durum: u16, gitmedi: bool) {
        let _k = kilitle(&self.kalem);
        // cevap hiç başlamadıysa para da alınmaz: istek gitmedi (internet yok) ya da sunucu geri çevirdi.
        // Geri çevirme akışın içinde de gelir: 200 ile açılan akışın ilk olayı hata olur. İstek gitti ama cevabı bilinmiyorsa ayrılan bedel durur
        let cevrildi = if durum == 0 { gitmedi } else { durum != 200 || (akis.hata.is_some() && !akis.kullanim.is_object()) };
        if cevrildi {
            let _ = self.deftere(json!({ "no": no, "gitmedi": true }));
            return;
        }
        let (u, tam) = (&akis.kullanim, !akis.neden.is_empty());
        // ne okunduğu bilinmiyorsa ya da yedek model yarıda kesildiyse ayrılan bedel sayılır
        if !u.is_object() || (akis.yedek && !tam) {
            return;
        }
        let model = if akis.model.is_empty() { secili } else { &akis.model };
        let mut s = u.clone();
        if !tam {
            // kesilen cevapta düşünmenin jetonu bildirilmemiştir: çıktı en uzun hâliyle sayılır
            s["output_tokens"] = json!(EN_COK_CIKTI);
        }
        let _ = self.deftere(json!({ "no": no, "ders": id, "model": model, "girdi": s["input_tokens"], "yazma": s["cache_creation_input_tokens"], "okuma": s["cache_read_input_tokens"], "cikti": s["output_tokens"], "kesildi": !tam, "dolar": (tutar(model, &s) * 1e6).round() / 1e6 }));
    }

    /// `sabit`: kurallar ve dersin kartı; değişmediği için önbellekten okunur. `ders`: dersin kendi metni (kimin için olduğuna burada bakılır).
    /// `bicim`: varsa cevap bu JSON biçiminde istenir (yazılan cevabın değerlendirilmesi).
    pub fn sor(&self, id: &str, ders: &str, sabit: &str, sozler: &[Soz], bicim: Option<Value>, mut gelen: impl FnMut(&str)) -> Result<String, Hata> {
        if !sorabilir(ders) {
            return hata("yas", "bu ders soru kutusuna açık değil");
        }
        let uzun = sozler.iter().any(|s| s.content.len() > EN_COK_SOZ || !["user", "assistant"].contains(&s.role.as_str()));
        if sozler.is_empty() || sozler.len() > 20 || sozler[0].role != "user" || uzun || sabit.len() > EN_COK_SABIT || sozler.iter().any(|s| s.content.trim().is_empty()) {
            return hata("istek", "soru çok uzun ya da boş");
        }
        let a = self.anahtar()?;
        let ayar = self.ayar();
        // en kötü bedel: önbellek boş, girdi iki kez okundu (geri çevrilen deneme ve yedek model), cevap sonuna kadar uzun. Türkçe metinde jeton başına en az 1,6 bayt sayılır
        let girdi = (sabit.len() + sozler.iter().map(|s| s.content.len()).sum::<usize>()) as f64 / 1.6;
        let (_, y, _, c) = fiyat(&ayar.model);
        let en_kotu = ABD * (2.0 * girdi * y + EN_COK_CIKTI as f64 * c) / 1e6;
        let no = format!("{}-{}-{}", gun(), std::process::id(), self.sayac.fetch_add(1, Ordering::SeqCst));
        {
            // sınıra bakmak ile yer ayırmak tek iştir: iki soru birden sorulunca da aşılmaz
            let _k = kilitle(&self.kalem);
            if self.bu_ay().0 + en_kotu > ayar.sinir {
                return hata("sinir", ayar.sinir);
            }
            self.deftere(json!({ "no": no, "ders": id, "model": ayar.model, "ayrildi": en_kotu })).or_else(|_| hata("saklama", DISK))?;
        }
        let mut cikti = json!({ "effort": "medium" });
        if let Some(b) = &bicim {
            cikti["format"] = json!({ "type": "json_schema", "schema": b });
        }
        let mut g = json!({
            "model": ayar.model, "max_tokens": EN_COK_CIKTI, "stream": true, "thinking": { "type": "adaptive" }, "output_config": cikti, "fallbacks": "default",
            "messages": sozler.iter().map(|s| json!({ "role": s.role, "content": s.content })).collect::<Vec<_>>(),
        });
        if !sabit.trim().is_empty() {
            g["system"] = json!([{ "type": "text", "text": sabit, "cache_control": { "type": "ephemeral" } }]);
        }
        let nesil = self.nesil.load(Ordering::SeqCst);
        let kesildi = || self.nesil.load(Ordering::SeqCst) != nesil;
        let (mut akis, mut ham, mut durum_kodu) = (Akis::default(), Vec::new(), 0);
        let istek = AkanIstek { adres: &format!("{}/v1/messages", self.adres), basliklar: &[("x-api-key", &a), ("anthropic-version", SURUM), ("anthropic-beta", YEDEK)], govde: g.to_string(), bosluk: 90, saniye: 240 };
        let sonuc = akit(istek, |durum, b| {
            durum_kodu = durum;
            if durum != 200 {
                ham.extend_from_slice(b);
                return ham.len() < 100_000;
            }
            if akis.ye(b, &a) {
                gelen(&akis.metin);
            }
            !kesildi()
        });
        self.kapat(&no, id, &ayar.model, &akis, durum_kodu, matches!(&sonuc, Err(h) if h.1));
        let durum = match sonuc {
            Ok(d) => d,
            Err(h) => return if kesildi() { hata("kesildi", "") } else { hata("ag", h.0) },
        };
        if durum != 200 {
            let h = cozumle(durum, &ham, &a);
            if h.tur == "anahtar" {
                // iptal edilmiş anahtar: ekran yeniden bağlamayı önerir, kasadaki silinmez
                *kilitle(&self.bellek) = None;
            }
            return Err(h);
        }
        if let Some(h) = akis.hata {
            return Err(h);
        }
        if kesildi() {
            return hata("kesildi", "");
        }
        match akis.neden.as_str() {
            "refusal" => hata("ret", ""),
            "schema_enforcement_failed" => hata("sunucu", "biçim tutmadı"),
            _ if !akis.bitti || akis.metin.trim().is_empty() => hata("sunucu", "cevap yarım kaldı"),
            "max_tokens" if bicim.is_none() => Ok(akis.metin + "\n(Cevap uzadığı için burada kesildi.)"),
            _ => Ok(akis.metin),
        }
    }
}

#[cfg(test)]
mod sinama {
    use super::*;
    use crate::ses::sinama::sunucu;

    const AKAN: &str = "event: message_start\ndata: {\"type\":\"message_start\",\"message\":{\"model\":\"claude-sonnet-5-6\",\"usage\":{\"input_tokens\":40,\"cache_creation_input_tokens\":23000,\"cache_read_input_tokens\":0,\"output_tokens\":1}}}\n\nevent: ping\ndata: {\"type\": \"ping\"}\n\ndata: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"thinking\",\"thinking\":\"\"}}\n\ndata: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"thinking_delta\",\"thinking\":\"gizli\"}}\n\ndata: {\"type\":\"content_block_delta\",\"index\":1,\"delta\":{\"type\":\"text_delta\",\"text\":\"Döşeme şöyle \"}}\n\ndata: {\"type\":\"content_block_delta\",\"index\":1,\"delta\":{\"type\":\"text_delta\",\"text\":\"denenir [k12].\"}}\n\ndata: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"end_turn\"},\"usage\":{\"output_tokens\":850}}\n\ndata: {\"type\":\"message_stop\"}\n\n";

    #[test]
    fn akan_cevap_her_yerinden_bolunse_de_ayni_okunur() {
        for boy in [1, 2, 3, 7, 64, 100_000] {
            let mut a = Akis::default();
            for p in AKAN.as_bytes().chunks(boy) {
                a.ye(p, "x");
            }
            assert_eq!(a.metin, "Döşeme şöyle denenir [k12].", "{boy}");
            assert!(a.bitti && a.neden == "end_turn" && a.hata.is_none());
            assert_eq!(a.kullanim["output_tokens"], 850);
            // 40×2 + 23.000×2,5 + 850×10, milyonda
            assert!((tutar("claude-sonnet-5-6", &a.kullanim) - 0.06608).abs() < 1e-9);
        }
    }

    #[test]
    fn yedek_model_kaldigi_yerden_surdurur_ve_iki_deneme_de_sayilir() {
        let mut a = Akis::default();
        a.ye("data: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"Yarım kalan \"}}\ndata: {\"type\":\"content_block_start\",\"content_block\":{\"type\":\"fallback\",\"from\":{\"model\":\"claude-sonnet-5-6\"},\"to\":{\"model\":\"claude-sonnet-5\"}}}\ndata: {\"type\":\"content_block_delta\",\"delta\":{\"type\":\"text_delta\",\"text\":\"söz bitti.\"}}\n".as_bytes(), "x");
        assert_eq!((a.metin.as_str(), a.model.as_str(), a.yedek), ("Yarım kalan söz bitti.", "claude-sonnet-5", true));
        let u = json!({ "input_tokens": 1, "output_tokens": 1, "iterations": [{ "model": "claude-sonnet-5-6", "input_tokens": 1_000_000, "output_tokens": 0 }, { "model": "bilinmeyen", "input_tokens": 0, "output_tokens": 1_000_000 }] });
        assert!((tutar("claude-sonnet-5-6", &u) - 27.0).abs() < 1e-9);
        // yalnız ABD'de işlenen istek 1,1 katı tutar
        let mut u = u;
        u["inference_geo"] = json!("us");
        assert!((tutar("claude-sonnet-5-6", &u) - 29.7).abs() < 1e-9);
    }

    #[test]
    fn hatalar_turunden_taninir_anahtar_soze_gecmez() {
        let g = |t: &str| format!("{{\"type\":\"error\",\"error\":{{\"type\":\"{t}\",\"message\":\"bad key sk-ant-gizli\"}}}}");
        for (d, t, b) in [(401, "authentication_error", "anahtar"), (402, "billing_error", "kredi"), (403, "permission_error", "izin"), (404, "not_found_error", "model"), (429, "rate_limit_error", "cok"), (529, "overloaded_error", "mesgul"), (0, "overloaded_error", "mesgul"), (500, "api_error", "sunucu"), (400, "invalid_request_error", "istek")] {
            let h = cozumle(d, g(t).as_bytes(), "sk-ant-gizli");
            assert_eq!(h.tur, b, "{t}");
            assert!(!h.soz.contains("gizli"));
        }
        assert_eq!(cozumle(502, b"<html>", "x").tur, "sunucu");
        // belgede yazan ayrımlar: hepsi 400 ya da 429 gelir, nedeni ayrıdır
        for (d, t, m, k, b) in [
            (400, "invalid_request_error", "You have reached your specified workspace API usage limits. You will regain access on 2027-01-01.", "", "kota"),
            (429, "rate_limit_error", "You have reached your API usage limits: …", "enforced_spend_limit_reached", "kota"),
            (429, "rate_limit_error", "…", "ramp_limit_exceeded", "cok"),
            (400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API.", "", "kredi"),
            (400, "invalid_request_error", "This API key is not scoped to a workspace, so this request must include…", "", "alan"),
            (400, "invalid_request_error", "In order to access this model, your organization or workspace must have data retention enabled.", "", "saklamasiz"),
            (400, "invalid_request_error", "This organization has been disabled.", "", "anahtar"),
        ] {
            let v = json!({ "type": "error", "error": { "type": t, "message": m, "details": { "error_code": k } } }).to_string();
            assert_eq!(cozumle(d, v.as_bytes(), "x").tur, b, "{m}");
        }
    }

    #[test]
    fn yalniz_yetiskinin_dersi_sorabilir() {
        let d = |id: &str, o: &str, s: bool| json!({ "kitle": { "id": id, "oynatici": o, "serbest_soru": s } }).to_string();
        assert!(sorabilir(&d("yetiskin", "yetiskin", true)));
        for x in [d("yetiskin", "yetiskin", false), d("14-17", "yetiskin", true), d("10-13", "cocuk", true), d("yetiskin", "cocuk", true), "{}".into(), "bozuk".into()] {
            assert!(!sorabilir(&x), "{x}");
        }
    }

    #[test]
    fn ay_dogru_bulunur() {
        for (sn, a) in [(0, "1970-01"), (1_798_329_600, "2026-12"), (1_798_761_599, "2026-12"), (1_798_761_600, "2027-01"), (1_835_395_200, "2028-02")] {
            assert_eq!(ay(sn), a);
        }
    }

    const YETISKIN: &str = r#"{"kitle":{"id":"yetiskin","oynatici":"yetiskin","serbest_soru":true}}"#;

    fn kur(ad: &str, adres: String) -> Claude {
        let k = std::env::temp_dir().join(format!("tmh-claude-{ad}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&k);
        fs::create_dir_all(&k).unwrap();
        fs::write(k.join("anahtar"), "sk-ant-sinama-0123456789").unwrap();
        Claude::new(k.clone(), adres, Some(k.join("anahtar")))
    }

    #[test]
    fn soru_gider_cevap_akar_harcama_yazilir() {
        let (adres, k) = sunucu(|_| (200, "text/event-stream", AKAN.as_bytes().to_vec(), String::new()));
        let (c, mut parca) = (kur("sor", adres), Vec::new());
        let r = c.sor("d", YETISKIN, "KURAL VE KART", &[Soz { role: "user".into(), content: "Soru?".into() }], None, |t| parca.push(t.to_string()));
        assert_eq!(r.ok().unwrap(), "Döşeme şöyle denenir [k12].");
        assert!(!parca.is_empty() && parca.iter().all(|p| !p.contains("gizli")));
        let i = k.lock().unwrap()[0].clone();
        let bas = i.split("\r\n\r\n").next().unwrap().to_lowercase();
        assert!(bas.starts_with("post /v1/messages ") && bas.contains("x-api-key: sk-ant-sinama-0123456789") && bas.contains("anthropic-version: 2026-10-21") && bas.contains("server-side-fallback-2026-07-01"), "{bas}");
        let g: Value = serde_json::from_str(i.split("\r\n\r\n").nth(1).unwrap()).unwrap();
        assert!(g["system"][0]["text"] == "KURAL VE KART" && g["system"][0]["cache_control"]["type"] == "ephemeral" && g["messages"][0]["content"] == "Soru?" && g["stream"] == true && g.get("tools").is_none());
        let o = c.ozet();
        assert!((o.bu_ay - 0.06608).abs() < 1e-9 && o.soru == 1);
    }

    #[test]
    fn yarida_kalan_soru_da_sayilir() {
        let s = || [Soz { role: "user".into(), content: "Soru?".into() }];
        // cevap başladı, son sayı gelmeden bağlantı düştü: girdi bilinir, çıktı en uzun hâliyle sayılır
        let yarim = AKAN.split("data: {\"type\":\"message_delta\"").next().unwrap().to_string();
        let (adres, _) = sunucu(move |_| (200, "text/event-stream", yarim.as_bytes().to_vec(), String::new()));
        let c = kur("yarim", adres);
        assert_eq!(c.sor("d", YETISKIN, "kart", &s(), None, |_| ()).err().unwrap().tur, "sunucu");
        assert!((c.ozet().bu_ay - (40.0 * 2.0 + 23000.0 * 2.5 + 6000.0 * 10.0) / 1e6).abs() < 1e-9 && c.ozet().soru == 1);
        // uygulama cevap sürerken kapandı: yalnız ayrılan satır durur, en kötü bedel sayılır
        c.deftere(json!({ "no": "eski", "ayrildi": 0.2 })).unwrap();
        assert!(c.ozet().soru == 2 && c.ozet().bu_ay > 0.3);
        // hiç gitmeyen ve sunucunun geri çevirdiği soru sayılmaz; geri çevirme akışın ilk olayı olarak da gelebilir
        const YOGUN: &str = r#"{"type":"error","error":{"type":"overloaded_error","message":"x"}}"#;
        let (adres, _) = sunucu(|_| (529, "application/json", YOGUN.as_bytes().to_vec(), String::new()));
        let (akista, _) = sunucu(|_| (200, "text/event-stream", format!("event: error\ndata: {YOGUN}\n\n").into_bytes(), String::new()));
        for (a, tur) in [(adres, "mesgul"), (akista, "mesgul"), ("http://127.0.0.1:9".to_string(), "ag")] {
            let c = kur("gitmedi", a);
            assert_eq!(c.sor("d", YETISKIN, "kart", &s(), None, |_| ()).err().unwrap().tur, tur);
            assert!(c.ozet().bu_ay == 0.0 && c.ozet().soru == 0, "{tur}");
        }
        // istek vardı, cevabın başı gelmeden bağlantı düştü: ne olduğu bilinmez, ayrılan bedel durur
        let kapi = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let a = format!("http://{}", kapi.local_addr().unwrap());
        std::thread::spawn(move || {
            for b in kapi.incoming().take(4) {
                let _ = std::io::Read::read(&mut b.unwrap(), &mut [0u8; 4096]);
            }
        });
        let c = kur("dustu", a);
        assert_eq!(c.sor("d", YETISKIN, "kart", &s(), None, |_| ()).err().unwrap().tur, "ag");
        assert!(c.ozet().bu_ay > 0.0 && c.ozet().soru == 1);
    }

    #[test]
    fn yonlendirme_izlenmez_anahtar_baska_yere_gitmez() {
        let (baska, bk) = sunucu(|_| (200, "text/event-stream", AKAN.as_bytes().to_vec(), String::new()));
        let (adres, _) = sunucu(move |_| (307, "text/plain", vec![], format!("Location: {baska}/cal\r\n")));
        let c = kur("yon", adres);
        assert!(c.sor("d", YETISKIN, "", &[Soz { role: "user".into(), content: "Soru?".into() }], None, |_| ()).is_err());
        assert!(c.bagla("sk-ant-sinama-0123456789").is_err());
        assert!(bk.lock().unwrap().is_empty(), "ikinci sunucuya hiç gidilmedi");
    }

    #[test]
    fn sinira_gelince_soru_gonderilmez() {
        let (c, ders) = (kur("sinir", "http://127.0.0.1:9".into()), YETISKIN);
        let s = || vec![Soz { role: "user".into(), content: "Soru?".into() }];
        c.ayarla(Ayar { model: MODELLER[0].into(), sinir: 1.0 }).ok().unwrap();
        c.deftere(json!({ "dolar": 0.96 })).unwrap();
        assert_eq!(c.sor("x", ders, "kart", &s(), None, |_| ()).err().unwrap().tur, "sinir");
        c.ayarla(Ayar { model: MODELLER[0].into(), sinir: 5.0 }).ok().unwrap();
        // sınır yeter; adres kapalı olduğu için ağ hatası gelir, demek ki istek çıkmaya çalıştı
        assert_eq!(c.sor("x", ders, "kart", &s(), None, |_| ()).err().unwrap().tur, "ag");
        assert!((c.ozet().bu_ay - 0.96).abs() < 1e-9);
        assert_eq!(c.sor("x", "{}", "kart", &s(), None, |_| ()).err().unwrap().tur, "yas");
        assert!(c.ayarla(Ayar { model: "gpt".into(), sinir: 5.0 }).is_err() && c.ayarla(Ayar { model: MODELLER[1].into(), sinir: 0.0 }).is_err());
    }
}
