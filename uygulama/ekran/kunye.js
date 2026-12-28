// Dersin künyesi ve dışarıdan gelen dersin içerik denetimi. Hem uygulamayı yapan ve dersi paketleyen betikler hem ekran kullanır.
// İmzaya burada bakılmaz, o çekirdeğin işidir (imza.rs); burası imzası tutan dersin de içine bakar.
// Raf künyesi (yap): { id, baslik, alt, kitle, kitle_ad, oynatici, dk, bolumler: [{ ad, dk }], adimlar: [[kayıttaki anahtar, bölümün sırası, saniye, sorunun izi]], denetim, gecerli, guncel, onay, kapak, istek?, konu? }
const Kunye = (() => {
  const cocukMu = (D) => D.tema === 'bahce' || D.kitle?.oynatici === 'cocuk', dk = (L) => Math.max(1, Math.round(L.reduce((t, p) => t + (p.sure_sn || 60), 0) / 60))
  // izler: Kayit.izler (kayit.js). Yetişkin oynatıcısı ilerlemeyi sorunun iziyle saklar; çocuk oynatıcısı adımın kimliğiyle saklar, izini yanına yazar
  const yap = (D, izler, { istek, konu } = {}) => {
    const P = D.plan.adimlar, C = cocukMu(D), IZ = izler(D.senaryo.adimlar, P)
    return { id: D.id, baslik: D.plan.baslik, alt: D.plan.alt_baslik || '', kitle: D.kitle?.id || (C ? '10-13' : 'yetiskin'), kitle_ad: D.kitle?.ad || (C ? '10 yaş' : 'Yetişkin'), oynatici: C ? 'cocuk' : 'yetiskin', dk: dk(P), bolumler: D.plan.bolumler.map(b => ({ ad: b.ad, dk: dk(P.filter(p => p.bolum === b.id)) })), adimlar: P.map((p, n) => [C ? p.id : IZ[n], D.plan.bolumler.findIndex(b => b.id === p.bolum), p.sure_sn || 60, IZ[n]]), denetim: D.denetim?.tarih || '', gecerli: D.denetim?.gecerli || '', guncel: D.denetim?.guncel || '', onay: D.onay || '', kapak: D.cizimler?.kapak || '', ...(istek ? { istek } : {}), ...(konu ? { konu } : {}) }
  }
  // çizimin kuralı akışla ortaktır; uygulamada sayfa onu bu dosyadan önce yükler
  const { temiz, adKusuru, YERLER } = typeof module !== 'undefined' ? require('../../araclar/genel/cizim-kurali.js') : CizimKurali
  const M = (x) => typeof x === 'string', L = Array.isArray, GUN = /^\d{4}-\d\d-\d\d/
  // ---- tam künye: dersin hangi sürüm ve modellerle, ne zaman, neye dayanarak hazırlandığı. Ders dosyasında imzanın altındadır, uygulamayla gelen derslerde liste.json'dadır
  // { b: 2, uygulama: en az sürüm, raf, hazirlik: { sistem: { surum, tarih, parmak }, yol: 'api' | 'oturum', modeller: [{ is, model, caba }], hazirlandi, an: dersin bittiği saat, ozet: dersin özeti, taslak: son denetimden geçmediyse nedeni }, denetim, kaynaklar: [{ ad, yayin }], onay: null | { ad, tarih }, paketlendi }
  const onayi = (D) => M(D.onay) ? D.onay.trim() ? { ad: D.onay.trim(), tarih: D.onay_tarihi || '' } : null : D.onay?.ad ? { ad: String(D.onay.ad), tarih: D.onay.tarih || '' } : null
  const tam = (D, izler, { istek, konu, hazirlik = null, uygulama = '', paketlendi = '' } = {}) => ({ b: 2, uygulama, raf: yap(D, izler, { istek, konu }), hazirlik, denetim: { tarih: D.denetim?.tarih || '', gecerli: D.denetim?.gecerli || '', guncel: D.denetim?.guncel || '' }, kaynaklar: D.kart.belgeler.map(b => ({ ad: b.ad || '', yayin: b.yayin || '' })), onay: onayi(D), paketlendi })
  // Adımın türünü tanıyan ilk uygulama sürümü: ders dosyası bunların en yenisini ister, eski uygulama dersi açamadığını söyler. Oynatıcıya yeni tür eklenince buraya da yazılır
  const TURLER = { oku: '0.3.0', sec: '0.3.0', cok: '0.3.0', siniflandir: '0.3.0', sirala: '0.3.0', hesap: '0.3.0', rapor: '0.3.0', acik: '0.3.0', deney: '0.3.0', venn: '0.3.0', liste: '0.3.0', boya: '0.3.0', doldur: '0.3.0', grupla: '0.3.0', paylastir: '0.3.0', yazoynat: '0.3.0', dene: '0.3.0', kur: '0.3.0' }
  const surumSira = (a, b) => { const A = a.split('.'), B = b.split('.'); return A[0] - B[0] || A[1] - B[1] || (A[2] || 0) - (B[2] || 0) }
  const enAzSurum = (D) => { const x = D.plan.adimlar.find(p => !TURLER[p.tur]); if (x) throw Error(`“${x.tur}” türünü hangi uygulama sürümünün tanıdığı yazmıyor: uygulama/ekran/kunye.js, TURLER`); return D.plan.adimlar.map(p => TURLER[p.tur]).sort(surumSira).at(-1) }
  const hazirlikKusuru = (h) => {
    if (!h || !M(h.sistem?.surum) || !h.sistem.surum.trim() || !['tarih', 'parmak'].every(k => h.sistem[k] == null || M(h.sistem[k]))) return 'sistemin sürümü yazmıyor'
    if (!['api', 'oturum'].includes(h.yol)) return 'hangi yolla hazırlandığı yazmıyor'
    if (!/^[0-9a-f]{64}$/.test(h.ozet || '')) return 'dersin özeti yazmıyor'; if (h.taslak != null && !M(h.taslak)) return 'taslak bilgisi okunmuyor'
    if (!L(h.modeller) || !h.modeller.length || !h.modeller.every(m => M(m?.is) && m.is.trim() && M(m.model) && m.model.trim() && (m.caba == null || M(m.caba)))) return 'hangi modellerle hazırlandığı yazmıyor'
    return GUN.test(h.hazirlandi || '') && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(h.an || '') ? '' : 'ne zaman hazırlandığı yazmıyor'
  }
  // Akışın insana bıraktığı notun türü, konusunun adından; önemliden önemsize. Künyeye en çok 30 not girer, sığmayan sondan düşer (hazirla/ana.js); sözleri kunye-penceresi.js'te
  // 0 düzeltilemeyen eleştiri, 1 doğrulanamayan kaynak bilgisi, 2 derse sığmayan, 3 öteki, 4 bilerek dışarıda bırakılan
  const notTuru = () => 4  // notların türleri bu depoda yok
  // aynı dersin iki sürümünden hangisi yeni (artı: a): önce denetim günü, sonra dersin bittiği an, en son paketlendiği an. Uygulamayla gelen derste sonuncusu boştur
  const sira = (a, b) => { for (const f of [k => k?.denetim?.tarih, k => k?.hazirlik?.an, k => k?.paketlendi]) { const x = f(a) || '', y = f(b) || ''; if (x !== y) return x > y ? 1 : -1 } return 0 }
  // ders dosyasından gelen künye. İmzası tutsa da ekran, beklemediği bir biçimle karşılaşıp durmasın
  const kunyeKusuru = (K) => {
    const R = K?.raf; if (K?.b !== 2 || !R || !['id', 'baslik', 'kitle', 'kitle_ad', 'oynatici'].every(k => M(R[k]) && R[k]) || !L(R.bolumler) || !R.bolumler.length || !R.bolumler.every(b => M(b?.ad)) || !L(R.adimlar) || !R.adimlar.length || !R.adimlar.every(a => L(a) && R.bolumler[a[1]])) return 'künyesi eksik'
    if (!GUN.test(K.denetim?.tarih || '') || !L(K.kaynaklar) || !K.kaynaklar.every(k => M(k?.ad) && M(k.yayin)) || (K.onay && !M(K.onay.ad))) return 'künyesinde denetim, kaynak ya da onay okunamadı'
    if (R.istek !== undefined && !(M(R.istek) && /^y\d{8,16}$/.test(R.istek))) return 'bağlı olduğu istek okunamadı'
    if (R.konu !== undefined && !(M(R.konu) && /^[a-z0-9-]{1,40}$/.test(R.konu))) return 'konusu okunamadı'
    return hazirlikKusuru(K.hazirlik)
  }
  // Ders yalnız veridir. Bulunan ilk kusuru söyler, kusur yoksa boş döner. Kişiye ne yazılacağını raf.js seçer
  const AYRILMIS = ['panel', 'ayar', 'gorus-karari', 'gorus-sonucu', 'ses', 'deneme']  // uygulamanın kendi kayıtlarının adları
  const kusur = (D) => {
    if (!D || typeof D !== 'object') return 'ders okunamadı'
    if (!M(D.id) || !/^[a-z0-9][a-z0-9-]{0,80}$/.test(D.id) || AYRILMIS.includes(D.id)) return 'dersin kimliği okunamadı'
    const P = D.plan?.adimlar, S = D.senaryo?.adimlar, O = D.senaryo?.ozet
    if (!M(D.plan?.baslik) || !D.plan.baslik.trim() || !L(D.plan.bolumler) || !D.plan.bolumler.length || !D.plan.bolumler.every(b => M(b?.id) && M(b.ad)) || !L(D.plan.cizimler)) return 'dersin planı eksik'
    if (!L(P) || !P.length || !L(S) || P.length !== S.length || !P.every((p, n) => p && S[n] && M(p.id) && M(p.tur) && p.id === S[n].id && M(S[n].baslik) && ['metin', 'secenekler', 'kutular', 'parcalar', 'ogeler'].every(k => L(S[n][k])) && D.plan.bolumler.some(b => b.id === p.bolum))) return 'dersin adımları birbirini tutmuyor'
    if (!O || !L(O.basliklar) || !L(O.satirlar) || !M(D.senaryo.kapanis)) return 'dersin özet tablosu eksik'
    if (!D.kitle || !['cocuk', 'yetiskin'].includes(D.kitle.oynatici) || !M(D.kitle.id) || !M(D.kitle.ad)) return 'dersin kimin için olduğu yazmıyor'
    if (!L(D.kart?.belgeler) || !D.kart.belgeler.every(b => /^https:\/\//.test(b?.url || ''))) return 'dersin kaynakları okunamadı'
    if (D.kitle.oynatici === 'yetiskin' && !L(D.kart.iddialar)) return 'dersin kaynak kartı eksik'
    if (!/^\d{4}-\d\d-\d\d$/.test(D.denetim?.tarih || '')) return 'dersin denetim tarihi yok'
    const C = Object.values(D.cizimler || {}); if (![...C, ...Object.values(D.nesneler || {})].every(temiz)) return 'dersin çizimlerinde izinsiz bir öge var'
    if (C.some(adKusuru)) return 'dersin çizimindeki bir parça sayfadaki bir yerin adını taşıyor'
    return ''
  }
  return { yap, tam, sira, kusur, kunyeKusuru, hazirlikKusuru, enAzSurum, temiz, notTuru, YERLER, AYRILMIS }
})()
if (typeof module !== 'undefined') module.exports = Kunye
