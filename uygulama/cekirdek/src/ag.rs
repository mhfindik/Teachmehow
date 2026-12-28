//! Çekirdeğin dışarıya açılan tek kapısı. Yalnız seslendirme (ses.rs), derste soru sormak (claude.rs) ve ders hazırlamak (kapi.rs) kullanır; kullanıcı kendi anahtarını girmeden hiçbir istek çıkmaz.
//! Mac'in kendi ağ katmanıdır (NSURLSession): sertifikayı ve vekil sunucuyu sistem yönetir, ek paket istemez.
//! Çerez, önbellek ve oturum bilgisi tutulmaz. Yönlendirme izlenmez: izlense anahtar başka bir adrese gidebilirdi.
use std::{
    sync::mpsc,
    time::{Duration, Instant},
};

pub struct Cevap {
    pub durum: u16,
    pub tur: String,
    /// planın kredisinden düşen miktar; harf sayısı değildir, orana ve plana göre değişir
    pub kredi: Option<u64>,
    pub govde: Vec<u8>,
}

/// Sunucudan cevap alınamadı: nedeni ve isteğin hiç gitmediğinin kesin olup olmadığı.
/// Süre dolunca ya da bağlantı düşünce istek sunucuya varmış, orada işlenmiş olabilir; o zaman ikincisi yanlıştır.
#[derive(Debug)]
pub struct Ulasilamadi(pub String, pub bool);

/// Bağlantı hiç kurulmadan biten hatalar (NSURLError): adres yok, sunucu bulunamadı ya da kapalı, internet yok, sertifika tutmadı.
#[cfg(target_os = "macos")]
fn ulasilamadi(h: &objc2_foundation::NSError) -> Ulasilamadi {
    let gitmedi = matches!(h.code(), -1000 | -1002 | -1003 | -1004 | -1006 | -1009 | -1022 | -1020..=-1018 | -1206..=-1200);
    Ulasilamadi(h.localizedDescription().to_string(), gitmedi)
}

pub struct Istek<'a> {
    pub adres: &'a str,
    pub anahtar: Option<&'a str>,
    pub basliklar: &'a [(&'a str, &'a str)],
    /// varsa POST, yoksa GET
    pub govde: Option<String>,
    pub saniye: u64,
}

#[cfg(target_os = "macos")]
pub fn gonder(i: Istek) -> Result<Cevap, Ulasilamadi> {
    use block2::RcBlock;
    use objc2::{rc::Retained, runtime::ProtocolObject, AnyThread};
    use objc2_foundation::{
        NSData, NSError, NSHTTPURLResponse, NSMutableURLRequest, NSString, NSURLResponse, NSURLSession,
        NSURLSessionConfiguration, NSURL,
    };

    let metin = NSString::from_str;
    let url = NSURL::URLWithString(&metin(i.adres)).ok_or_else(|| Ulasilamadi("adres okunamadı".into(), true))?;
    let istek = NSMutableURLRequest::requestWithURL(&url);
    if let Some(a) = i.anahtar {
        istek.setValue_forHTTPHeaderField(Some(&metin(a)), &metin("xi-api-key"));
    }
    for (ad, deger) in i.basliklar {
        istek.setValue_forHTTPHeaderField(Some(&metin(deger)), &metin(ad));
    }
    if let Some(g) = &i.govde {
        istek.setHTTPMethod(&metin("POST"));
        istek.setValue_forHTTPHeaderField(Some(&metin("application/json")), &metin("Content-Type"));
        istek.setHTTPBody(Some(&NSData::with_bytes(g.as_bytes())));
    }
    let ayar = NSURLSessionConfiguration::ephemeralSessionConfiguration();
    ayar.setTimeoutIntervalForRequest(i.saniye as f64);
    ayar.setTimeoutIntervalForResource(i.saniye as f64);
    ayar.setHTTPCookieStorage(None);
    ayar.setURLCache(None);

    let (ver, al) = mpsc::channel();
    let bitince = RcBlock::new(move |veri: *mut NSData, cevap: *mut NSURLResponse, hata: *mut NSError| {
        // SAFETY: üçü de bu çağrı boyunca geçerli nesneler ya da boş; dışarıya kopyaları çıkar
        let sonuc = unsafe {
            match cevap.as_ref().and_then(|c| c.downcast_ref::<NSHTTPURLResponse>()) {
                Some(c) if hata.is_null() => {
                    let baslik = |ad: &str| c.valueForHTTPHeaderField(&NSString::from_str(ad)).map(|d| d.to_string());
                    Ok(Cevap {
                        durum: c.statusCode() as u16,
                        tur: baslik("Content-Type").unwrap_or_default(),
                        kredi: baslik("character-cost").and_then(|h| h.trim().parse().ok()),
                        govde: veri.as_ref().map(|v| v.to_vec()).unwrap_or_default(),
                    })
                }
                _ => Err(hata.as_ref().map_or_else(|| Ulasilamadi(String::new(), false), ulasilamadi)),
            }
        };
        let _ = ver.send(sonuc);
    });
    let kapici: Retained<Kapici> = unsafe { objc2::msg_send![Kapici::alloc(), init] };
    // SAFETY: oturum kapıcıyı kendisi tutar; iş bitince oturum kapatılır, ikisi birlikte bırakılır
    let oturum = unsafe {
        NSURLSession::sessionWithConfiguration_delegate_delegateQueue(&ayar, Some(ProtocolObject::from_ref(&*kapici)), None)
    };
    let is = unsafe { oturum.dataTaskWithRequest_completionHandler(&istek, &bitince) };
    is.resume();
    let sonuc = al.recv_timeout(Duration::from_secs(i.saniye + 5));
    oturum.invalidateAndCancel();
    sonuc.unwrap_or_else(|_| Err(Ulasilamadi("süre doldu".into(), false)))
}

#[cfg(target_os = "macos")]
use objc2_foundation::{NSHTTPURLResponse, NSObject, NSObjectProtocol, NSURLRequest, NSURLSession, NSURLSessionDelegate, NSURLSessionTask, NSURLSessionTaskDelegate};

#[cfg(target_os = "macos")]
objc2::define_class!(
    // SAFETY: NSObject'in alt sınıfı için ek koşul yoktur, Drop yazılmadı
    #[unsafe(super(NSObject))]
    #[name = "TeachmehowKapici"]
    struct Kapici;

    unsafe impl NSObjectProtocol for Kapici {}
    unsafe impl NSURLSessionDelegate for Kapici {}
    unsafe impl NSURLSessionTaskDelegate for Kapici {
        /// Yönlendirme izlenmez; 3xx cevabın kendisi döner ve hata sayılır.
        #[unsafe(method(URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:))]
        fn yonlendirme(
            &self,
            _oturum: &NSURLSession,
            _is: &NSURLSessionTask,
            _cevap: &NSHTTPURLResponse,
            _yeni: &NSURLRequest,
            karar: &block2::DynBlock<dyn Fn(*mut NSURLRequest)>,
        ) {
            karar.call((std::ptr::null_mut(),));
        }
    }
);

/// Cevabı geldikçe veren istek (Claude'un yazdığı cevap kelime kelime akar).
pub struct AkanIstek<'a> {
    pub adres: &'a str,
    pub basliklar: &'a [(&'a str, &'a str)],
    pub govde: String,
    /// bu kadar saniye hiç veri gelmezse bağlantı kopmuş sayılır (Mac uyurken geçen süre sayılmaz)
    pub bosluk: u64,
    /// bütün cevabın en uzun süresi
    pub saniye: u64,
}

#[cfg(target_os = "macos")]
enum Parca {
    Bas(u16, Vec<(String, String)>),
    Veri(Vec<u8>),
    Bitti(Option<Ulasilamadi>),
}

pub enum Gelen<'a> {
    /// durum kodu ve istenen başlıklar: cevap başladı, ilk sözü henüz gelmemiş olabilir
    Bas(u16, Vec<(String, String)>),
    Veri(&'a [u8]),
    /// bir dilim boyunca bir şey gelmedi: çağıran kesmeye ve kendi zamanlayıcısına baksın
    Bos,
}

/// `al` her parçada, parça gelmezse her 200 ms'de bir, durum koduyla çağrılır; yanlış dönerse bağlantı kesilir. Dönen değer durum kodudur.
pub fn akit(i: AkanIstek, mut al: impl FnMut(u16, &[u8]) -> bool) -> Result<u16, Ulasilamadi> {
    let mut durum = 0;
    akis(i, &[], Duration::from_millis(200), |g| match g {
        Gelen::Bas(d, _) => {
            durum = d;
            al(d, &[])
        }
        Gelen::Veri(v) => al(durum, v),
        Gelen::Bos => al(durum, &[]),
    })
}

/// Akan cevabın kendisi. Sunucu akışın ortasında bağlantıyı kapatırsa da Ok döner: sistem bunu düzgün bitiş sayar, bütün gelip gelmediğine çağıran bakar.
/// `istenen` adlardaki başlıklar cevabın başında verilir; bekleme en çok `dilim` sürer, sonra `al` yine çağrılır.
#[cfg(target_os = "macos")]
pub fn akis(i: AkanIstek, istenen: &[&'static str], dilim: Duration, mut al: impl FnMut(Gelen) -> bool) -> Result<u16, Ulasilamadi> {
    use objc2::{rc::Retained, runtime::ProtocolObject, AnyThread};
    use objc2_foundation::{NSData, NSMutableURLRequest, NSString, NSURLSessionConfiguration, NSURL};
    let metin = NSString::from_str;
    let url = NSURL::URLWithString(&metin(i.adres)).ok_or_else(|| Ulasilamadi("adres okunamadı".into(), true))?;
    let istek = NSMutableURLRequest::requestWithURL(&url);
    for (ad, deger) in i.basliklar {
        istek.setValue_forHTTPHeaderField(Some(&metin(deger)), &metin(ad));
    }
    istek.setHTTPMethod(&metin("POST"));
    istek.setValue_forHTTPHeaderField(Some(&metin("application/json")), &metin("Content-Type"));
    istek.setHTTPBody(Some(&NSData::with_bytes(i.govde.as_bytes())));
    let ayar = NSURLSessionConfiguration::ephemeralSessionConfiguration();
    // boşluğu aşağıdaki döngü ölçer: onun saati uykuda durur
    ayar.setTimeoutIntervalForRequest(i.saniye as f64);
    ayar.setTimeoutIntervalForResource(i.saniye as f64);
    ayar.setHTTPCookieStorage(None);
    ayar.setURLCache(None);
    let (ver, gelen) = mpsc::channel();
    let akan = Akan::alloc().set_ivars((ver, istenen.to_vec()));
    let akan: Retained<Akan> = unsafe { objc2::msg_send![super(akan), init] };
    // SAFETY: oturum temsilciyi kendisi tutar; iş bitince oturum kapatılır
    let oturum = unsafe { NSURLSession::sessionWithConfiguration_delegate_delegateQueue(&ayar, Some(ProtocolObject::from_ref(&*akan)), None) };
    let is = oturum.dataTaskWithRequest(&istek);
    is.resume();
    let (mut durum, mut son) = (0, Instant::now());
    let sonuc = loop {
        let surer = match gelen.recv_timeout(dilim) {
            Ok(Parca::Bas(d, b)) => {
                (durum, son) = (d, Instant::now());
                al(Gelen::Bas(d, b))
            }
            Ok(Parca::Veri(v)) => {
                son = Instant::now();
                al(Gelen::Veri(&v))
            }
            Ok(Parca::Bitti(None)) => break Ok(durum),
            Ok(Parca::Bitti(Some(h))) => break Err(h),
            Err(_) if son.elapsed().as_secs() >= i.bosluk => break Err(Ulasilamadi("süre doldu".into(), false)),
            Err(_) => al(Gelen::Bos),
        };
        if !surer {
            break Err(Ulasilamadi("kesildi".into(), false));
        }
    };
    oturum.invalidateAndCancel();
    sonuc
}

#[cfg(target_os = "macos")]
use objc2::DefinedClass;
#[cfg(target_os = "macos")]
use objc2_foundation::{NSData, NSError, NSURLResponse, NSURLSessionDataDelegate, NSURLSessionDataTask, NSURLSessionResponseDisposition};

#[cfg(target_os = "macos")]
objc2::define_class!(
    // SAFETY: NSObject'in alt sınıfı için ek koşul yoktur, Drop yazılmadı
    #[unsafe(super(NSObject))]
    #[name = "TeachmehowAkan"]
    #[ivars = (mpsc::Sender<Parca>, Vec<&'static str>)]
    struct Akan;

    unsafe impl NSObjectProtocol for Akan {}
    unsafe impl NSURLSessionDelegate for Akan {}
    unsafe impl NSURLSessionTaskDelegate for Akan {
        /// Yönlendirme izlenmez: anahtar başka bir adrese gitmesin.
        #[unsafe(method(URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:))]
        fn yonlendirme(&self, _o: &NSURLSession, _i: &NSURLSessionTask, _c: &NSHTTPURLResponse, _y: &NSURLRequest, karar: &block2::DynBlock<dyn Fn(*mut NSURLRequest)>) {
            karar.call((std::ptr::null_mut(),));
        }

        #[unsafe(method(URLSession:task:didCompleteWithError:))]
        fn bitti(&self, _o: &NSURLSession, _i: &NSURLSessionTask, hata: Option<&NSError>) {
            let _ = self.ivars().0.send(Parca::Bitti(hata.map(ulasilamadi)));
        }
    }
    unsafe impl NSURLSessionDataDelegate for Akan {
        #[unsafe(method(URLSession:dataTask:didReceiveResponse:completionHandler:))]
        fn cevap(&self, _o: &NSURLSession, _i: &NSURLSessionDataTask, c: &NSURLResponse, karar: &block2::DynBlock<dyn Fn(NSURLSessionResponseDisposition)>) {
            let (ver, istenen) = self.ivars();
            let bas = c.downcast_ref::<NSHTTPURLResponse>().map_or((0, vec![]), |c| {
                let deger = |ad: &&str| Some((ad.to_string(), c.valueForHTTPHeaderField(&objc2_foundation::NSString::from_str(ad))?.to_string()));
                (c.statusCode() as u16, istenen.iter().filter_map(deger).collect())
            });
            let _ = ver.send(Parca::Bas(bas.0, bas.1));
            karar.call((NSURLSessionResponseDisposition::Allow,));
        }

        #[unsafe(method(URLSession:dataTask:didReceiveData:))]
        fn veri(&self, _o: &NSURLSession, _i: &NSURLSessionDataTask, v: &NSData) {
            let _ = self.ivars().0.send(Parca::Veri(v.to_vec()));
        }
    }
);

#[cfg(not(target_os = "macos"))]
pub fn akis(_: AkanIstek, _: &[&'static str], _: Duration, _: impl FnMut(Gelen) -> bool) -> Result<u16, Ulasilamadi> {
    Err(Ulasilamadi("bu sistemde henüz bağlanmıyor".into(), true))
}

#[cfg(not(target_os = "macos"))]
pub fn gonder(_: Istek) -> Result<Cevap, Ulasilamadi> {
    Err(Ulasilamadi("bu sistemde henüz bağlanmıyor".into(), true))
}
