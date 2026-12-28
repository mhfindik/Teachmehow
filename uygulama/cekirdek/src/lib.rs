//! Teachmehow'un çekirdeği: pencere, menü, kayıtların diske yazılması, sonradan eklenen dersler (imzalı dosya: imza.rs).
//! Ekranın kendisi HTML'dir (../ekran ve oynatıcılar). Çekirdek kendiliğinden ağa çıkmaz. Dışarıya dört şey gidebilir:
//! öğrenenin bastığı kaynak bağlantısı kendi tarayıcısında açılır; kullanıcı ElevenLabs anahtarını bağladıysa
//! okunacak yazı seslendirilmek üzere oraya, Claude anahtarını bağladıysa yetişkin dersinde yazdığı soru Claude'a gönderilir (ses.rs, claude.rs);
//! kişi tutarını onaylayıp ders hazırlattıysa o dersin istekleri, yazdığı sınıra kadar (hazirla.rs, kapi.rs).
mod ag;
mod anahtar;
mod claude;
mod depo;
mod hazirla;
mod imza;
mod kapi;
mod ses;
#[cfg(feature = "sina")]
mod sina;

use claude::{Claude, Soz};
use depo::{ad_gecerli, Bakilan, Depo, Sonuc};
use hazirla::{komut::*, Hazirla};
use imza::{red, Anahtarlik, Red};
use serde_json::Value;
use ses::{Hata, Hesap, Konusan, Ozet, Ses};
use std::{borrow::Cow, collections::BTreeMap, sync::atomic::Ordering, time::Duration};
use tauri::{
    ipc::{Channel, Invoke, InvokeBody, Request, Response}, utils::config::BackgroundThrottlingPolicy, webview::NewWindowResponse, AppHandle, Manager, RunEvent, State, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_window_state::StateFlags;

const PENCERE: &str = "ana";

// ---- ekranın çekirdekten isteyebildikleri; başka izni yoktur (capabilities/ana.json)

#[tauri::command(async)]
fn kayitlar(d: State<'_, Depo>) -> BTreeMap<String, String> {
    d.kayitlar()
}

#[tauri::command(async)]
fn kayit_yaz(d: State<'_, Depo>, ad: String, veri: Option<String>) -> Sonuc<()> {
    d.kayit_yaz(&ad, veri.as_deref())
}

#[tauri::command(async)]
fn dersler(d: State<'_, Depo>) -> Vec<Value> {
    d.dersler()
}

#[tauri::command(async)]
fn ders_oku(d: State<'_, Depo>, id: String) -> Result<String, Red> {
    d.ders_oku(&id)
}

/// Ders dosyasının kendisi, ham bayt olarak gelir. Bayt taşıyamayan köprü onu sayı dizisi yapar.
fn bayt<'a>(istek: &'a Request<'_>) -> Result<Cow<'a, [u8]>, Red> {
    match istek.body() {
        InvokeBody::Raw(b) => Ok(Cow::Borrowed(b)),
        InvokeBody::Json(Value::Array(l)) => match l.iter().map(|n| n.as_u64().and_then(|n| u8::try_from(n).ok())).collect() {
            Some(b) => Ok(Cow::Owned(b)),
            None => red("degil", "bayt dizisi değil"),
        },
        _ => red("degil", "dosya gelmedi"),
    }
}

/// Eklemeden önce: imzaya bakar, künyeyi ve dersi gösterilmek üzere verir. Diske hiçbir şey yazmaz.
#[tauri::command(async)]
fn ders_bak(d: State<'_, Depo>, istek: Request<'_>) -> Result<Bakilan, Red> {
    d.ders_bak(&bayt(&istek)?)
}

#[tauri::command(async)]
fn ders_ekle(d: State<'_, Depo>, istek: Request<'_>) -> Result<Value, Red> {
    d.ders_ekle(&bayt(&istek)?)
}

#[tauri::command(async)]
fn ders_kaldir(d: State<'_, Depo>, id: String) -> Sonuc<()> {
    d.ders_kaldir(&id)
}

// ---- seslendirme: anahtar ekrana hiç dönmez, ekran yalnız bağlı olup olmadığını bilir

/// Ağ işi ayrı iş parçacığında yürür, pencere donmaz.
async fn seste<T: Send + 'static>(app: AppHandle, is: impl FnOnce(&Ses) -> Result<T, Hata> + Send + 'static) -> Result<T, Hata> {
    tauri::async_runtime::spawn_blocking(move || is(&app.state::<Ses>())).await.unwrap_or_else(|h| Err(Hata { tur: "sunucu", soz: h.to_string() }))
}

#[tauri::command]
async fn ses_bagli(app: AppHandle) -> Result<bool, Hata> {
    seste(app, |s| s.bagli()).await
}

#[tauri::command]
async fn ses_bagla(app: AppHandle, anahtar: String) -> Result<(), Hata> {
    seste(app, move |s| s.bagla(&anahtar)).await
}

#[tauri::command]
async fn ses_kes(app: AppHandle) -> Result<(), Hata> {
    seste(app, |s| s.kes()).await
}

#[tauri::command]
async fn ses_hesap(app: AppHandle) -> Result<Option<Hesap>, Hata> {
    seste(app, |s| s.hesap()).await
}

#[tauri::command]
async fn ses_listesi(app: AppHandle, kitaplik: bool, ara: String, sayfa: u32) -> Result<(Vec<Konusan>, bool), Hata> {
    seste(app, move |s| if kitaplik { s.kitaplik(&ara, sayfa) } else { s.sesler().map(|l| (l, false)) }).await
}

#[tauri::command]
async fn ses_ekle(app: AppHandle, sahip: String, id: String, ad: String) -> Result<String, Hata> {
    seste(app, move |s| s.ekle(&sahip, &id, &ad)).await
}

#[tauri::command]
async fn ses_ornek(app: AppHandle, url: String) -> Result<Response, Hata> {
    seste(app, move |s| s.ornek(&url)).await.map(Response::new)
}

#[tauri::command]
async fn ses_oku(app: AppHandle, ders: String, ses: String, model: String, metin: String, olan: bool) -> Result<Response, Hata> {
    seste(app, move |s| s.oku(&ders, &ses, &model, &metin, olan)).await.map(Response::new)
}

/// Dersi önceden seslendirirken: ses diske girer, ekrana gelmez.
#[tauri::command]
async fn ses_hazirla(app: AppHandle, ders: String, ses: String, model: String, metin: String) -> Result<(), Hata> {
    seste(app, move |s| s.hazirla(&ders, &ses, &model, &metin)).await
}

#[tauri::command]
async fn ses_hazir(app: AppHandle, ders: String, ses: String, model: String, metinler: Vec<String>, olan: bool) -> Result<Vec<bool>, Hata> {
    seste(app, move |s| Ok(s.hazir(&ders, &ses, &model, &metinler, olan))).await
}

#[tauri::command]
async fn ses_ozet(app: AppHandle) -> Result<Ozet, Hata> {
    seste(app, |s| Ok(s.ozet())).await
}

#[tauri::command]
async fn ses_sil(app: AppHandle) -> Result<(), Hata> {
    seste(app, |s| s.sil()).await
}

// ---- derste yazarak sormak: anahtar ekrana hiç dönmez

async fn claudede<T: Send + 'static>(app: AppHandle, is: impl FnOnce(&Claude) -> Result<T, Hata> + Send + 'static) -> Result<T, Hata> {
    tauri::async_runtime::spawn_blocking(move || is(&app.state::<Claude>())).await.unwrap_or_else(|h| Err(Hata { tur: "sunucu", soz: h.to_string() }))
}

#[tauri::command]
async fn claude_bagli(app: AppHandle) -> Result<bool, Hata> {
    claudede(app, |c| c.bagli()).await
}

#[tauri::command]
async fn claude_bagla(app: AppHandle, anahtar: String) -> Result<(), Hata> {
    claudede(app, move |c| c.bagla(&anahtar)).await
}

/// Hazırlanan ders de bu anahtarla yürür: önce o durur, sonra anahtar silinir.
#[tauri::command]
async fn claude_kes(app: AppHandle) -> Result<(), Hata> {
    let a = app.clone();
    claudede(app, move |c| {
        let h = a.state::<Hazirla>();
        h.baskasi_hazirliyor()?;
        h.anahtar_kalkiyor();
        let r = c.kes();
        // tam o arada, eski anahtarla başlamış olan da
        h.anahtar_kalkiyor();
        r
    })
    .await
}

#[tauri::command]
async fn claude_ozet(app: AppHandle) -> Result<claude::Ozet, Hata> {
    claudede(app, |c| Ok(c.ozet())).await
}

#[tauri::command]
async fn claude_ayarla(app: AppHandle, ayar: claude::Ayar) -> Result<claude::Ozet, Hata> {
    claudede(app, move |c| c.ayarla(ayar)).await
}

/// Ders kapanınca: süren cevap kesilir.
#[tauri::command]
fn claude_dur(c: State<'_, Claude>) {
    c.dur()
}

/// Dersin kendi metni: sonradan eklendiyse imzası doğrulanmış dosyadan, uygulamayla geldiyse uygulamanın içinden. Kimin için olduğuna burada bakılır, ekranın sözüne değil.
fn dersin_metni(app: &AppHandle, id: &str) -> String {
    if !ad_gecerli(id) {
        return String::new();
    }
    app.state::<Depo>().ders_oku(id).ok().or_else(|| app.asset_resolver().get(format!("dersler/{id}.json")).and_then(|d| String::from_utf8(d.bytes).ok())).unwrap_or_default()
}

/// `kanal`: cevap geldikçe o ana kadarki bütün yazı.
#[tauri::command]
async fn claude_sor(app: AppHandle, ders: String, sabit: String, sozler: Vec<Soz>, bicim: Option<Value>, kanal: Channel<String>) -> Result<String, Hata> {
    let metin = dersin_metni(&app, &ders);
    claudede(app, move |c| {
        c.sor(&ders, &metin, &sabit, &sozler, bicim, |t| {
            let _ = kanal.send(t.into());
        })
    })
    .await
}

/// Yazının büyüklüğü: tarayıcıdaki sayfa yakınlaştırmasıyla aynıdır, dersin yerleşimi kendini uydurur.
#[tauri::command]
fn yakinlik(w: WebviewWindow, oran: f64) -> Sonuc<()> {
    if !(0.5..=2.5).contains(&oran) {
        return Err("oran geçersiz".into());
    }
    w.set_zoom(oran).map_err(|h| h.to_string())
}

/// Ekran çizilince çağrılır: pencere boş beyaz görünüp sonra dolmasın.
#[tauri::command]
fn goster(w: WebviewWindow) {
    #[cfg(feature = "sina")]
    if sina::gizli() {
        return;
    }
    let _ = w.show();
    let _ = w.set_focus();
}

// ---- bağlantılar: pencerede yalnız uygulamanın kendi sayfaları açılır; sayfa kendi kendine başka adrese gidemez, yeni pencere açamaz.
// Kaynak bağlantısına basılınca ekran bunu ayrıca ister (kopru.js), adres kişinin kendi tarayıcısında açılır

fn bizim(u: &Url) -> bool {
    match u.scheme() {
        "tauri" => u.host_str() == Some("localhost"),
        "http" | "https" => u.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

#[tauri::command]
fn dis_ac(url: Url) -> Sonuc<()> {
    if url.scheme() != "https" || url.host_str().is_none() {
        return Err("yalnız https adresi açılır".into());
    }
    #[cfg(feature = "sina")]
    if sina::gizli() {
        sina::yaz(&format!("DIŞARIDA AÇILACAKTI {url}"));
        return Ok(());
    }
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|h| h.to_string())
}

#[cfg(target_os = "macos")]
fn menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::{
        menu::{AboutMetadataBuilder, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
        Emitter,
    };
    let oge = |id: &str, soz: &str, tus: &str| MenuItemBuilder::with_id(id, soz).accelerator(tus).build(app);
    let hakkinda = AboutMetadataBuilder::new()
        .name(Some("Teachmehow"))
        .short_version(Some(env!("CARGO_PKG_VERSION")))
        // Hakkında penceresinde yapım günü: "bende yok" denince hangi sürümün açık olduğu anlaşılsın
        .version(option_env!("TMH_YAPIM").or(Some("geliştirme")))
        .credits(Some("Dersleri Claude hazırlar ve denetler.\nYazı tipleri: Barlow, Grandstander, Lexend (SIL Open Font License 1.1)."))
        .build();
    let m = MenuBuilder::new(app)
        .items(&[
            &SubmenuBuilder::new(app, "Teachmehow")
                .about_with_text("Teachmehow Hakkında", Some(hakkinda))
                .separator()
                .item(&oge("claude", "Claude…", "Cmd+Shift+C")?)
                .item(&oge("ses", "Seslendirme…", "Cmd+,")?)
                .separator()
                .hide_with_text("Teachmehow’u Gizle")
                .hide_others_with_text("Diğerlerini Gizle")
                .show_all_with_text("Tümünü Göster")
                .separator()
                // hazır "Çık" ögesi sormadan kapatır (terminate:); ders hazırlanıyorsa önce sorulmalı
                .item(&oge("cik", "Teachmehow’dan Çık", "Cmd+Q")?)
                .build()?,
            &SubmenuBuilder::new(app, "Ders")
                .item(&oge("raf", "Derslerim", "Cmd+1")?)
                .item(&oge("iste", "Ders İste…", "Cmd+N")?)
                .item(&oge("dosya", "Ders Dosyası Ekle…", "Cmd+O")?)
                .separator()
                .close_window_with_text("Pencereyi Kapat")
                .build()?,
            &SubmenuBuilder::new(app, "Düzen")
                .undo_with_text("Geri Al")
                .redo_with_text("Yinele")
                .separator()
                .cut_with_text("Kes")
                .copy_with_text("Kopyala")
                .paste_with_text("Yapıştır")
                .select_all_with_text("Tümünü Seç")
                .build()?,
            &SubmenuBuilder::new(app, "Görüntü")
                .item(&oge("yakin", "Yazıyı Büyüt", "Cmd+=")?)
                .item(&oge("uzak", "Yazıyı Küçült", "Cmd+-")?)
                .item(&oge("gercek", "Gerçek Boyut", "Cmd+0")?)
                .separator()
                .fullscreen_with_text("Tam Ekrana Geç")
                .build()?,
            &SubmenuBuilder::new(app, "Pencere")
                .minimize_with_text("Simge Durumuna Küçült")
                .maximize_with_text("Büyüt")
                .build()?,
        ])
        .build()?;
    app.set_menu(m)?;
    app.on_menu_event(|app, olay| {
        if olay.id() == "cik" {
            if app.state::<Hazirla>().cikilir_mi() {
                app.exit(0);
            }
            return;
        }
        let _ = app.emit_to(PENCERE, "menu", olay.id().as_ref());
    });
    Ok(())
}

fn pencere(app: &tauri::App) -> tauri::Result<WebviewWindow> {
    let b = WebviewWindowBuilder::new(app, PENCERE, WebviewUrl::App("index.html".into()))
        .title("Teachmehow")
        .inner_size(1280.0, 832.0)
        .min_inner_size(420.0, 560.0)
        .center()
        .visible(false)
        // dosya bırakma ekranın kendi işidir (ders dosyası ekleme)
        .disable_drag_drop_handler()
        // pencere küçültülünce ya da örtülünce sistem sayfayı uyutur; dersi seslendirme yarıda kalırdı
        .background_throttling(BackgroundThrottlingPolicy::Disabled)
        .on_navigation(bizim)
        .on_new_window(|_, _| NewWindowResponse::Deny);
    #[cfg(target_os = "macos")]
    let b = b
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(tauri::LogicalPosition::new(20.0, 24.0));
    #[cfg(feature = "sina")]
    let b = b.incognito(sina::gizli());
    b.build()
}

pub fn baslat() {
    // Rust'ın kendi hatası programı durdurur: gözetimi ölen ders para harcamayı sürdürmesin. Sayfanın süreci ölürken sistemin attığı hata (NSException) buraya gelmez, wry onu yakalar
    let eski = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |p| {
        eski(p);
        std::process::abort()
    }));
    let b = tauri::Builder::default();
    #[cfg(feature = "sina")]
    let b = b.activate_ignoring_other_apps(!sina::gizli());
    // pencere, bırakıldığı yerde ve boyda açılır
    let b = b.plugin(
        tauri_plugin_window_state::Builder::new()
            .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN)
            // hazırlayan gizli pencerenin yeri tutulmaz
            .with_filter(|ad| ad == PENCERE)
            .build(),
    );
    let komutlar: Box<dyn Fn(Invoke) -> bool + Send + Sync> = Box::new(tauri::generate_handler![
            kayitlar,
            kayit_yaz,
            dersler,
            ders_oku,
            ders_bak,
            ders_ekle,
            ders_kaldir,
            yakinlik,
            goster,
            dis_ac,
            ses_bagli,
            ses_bagla,
            ses_kes,
            ses_hesap,
            ses_listesi,
            ses_ekle,
            ses_ornek,
            ses_oku,
            ses_hazir,
            ses_hazirla,
            ses_ozet,
            ses_sil,
            claude_bagli,
            claude_bagla,
            claude_kes,
            claude_ozet,
            claude_ayarla,
            claude_sor,
            claude_dur,
            hazirla_basla,
            hazirla_surdur,
            hazirla_durdur,
            hazirla_sil,
            hazirla_rafa,
            hazirla_kapat,
            hazirla_listesi,
            hazirla_sonuc,
            hazirla_cik,
            hazirla_kal,
            hazirlik_al,
            hazirlik_oku,
            hazirlik_yaz,
            hazirlik_istek,
            hazirlik_kes,
            hazirlik_kapat,
            hazirlik_durum,
            hazirlik_bitti,
            #[cfg(feature = "sina")]
            sina::sina_hazir,
            #[cfg(feature = "sina")]
            sina::sina_yaz,
            #[cfg(feature = "sina")]
            sina::sina_resim,
            #[cfg(feature = "sina")]
            sina::sina_goster,
            #[cfg(feature = "sina")]
            sina::sina_cik,
            #[cfg(feature = "sina")]
            sina::sina_kapat,
            #[cfg(feature = "sina")]
            sina::sina_surec
        ]);
    let uygulama = b
        .invoke_handler(move |i| {
            let (w, ad) = (i.message.webview_ref().label(), i.message.command());
            if cfg!(feature = "sina") && ad.starts_with("sina_") || hazirla::gecer(w, ad) {
                return komutlar(i);
            }
            i.resolver.reject(Hata { tur: "izin", soz: "bu pencere bunu isteyemez".into() });
            true
        })
        // verilince Tauri'nin kendi davranışı kalkar: ana pencere eskisi gibi yeniden yüklenir, ölen hazırlama sayfası yüklenmez
        .on_web_content_process_terminate(|w| {
            if w.label() == PENCERE {
                let _ = w.reload();
            } else {
                w.state::<Hazirla>().sayfa_oldu(w.label());
            }
        })
        .setup(|app| {
            let kok = app.path().app_data_dir()?;
            #[cfg(feature = "sina")]
            let kok = std::env::var_os("TMH_VERI").map(Into::into).unwrap_or(kok);
            // sınama kopyası ne ElevenLabs'e, ne Claude'a, ne Anahtar Zinciri'ne dokunur: sahte sunucuya ve bir dosyaya gider
            #[cfg(feature = "sina")]
            app.manage(Ses::new(kok.clone(), std::env::var("TMH_SES_ADRES").unwrap_or("http://localhost:9".into()), Some(kok.join("sina-anahtar"))));
            #[cfg(not(feature = "sina"))]
            app.manage(Ses::new(kok.clone(), ses::ADRES.into(), None));
            #[cfg(feature = "sina")]
            app.manage(Claude::new(kok.clone(), std::env::var("TMH_CLAUDE_ADRES").unwrap_or("http://localhost:9".into()), Some(kok.join("sina-anahtar-claude"))));
            #[cfg(not(feature = "sina"))]
            app.manage(Claude::new(kok.clone(), claude::ADRES.into(), None));
            app.manage(Depo::new(kok.clone(), Anahtarlik::gomulu()));
            app.manage(Hazirla::new(app.handle().clone(), &kok, cfg!(feature = "sina") && std::env::var_os("TMH_HIZLI").is_some()));
            let h = app.handle().clone();
            std::thread::spawn(move || h.state::<Hazirla>().ac());
            #[cfg(target_os = "macos")]
            menu(app)?;
            let w = pencere(app)?;
            #[cfg(feature = "sina")]
            if sina::baslat(&w) {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                return Ok(());
            }
            // ekran bir nedenle haber veremezse pencere yine açılır
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(4));
                if !w.is_visible().unwrap_or(true) {
                    let _ = w.show();
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("uygulama başlatılamadı");
    uygulama.run(|app, olay| {
        let Some(h) = app.try_state::<Hazirla>() else { return };
        match olay {
            RunEvent::WindowEvent { label, event, .. } if label == PENCERE => match event {
                WindowEvent::CloseRequested { api, .. } if !h.cikilir_mi() => api.prevent_close(),
                WindowEvent::Focused(on) => h.onde.store(on, Ordering::SeqCst),
                // gizli pencere yaşadıkça süreç kendiliğinden bitmez, görünmeden para harcardı
                WindowEvent::Destroyed => {
                    let app = app.clone();
                    std::thread::spawn(move || app.state::<Hazirla>().cik());
                }
                _ => {}
            },
            RunEvent::Exit => h.kapaniyor(),
            _ => {}
        }
    });
}

#[cfg(test)]
mod sinama {
    use super::*;

    #[test]
    fn pencerede_yalniz_kendi_sayfalarimiz_acilir() {
        for u in ["tauri://localhost/index.html", "tauri://localhost/oynatici/cocuk.html?ders=x", "http://tauri.localhost/"] {
            assert!(bizim(&u.parse().unwrap()), "{u}");
        }
        for u in ["about:blank", "https://eur-lex.europa.eu/", "tauri://baska/", "http://localhost/", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "https://tauri.localhost.kotu.com/"] {
            assert!(!bizim(&u.parse().unwrap()), "{u}");
        }
    }
}
