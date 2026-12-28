// Raf: uygulamanın ana ekranı ve kabuğu. Dersleri afiş gibi dizer, dersi ve istek ekranını çerçevede açar, kayıtları uygulamanın klasörüne geçirir.
// Tauri yoksa (tarayıcıda deneme) aynı ekran localStorage ile çalışır.
;(async () => {
const cekirdek = window.__TAURI__, cagir = cekirdek && ((ad, a) => cekirdek.core.invoke(ad, a)), $ = (s, k = document) => k.querySelector(s), kok = document.documentElement
const yap = (e, s, t) => { const x = document.createElement(e); if (s) x.className = s; if (t != null) x.textContent = t; if (e === 'button') x.type = 'button'; return x }, uyu = (ms) => new Promise(r => setTimeout(r, ms))
const oku = (ad, yok) => { try { return JSON.parse(localStorage.getItem(ad)) ?? yok } catch { return yok } }
const RENK = { '7-9': '#ffd433', '10-13': '#6bb7ff', '14-17': '#ff8fba', yetiskin: '#ff5a1f' }, KITLE = { '7-9': '7-9 yaş', '10-13': '10-13 yaş', '14-17': '14-17 yaş', yetiskin: 'Yetişkin' }

// ---- haber: tek satır, en çok bir düğme; kendi kendine kapanır
let haberSaati = 0
function haber(soz, dugme, is, kalsin) {
  const h = $('#haber'); clearTimeout(haberSaati); h.replaceChildren(yap('p', '', soz)); if (dugme) { const b = yap('button', '', dugme); b.onclick = () => { h.hidden = true; is() }; h.append(b) } if (kalsin) { const k = yap('button', '', 'Kapat'); k.onclick = () => { h.hidden = true }; h.append(k) } h.hidden = false; if (!kalsin) haberSaati = setTimeout(() => { h.hidden = true }, 9000)
}

// ---- kayıtlar: canlı hâli localStorage'da, kalıcı hâli uygulamanın klasöründe. Diske henüz geçmeyenlerin adı "bekleyen"dedir: açılışta onlar diskteki eski hâliyle ezilmez
const BEK = 'tmh~bekleyen', bekleyen = new Set(oku(BEK, [])), isaretle = () => { try { localStorage.setItem(BEK, JSON.stringify([...bekleyen])) } catch {} }
let yaziyor = false, yazilamadi = false; const YAZILAMADI = 'Son yaptıklarınız bu Mac’e yazılamadı. Diskte yer kalmamış olabilir.'
async function bosalt() {
  if (!cagir || yaziyor) return; yaziyor = true; let dusen = 0
  while (bekleyen.size && dusen < 4) {
    let hata = null
    for (const ad of [...bekleyen]) { const veri = localStorage.getItem(ad); try { await cagir('kayit_yaz', { ad, veri }); if (localStorage.getItem(ad) === veri) bekleyen.delete(ad) } catch (h) { hata = h } }
    isaretle(); if (hata) { dusen++; await uyu(400 * dusen); if (dusen === 4) { yazilamadi = true; haber(YAZILAMADI, 'Yeniden dene', bosalt, true) } } else dusen = 0
  }
  if (yazilamadi && !bekleyen.size) { yazilamadi = false; if ($('#haber').textContent.startsWith(YAZILAMADI)) $('#haber').hidden = true }
  yaziyor = false
}
const kaydet = (ad) => { bekleyen.add(ad); isaretle(); bosalt() }
if (cagir) try {
  const disk = await cagir('kayitlar'); for (const [ad, veri] of Object.entries(disk)) if (!bekleyen.has(ad)) localStorage.setItem(ad, veri)
  for (const ad of Object.keys(localStorage)) if (ad.startsWith('tmh-') && !(ad in disk)) bekleyen.add(ad)
  bosalt()
} catch (h) { console.error(h) }
const AYAR = { son: '', yakin: 1, ...oku('tmh-ayar', {}) }, ayarla = (o) => { Object.assign(AYAR, o); localStorage.setItem('tmh-ayar', JSON.stringify(AYAR)); kaydet('tmh-ayar') }

// ---- dersler: uygulamayla gelenler ve dosyadan eklenenler; aynı kimlikte yeni olan görünür (kunye.js, sira), eski sürüm yenisini örtmez
// Raftaki her ders, raf künyesi (kunye.js, yap) ile tam künyesini (kunye) taşır. Dosyası açılmayanlar ayrı durur: BOZUK [{ id, ad, kusur }]
let GELEN = [], EKLENEN = [], BOZUK = []; const rafla = (K) => ({ ...K.raf, kunye: K })
const gelen = (id) => GELEN.find(k => k.id === id), eklendi = (id) => { const e = EKLENEN.find(k => k.id === id), g = gelen(id); return !!e && !(g && Kunye.sira(g.kunye, e.kunye) > 0) }
const dersler = () => [...EKLENEN.filter(k => eklendi(k.id)), ...GELEN.filter(k => !eklendi(k.id))], kunyesi = (id) => dersler().find(k => k.id === id)
const raflari = async () => {
  GELEN = (await (await fetch('dersler/liste.json')).json()).map(rafla); if (!cagir) return; const L = (await cagir('dersler').catch(h => { console.error(h); return [] })).map(d => d.kunye && Kunye.kunyeKusuru(d.kunye) ? { id: d.id, ad: d.kunye.raf?.baslik || d.id, kusur: 'icerik' } : d)
  EKLENEN = L.filter(d => d.kunye).map(d => { const k = rafla(d.kunye); return { ...k, konu: k.konu || gelen(k.id)?.konu, kendi: !!d.kendi } }); BOZUK = L.filter(d => d.kusur)
}
// eklenen dersin dosyası her açılışta yeniden doğrulanır (imza.rs)
const dersAl = async (id) => eklendi(id) ? JSON.parse(await cagir('ders_oku', { id })) : (await fetch(`dersler/${id}.json`)).json()

// dersin neresinde kalındı: bölüm başına biten pay, sıradaki bölüm, kalan dakika. Kayıt oynatıcının kendi kaydıdır, sıradaki adım onun kapağındaki kuralla bulunur.
// "Bitti" yalnız yapılmamış adım kalmayınca yazılır: sorular geçilerek sona varılabilir, yeni sürümde sorular değişebilir
function yer(k) {
  const cocuk = k.oynatici === 'cocuk', A = k.adimlar, ham = oku('tmh-' + k.id, null) || {}, r = cocuk ? Kayit.tasi({ i: -1, ...ham }, A.map(a => [a[0], a[3]])) : ham, s = r.sonuc || {}, bit = A.map(([a]) => !!s[a]), bos = bit.flatMap((x, n) => x ? [] : [n])
  const siradaki = cocuk ? bos.find(n => n >= r.i) ?? bos[0] ?? -1 : Kayit.devam({ yer: r.yer || null, sonuc: s }, A.map(a => a[0])), bitti = siradaki < 0, pay = k.bolumler.map((_, b) => { const L = A.flatMap((a, n) => a[1] === b ? [n] : []); return L.filter(n => bit[n]).length / Math.max(1, L.length) })
  // kapaktaki ölçünün aynısı: bu derse uymayan eski kayıt başlamış saydırmaz (oynatici.js kapakYaz, cocuk.js kapak)
  const basladi = bit.includes(true) || (cocuk ? r.i > 0 : siradaki !== 0 ? A.some(([a]) => a === r.yer?.k || r.yazi?.[a]) : !!r.yazi?.[A[0][0]])
  return { pay, bitti, eksik: r.son && !bitti && bit.includes(true) ? bos.length : 0, basladi, sira: bitti ? -1 : A[siradaki][1], kalan: Math.max(1, Math.round(A.reduce((t, a, n) => t + (bit[n] ? 0 : a[2]), 0) / 60)) }
}
// imzasız ders bunu söyler; denetim süresi dolan ya da güncelliğine bakılamayan ders daha da açık söyler
const uyari = (k) => (k.gecerli && Date.now() > new Date(k.gecerli + 'T23:59:59').getTime()) || (k.guncel && k.guncel !== 'evet') ? k.kunye?.hazirlik?.taslak ? 'Taslak: güncelliği doğrulanmadı' : 'Güncelliği doğrulanmadı' : k.kunye?.hazirlik?.taslak ? 'Taslak: son denetimi eksik' : k.onay ? '' : 'Uzman onayı yok'
// bu Mac'te hazırlanan ders, aynı konunun öteki dersinden ayrılsın: ne zaman hazırlandığı yazar, açılana kadar "Yeni"dir
const yeniMi = (k) => k.kendi && !(AYAR.gorulen || []).includes(k.id)
function afis(k) {
  const y = yer(k), a = yap('button', 'afis ' + (k.oynatici === 'cocuk' ? 'cocuk' : 'buyuk')), ic = yap('span', 'ic'), bas = yap('span', 'bas'), kim = yap('span', 'kim', `${k.kitle_ad}, ${k.dk} dakika`), res = yap('span', 'res'), ayak = yap('span', 'ayak'), yol = yap('span', 'yol'), hal = yap('span', 'hal'), sol = yap('span'), u = uyari(k)
  a.dataset.id = k.id; a.style.setProperty('--renk', RENK[k.kitle] || RENK.yetiskin); a.onclick = () => ac(k.id); if (u) kim.append(yap('span', '', u)); if (k.kendi) kim.append(yap('span', '', `Bu Mac’te hazırlandı, ${new Date(k.kunye.hazirlik.an).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`)); if (yeniMi(k)) kim.prepend(yap('em', 'yeni', 'Yeni')); bas.append(yap('span', 'adi', k.baslik), kim)
  if (Kunye.temiz(k.kapak)) res.innerHTML = k.kapak.replace(/\sid="[^"]*"/g, ''); res.setAttribute('aria-hidden', 'true'); yol.setAttribute('aria-hidden', 'true')
  k.bolumler.forEach((b, i) => { const p = yap('i'), s = yap('s'); p.style.flex = b.dk + ' 1 0'; s.style.width = y.pay[i] * 100 + '%'; p.append(s); yol.append(p) })
  sol.append(yap('b', '', !y.basladi ? 'Başlanmadı' : y.bitti ? 'Bitti' : y.eksik ? 'Sonuna gelindi' : `${y.kalan} dakika kaldı`)); if (y.basladi && !y.bitti) sol.append(yap('em', '', y.eksik ? `${y.eksik} adım yapılmadı` : `${y.sira + 1}. bölüm: ${k.bolumler[y.sira].ad}`))
  hal.append(sol, yap('strong', '', !y.basladi ? 'Başla' : y.bitti ? 'Yeniden aç' : 'Sürdür')); ayak.append(yol, hal); ic.append(bas, res, ayak); a.append(ic); return a
}
function isteAfisi() {
  const b = yap('button'); b.id = 'iste'; b.onclick = () => iste(); b.append(yap('span', '', 'Ders iste'))
  b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 190 240" aria-hidden="true" stroke="#17130f" stroke-width="4" stroke-linejoin="round"><path d="M22 28L168 20L176 176Q150 176 140 214L32 220Z" fill="#fff"/><path d="M176 176Q150 176 140 214Q152 192 176 176Z" fill="#b4bcbe"/><path d="M8 34L38 12L48 26L18 48Z" fill="#ffd433"/><path d="M150 8L184 26L176 42L142 24Z" fill="#6bb7ff"/><path d="M14 206L46 226L37 240L5 221Z" fill="#ff5a1f"/><path d="M97 82V154M61 120L133 116" stroke-width="12" stroke-linecap="round"/></svg>')
  return b
}
// ---- istekler: ders isteme ekranının kaydı. Uygulamada hazırlatılanın nerede olduğu koşusundan bilinir (hazirla.js); sohbette hazırlatılanın yalnız dersi gelince bilinir
const HEPSI = () => { const L = oku('tmh-panel', []); return Array.isArray(L) ? L.filter(r => r && typeof r === 'object') : [] }, istekleri = () => HEPSI().filter(r => !r.silindi).sort((a, b) => (b.t || 0) - (a.t || 0)), istegin = (id) => { const d = HEPSI().find(r => r.id === id)?.ders; return (d && kunyesi(d)?.id) || dersler().find(k => k.istek && k.istek === id)?.id || '' }, istekKosusu = (r) => HAZIRLA.istegin(r.id), istekDurumu = (r) => { const h = istekKosusu(r); return istegin(r.id) ? 'Ders hazır' : h?.durum === 'suruyor' ? `Hazırlanıyor, %${HAZIRLA.yuzde(h)}` : h?.durum === 'durdu' ? h.tur === 'raf' ? 'Rafa konamadı' : 'Durdu' : h || r.durum === 'bitti' ? 'Dersi kaldırıldı' : 'Kaydedildi' }
function istekSeridi(L) {
  const s = yap('section'); s.id = 'istekler'; s.append(yap('h2', '', 'İstekler'))
  for (const r of L.slice(0, 4)) { const b = yap('button'), h = istegin(r.id); b.dataset.istek = r.id; b.style.setProperty('--renk', RENK[r.kitle] || RENK.yetiskin); b.append(yap('b', '', r.konuAd || 'Adsız istek'), yap('span', 'd', istekDurumu(r)), yap('span', '', KITLE[r.kitle] || ''), yap('span', 't', new Date(r.t || Date.now()).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }))); b.onclick = () => h ? ac(h) : istekKosusu(r) ? HAZIRLA.goster(istekKosusu(r)) : iste('istekler'); s.append(b) }
  return s
}
// ---- dosyası sonradan değiştirilmiş ya da açılamayan ders: rafta adı, nedeni ve çıkışı yazar
const ACILMAZ = { yeni: 'Bu ders uygulamanın daha yeni bir sürümünü istiyor. Uygulamayı güncelleyin.', yabanci: 'Bu dersin imzası tanınmıyor, açılmıyor. Dersi hazırlayandan yeniden isteyin; ilerlemeniz duruyor.', okunamadi: 'Bu dersin dosyası okunamadı. Uygulamayı kapatıp yeniden açın.', icerik: 'Bu dersin içi eksik, açılmıyor. Dersi hazırlayana haber verin; ilerlemeniz duruyor.', zincir: 'Mac’in Anahtar Zinciri açılamadığı için bu ders şimdi açılmıyor. Ders duruyor; zinciri açıp yeniden deneyin.', baska_mac: 'Bu ders başka bir Mac’te hazırlanmış; yalnız orada açılır.' }, acilmaz = (tur) => ACILMAZ[tur] || 'Bu dersin dosyası değiştirilmiş, açılmıyor. Dersi hazırlayandan aslını isteyip yeniden ekleyin; ilerlemeniz duruyor.'
function bozukSeridi() {
  const s = yap('section'); s.id = 'bozuklar'; s.setAttribute('aria-label', 'Açılmayan dersler')
  for (const d of BOZUK) {
    // bu Mac'te hazırlanan dersi başkasından istemek boşunadır: kaydı duruyorsa ücretsiz geri konur
    const x = yap('div'), b = yap('button', '', 'Raftan kaldır'), h = HAZIRLA.dersin(d.id), cikis = d.kusur === 'zincir' ? ['Yeniden dene', async () => { await raflari(); kur(true); if (BOZUK.some(e => e.kusur === 'zincir')) haber('Anahtar Zinciri hâlâ kapalı. “Anahtar Zinciri Erişimi”nden açabilirsiniz.') }] : h ? ['Rafa geri koy', () => HAZIRLA.rafaKoy(h)] : null; b.setAttribute('aria-label', `${d.ad}: raftan kaldır`); b.onclick = async () => { b.disabled = true; try { await cagir('ders_kaldir', { id: d.id }); await raflari(); kur(true); haber(gelen(d.id) ? `“${d.ad}” kaldırıldı; uygulamayla gelen sürümü rafta.` : `“${d.ad}” raftan kaldırıldı. İlerlemeniz duruyor.`) } catch { b.disabled = false; haber('Ders kaldırılamadı.') } }
    if (cikis) { b.textContent = cikis[0]; b.setAttribute('aria-label', `${d.ad}: ${cikis[0].toLocaleLowerCase('tr')}`); b.onclick = async () => { b.disabled = true; await cikis[1](); b.disabled = false } } x.append(yap('b', '', d.ad), yap('p', '', h && d.kusur !== 'zincir' ? 'Bu dersin dosyası değişmiş, açılmıyor. Hazırlama kaydı duruyor; ücretsiz geri konabilir.' : acilmaz(d.kusur) + (gelen(d.id) ? ' Uygulamayla gelen sürümü açılıyor.' : '')), b); s.append(x)
  }
  return s
}
// ---- duvar: en son açılan ders büyük afiştir; sonra yarım kalanlar, başlanmayanlar, en sonda bitenler
const sirali = () => { const p = new Map(dersler().map(k => { const y = yer(k); return [k.id, k.id === AYAR.son ? 0 : yeniMi(k) ? .5 : y.bitti ? 3 : y.basladi ? 1 : 2] })); return dersler().sort((a, b) => p.get(a.id) - p.get(b.id)) }
let kurulan = ''
function kur(yeniden) {
  const g = innerWidth, dar = g <= 640, yan = dar ? 1 : Math.max(2, Math.round(g / 430)), odak = document.activeElement?.dataset?.id, D = $('#duvar')
  if (yeniden || kurulan !== dar + '|' + yan) {
    kurulan = dar + '|' + yan; const L = sirali(), I = istekleri(), ilk = yap('div', 'ilk'), uc = L.slice(0, 3), kalan = L.slice(3); D.textContent = ''; D.dataset.cok = kalan.length
    ilk.dataset.n = uc.length; if (kalan.length) ilk.dataset.cok = ''; ilk.append(...uc.map(afis)); D.append(ilk); if (dar && uc.length) ilk.firstChild.after(isteAfisi()); else ilk.append(isteAfisi())
    if (BOZUK.length) dar ? D.prepend(bozukSeridi()) : D.append(bozukSeridi()); if (I.length) D.append(istekSeridi(I)); for (let k = Math.ceil(kalan.length / yan); k > 0; k--) { const s = yap('div', 'sira'), n = Math.ceil(kalan.length / k); s.dataset.n = n; s.append(...kalan.splice(0, n).map(afis)); D.append(s) }
    // çizimin çevresindeki boşluk atılır: sahne afişin kenarına, tekerlek yola değer
    for (const v of D.querySelectorAll('.res svg')) { const k = v.getBBox(), c = v.closest('.cocuk') ? 9 : -3; if (!k.width || !k.height) { v.dataset.oran = 1.6; continue } v.setAttribute('viewBox', [k.x + c, k.y - 6, k.width - 2 * c, k.height + 6 - (c > 0 ? c : -2)].join(' ')); v.dataset.oran = (k.width - 2 * c) / (k.height + 6 - (c > 0 ? c : -2)) }
    if (odak) D.querySelector(`[data-id="${CSS.escape(odak)}"]`)?.focus()
  }
  const seritler = [$('#hazirlanan'), $('#bozuklar'), $('#istekler')].filter(s => s && !s.hidden), serit = seritler.reduce((t, s) => t + s.offsetHeight + 4, 0); kok.style.setProperty('--alt', (serit ? serit + 4 : 0) + (+D.dataset.cok ? 66 : 0) + 'px'); D.querySelectorAll('.afis').forEach(sigdir)
}
// adı, çizime yer bırakan en büyük boyda yazar; hiçbir ad kesilmez
function sigdir(a) {
  const ad = $('.adi', a), bas = $('.bas', a), res = $('.res', a), v = $('svg', res), oran = +v?.dataset.oran || 1.6, G = a.clientWidth, Y = a.clientHeight, cocuk = a.classList.contains('cocuk'), ust = Y - $('.ayak', a).offsetHeight
  const yanda = res.offsetTop === 0 && res.offsetLeft > 0, pay = yanda ? 0 : cocuk ? Math.min(G / oran, ust * .66) : Math.min(G / oran * 1.15, ust * .5)
  let az = 24, cok = cocuk ? Math.min(92, G * .17) : Math.min(150, G * .24)
  const olur = (p) => { ad.style.fontSize = p + 'px'; return ad.scrollWidth <= ad.clientWidth + 1 && bas.scrollHeight <= ust - pay && bas.offsetHeight <= ust - pay }
  while (cok - az > .5) { const o = (az + cok) / 2; olur(o) ? az = o : cok = o } olur(az); if (!v) return
  const g = res.clientWidth, y = res.clientHeight
  if (cocuk) { const k = (g / y) / oran; v.style.cssText = 'inset:0;width:100%;height:100%'; v.setAttribute('preserveAspectRatio', 'xMidYMax ' + (k > 1 && k < 1.06 ? 'slice' : 'meet')) }
  else { const t = (g - 28) / oran, u = Math.min(y - 6, g / oran * 1.4), b = u > t && u < g / oran * 1.2 ? t : u; v.style.cssText = `height:${b}px;width:${b * oran}px;left:${b * oran > g ? 14 : (g - b * oran) / 2}px` }
}

// ---- nerede: raf, bir ders ya da istek ekranı. Yer adreste durur; pencere yeniden yüklenirse aynı yere döner
const cerceve = $('#cerceve'), ac = (id) => { const h = '#ders/' + id; if (location.hash === h) git(); else location.hash = h }, iste = (neresi) => { location.hash = '#iste' + (neresi ? '/' + neresi : '') }, rafa = () => { location.hash = '' }, sesler = () => { location.hash = '#ses' }, claudeye = () => { location.hash = '#claude' }
const renk = (zemin, yazi) => { document.body.style.setProperty('--cz', zemin); document.body.style.setProperty('--cy', yazi); document.body.style.setProperty('--cc', yazi === '#17130f' ? '#17130f' : 'transparent') }
let odakDersi = '', emin = '', eminAn = 0, eminSaati = 0
function birak() {
  const f = $('iframe', cerceve); if (f) try { f.contentWindow.dispatchEvent(new Event('pagehide')); f.contentWindow.speechSynthesis?.cancel() } catch {}
  cerceve.textContent = ''; cerceve.hidden = true; document.body.classList.remove('icerde'); $('#kaldir').hidden = $('#kunyeac').hidden = true; $('#kaldir').removeAttribute('data-soru'); emin = ''; KUNYE.kapat()
}
function git() {
  const [ne, id] = decodeURIComponent(location.hash.slice(1)).split('/'), k = ne === 'ders' && kunyesi(id); birak(); SES.kapat(); CLAUDE.kapat(); $('#claudeac').hidden = $('#sesac').hidden = $('#dosya').hidden = !!k || ['iste', 'ses', 'claude'].includes(ne)
  const AYARLI = { ses: ['#sesac', 'Seslendirme', SES], claude: ['#claudeac', 'Claude', CLAUDE] }[ne]
  if (AYARLI) { odakDersi = AYARLI[0]; document.title = $('#ad').textContent = AYARLI[1]; $('#don').hidden = false; $('#raf').inert = true; $('#raf').hidden = true; scrollTo(0, 0); return AYARLI[2].ac() }
  if (!k && ne !== 'iste') { document.title = $('#ad').textContent = 'Teachmehow'; $('#don').hidden = true; $('#raf').inert = false; $('#raf').hidden = false; HAZIRLA.ciz(); kur(true); if (odakDersi) (typeof odakDersi === 'string' ? $(odakDersi) : odakDersi)?.focus({ preventScroll: true }); if (typeof odakDersi !== 'string') scrollTo(0, 0); odakDersi = ''; return }
  odakDersi = k ? `[data-id="${CSS.escape(k.id)}"]` : '#iste'; if (k && AYAR.son !== k.id) ayarla({ son: k.id }); if (k && yeniMi(k)) ayarla({ gorulen: [...(AYAR.gorulen || []), k.id] }); if (k) HAZIRLA.acildi(k.id)
  document.body.classList.add('icerde'); $('#raf').inert = true; $('#raf').hidden = true; $('#don').hidden = false; cerceve.hidden = false; const f = yap('iframe'); let sayfa = 'iste/index.html' + (id ? '#' + id : '')
  if (k) { SES.dersAcildi(); renk(k.oynatici === 'cocuk' ? '#2a303b' : '#17130f', '#fff'); f.className = k.oynatici; sayfa = `oynatici/${k.oynatici === 'cocuk' ? 'cocuk' : 'yetiskin'}.html?ders=${encodeURIComponent(k.id)}`; $('#kunyeac').hidden = false; $('#kaldir').hidden = !eklendi(k.id); kaldirYaz(k.id) } else { renk(RENK.yetiskin, '#17130f'); f.onload = () => TMH.hazir() }
  document.title = f.title = k ? k.baslik : 'Ders iste'; $('#ad').textContent = k ? k.baslik : ''; f.src = sayfa; cerceve.append(f)
}
$('#don').onclick = rafa; $('#sesac').onclick = () => sesler(); $('#claudeac').onclick = claudeye; addEventListener('hashchange', git)

// ---- dosyadan ders: önce çekirdek imzasına bakar (imza.rs), sonra içi denetlenir (kunye.js), sonra künyesi gösterilir; rafa ancak kişi isteyince girer.
// Aynı kimlikli ders varsa yenisi yerine geçer, değişmeyen adımların ilerlemesi durur; eskisi yenisini ezemez
const KUNYE = KunyePenceresi({ yap, RENK })
const RED = {
  degil: 'Bu bir Teachmehow ders dosyası değil.', imzasiz: 'Bu ders dosyası eski biçimde, imzası yok; eklenmedi. Dersi hazırlayandan yeni dosyasını isteyin.', yarim: 'Bu dosya yarım inmiş; eklenmedi. Dosyayı yeniden indirip ekleyin.', degismis: 'Bu ders dosyası hazırlandıktan sonra değiştirilmiş; eklenmedi. Dersi hazırlayandan aslını isteyin.',
  yabanci: 'Bu ders dosyasının imzası tanınmıyor; eklenmedi. Dersi hazırlayandan isteyin; uygulamanız eskiyse önce onu güncelleyin.', yeni: 'Bu ders uygulamanın daha yeni bir sürümünü istiyor; eklenmedi. Uygulamayı güncelleyip dosyayı yeniden ekleyin.', buyuk: 'Bu dosya bir ders için çok büyük; eklenmedi.', icerik: 'Bu dersin içi eksik ya da kurallara uymuyor; eklenmedi. Dersi hazırlayana haber verin.',
  saklama: 'Ders bu Mac’e yazılamadı. Diskte yer açıp dosyayı yeniden ekleyin.', anahtarsiz: 'Uygulamanın bu deneme sürümü ders dosyası açamıyor.',
}
let dosyaNo = 0
async function dosyaAl(f) {
  if (!f) return; if (!cagir) return haber('Ders dosyası yalnız uygulamada eklenir.'); if (f.size > 32 << 20) return haber(RED.buyuk); const bu = ++dosyaNo
  try {
    const dosya = new Uint8Array(await f.arrayBuffer()), { kunye, ders } = await cagir('ders_bak', dosya), kusur = Kunye.kunyeKusuru(kunye) || Kunye.kusur(JSON.parse(ders)); if (kusur) throw { tur: 'icerik', soz: kusur }; if (bu !== dosyaNo) return
    const k = rafla(kunye), once = kunyesi(k.id), dosyadaki = once && eklendi(k.id) ? once.kunye.paketlendi : ''
    if (dosyadaki && dosyadaki === kunye.paketlendi) return haber(`“${k.baslik}” zaten rafınızda.`, 'Aç', () => ac(k.id))
    if (once && Kunye.sira(once.kunye, kunye) > 0) return haber(`Bu dosyadaki ders raftakinden eski; eklenmedi. Raftaki ${KUNYE.gun(once.denetim)} tarihinde denetlendi.`)
    if (!await KUNYE.goster({ kunye, dosyadan: true, onceki: once?.kunye, ekle: true })) return; await cagir('ders_ekle', dosya); await raflari()
    if (k.istek && HEPSI().some(r => r.id === k.istek && r.ders !== k.id)) { localStorage.setItem('tmh-panel', JSON.stringify(HEPSI().map(r => r.id === k.istek ? { ...r, durum: 'bitti', ders: k.id } : r))); kaydet('tmh-panel') }
    if (!location.hash) kur(true); else if (acik() === k.id) git(); else $('iframe', cerceve)?.contentWindow.dispatchEvent(new Event('raf')); SES.yenile(k.id); CLAUDE.yenile(k.id); haber(`“${k.baslik}” ${once ? 'yenilendi' : 'rafa eklendi'}.`, 'Aç', () => ac(k.id))
  } catch (h) { console.error('ders dosyası:', h?.tur || '', h?.soz || h); haber(RED[h?.tur] || RED.icerik) }
}
const kunyeAc = async (id) => { const k = kunyesi(id); if (k) KUNYE.goster({ kunye: k.kunye, dosyadan: eklendi(id), kendi: k.kendi, ders: k.kunye.hazirlik?.notlar?.length ? await dersAl(id).catch(() => null) : null }) }
$('#kunyeac').onclick = () => { const k = kunyesi(acik()); if (k) kunyeAc(k.id) }
const secici = $('#secici'), dosyaSec = () => secici.click(); secici.onchange = () => { dosyaAl(secici.files[0]); secici.value = '' }; $('#dosya').onclick = dosyaSec
const dosyali = (e) => [...(e.dataTransfer?.types || [])].includes('Files'); let birakSaati = 0
addEventListener('dragover', (e) => { if (!dosyali(e)) return; e.preventDefault(); $('#birak').hidden = false; clearTimeout(birakSaati); birakSaati = setTimeout(() => { $('#birak').hidden = true }, 250) }); addEventListener('drop', (e) => { if (!dosyali(e)) return; e.preventDefault(); $('#birak').hidden = true; dosyaAl(e.dataTransfer.files[0]) })
// kaldırmadan önce bir kez daha sorar; soru o derse bağlıdır, çift tıklama onay sayılmaz. İlerleme durur. Uygulamayla gelen dersin yenisi kaldırılınca eskisi geri gelir
const acik = () => decodeURIComponent(location.hash).split('/')[1] || '', kaldirYaz = (id) => { $('#kaldir').toggleAttribute('data-soru', !!id && emin === id); $('#kaldir').textContent = id && emin === id ? kunyesi(id)?.kendi && !HAZIRLA.dersin(id) ? 'Kalıcı silinsin mi? Evet' : 'Emin misiniz? Evet' : gelen(id) ? 'Eski sürüme dön' : 'Raftan kaldır' }
$('#kaldir').onclick = async () => {
  const id = acik(), k = kunyesi(id), eski = !!gelen(id); if (!k) return; if (emin !== id) { emin = id; eminAn = performance.now(); clearTimeout(eminSaati); eminSaati = setTimeout(() => { emin = ''; kaldirYaz(acik()) }, 6000); return kaldirYaz(id) } if (performance.now() - eminAn < 600) return
  emin = ''; try { await cagir('ders_kaldir', { id }); await raflari(); await HAZIRLA.yenile(); SES.yenile(id); CLAUDE.yenile(id); if (acik() === id) rafa(); else if (!location.hash) kur(true); haber(eski ? `“${kunyesi(id)?.baslik || k.baslik}” uygulamayla gelen sürümüne döndü.` : `“${k.baslik}” raftan kaldırıldı. ${HAZIRLA.dersin(id) ? 'Yeniden koymak ücretsiz.' : 'İlerlemeniz duruyor.'}`, HAZIRLA.dersin(id) && 'Geri koy', () => HAZIRLA.rafaKoy(HAZIRLA.dersin(id))) } catch { haber('Ders kaldırılamadı.') }
}

// ---- yazının büyüklüğü: pencere düğmeleri büyümediği için çubuk aynı kalır
const ORAN = [.8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2], yakinlas = (o) => { ayarla({ yakin: o }); kok.style.setProperty('--yakin', o); $('iframe', cerceve)?.contentDocument?.documentElement.style.setProperty('--yakin', o); cagir?.('yakinlik', { oran: o }).catch(() => {}) }, adim = (n) => yakinlas(ORAN[Math.min(ORAN.length - 1, Math.max(0, ORAN.reduce((e, o, i) => Math.abs(o - AYAR.yakin) < Math.abs(ORAN[e] - AYAR.yakin) ? i : e, 0) + n))])
const IS = { raf: rafa, iste: () => iste(), ses: sesler, claude: claudeye, dosya: dosyaSec, yakin: () => adim(1), uzak: () => adim(-1), gercek: () => yakinlas(1) }
cekirdek?.event.listen('menu', ({ payload }) => IS[payload]?.())
// menüsü olmayan sistemlerde aynı kısayollar (Mac'te bunları menü karşılar)
const MAC = /Mac/.test(navigator.platform), TUS = { 1: 'raf', n: 'iste', ',': 'ses', o: 'dosya', '+': 'yakin', '=': 'yakin', '-': 'uzak', 0: 'gercek' }, tus = (e) => { if ((cekirdek && MAC) || !(e.ctrlKey || e.metaKey) || e.altKey || !TUS[e.key.toLowerCase()]) return; e.preventDefault(); IS[TUS[e.key.toLowerCase()]]() }; addEventListener('keydown', tus)

// ---- görüşler: derslerde söylenenler. Yetişkinin sözü, "kullanma" denmedikçe sonraki derslerde kullanılır; çocuğun sözü yalnız veli izin verirse
const KARAR = 'tmh-gorus-karari', karari = (id, soz) => { const k = oku(KARAR, {})[id]; return k?.soz === soz ? k.izin : null }
// görüşün sonraki derste ne olduğu: söz değiştiyse eski sonuç ona ait değildir
const SONUC = 'tmh-gorus-sonucu', sonuclari = (id, soz) => { const s = oku(SONUC, {})[id]; return s?.soz === soz && Array.isArray(s.sonuc) ? s.sonuc : [] }
const sonucYaz = (kosu, gelenler, giden) => { const H = oku(SONUC, {}); for (const g of gelenler) { const soz = giden?.[g.yerel]; if (!soz) continue; const e = H[g.yerel]?.soz === soz ? H[g.yerel] : { soz, sonuc: [] }; e.sonuc = [...e.sonuc.filter(x => x.kosu !== kosu.kosu || x.ne !== g.ne), { kosu: kosu.kosu, durum: g.durum || '', ders: kosu.ad, ne: g.ne || '', soz: g.soz && g.soz !== soz ? g.soz : '' }]; H[g.yerel] = e } localStorage.setItem(SONUC, JSON.stringify(H)); kaydet(SONUC) }
const gorusler = () => dersler().flatMap(k => Object.entries(oku('tmh-' + k.id, null)?.gorus || {}).filter(([, x]) => x?.soz && Object.keys(x.v || {}).length).map(([yer, x]) => { const id = `${k.id}|${yer}`, cocuk = k.oynatici === 'cocuk', c = karari(id, x.soz); return { id, ders: k.baslik, yer: x.ad || '', kitle: k.kitle, soz: x.soz, tarih: x.t ? new Date(x.t).toLocaleDateString('sv-SE') : '', cocuk, izin: c ?? !cocuk, silindi: !cocuk && c === false ? 'kullanıcı kaldırdı' : '', sonuc: sonuclari(id, x.soz) } }))
const gorusKarari = (id, izin) => { const g = gorusler().find(x => x.id === id); if (!g) return; localStorage.setItem(KARAR, JSON.stringify({ ...oku(KARAR, {}), [id]: { soz: g.soz, izin } })); kaydet(KARAR) }

// çerçevedeki sayfaların uygulamadan isteyebildikleri (kopru.js)
// konudaki ders: istek ekranı, elde olan dersi yeniden istetmesin
const konuDersi = (konu, kitle) => { const k = konu && dersler().find(k => k.konu === konu && k.kitle === kitle); return k ? { id: k.id, baslik: k.baslik } : null }
let sonAdres = '', sonAn = 0  // çift tıklama iki sekme açmasın
const disAc = (url) => { const an = performance.now(); if (url === sonAdres && an - sonAn < 1000) return; sonAdres = url; sonAn = an; if (cagir) cagir('dis_ac', { url }).catch(h => { console.error(h); haber('Bağlantı açılamadı.') }); else open(url, '_blank', 'noopener') }
const SES = Seslendirme({ cagir, oku, yaz: (ad, o) => { localStorage.setItem(ad, JSON.stringify(o)); kaydet(ad) }, haber, yap, uyu, KITLE, RENK, dersler, dersAl, disAc, git: sesler })
const CLAUDE = ClaudeBaglantisi({ cagir, haber, yap, KITLE, RENK, dersler, dersAl, disAc, dersAc: ac, hazirlama: () => HAZIRLA })
// ---- ders hazırlamak (hazirla.js): rafta bir işin yerine götürmek, biten dersi rafa almak, istek ekranına haber vermek
const rafGoster = (yer) => { const e = yer || $('#hazirlanan'); e.tabIndex = -1; if (location.hash) { odakDersi = e; rafa() } else { scrollTo(0, 0); e.scrollIntoView({ block: 'nearest' }); e.focus({ preventScroll: true }) } }
const icerdekine = (ad, detail) => $('iframe', cerceve)?.contentWindow.dispatchEvent(new CustomEvent(ad, { detail }))
// akışa giden görüşler: kullanılmasına izin verilenler. `yerel`, sonucun hangi görüşe ait olduğunu bulmaya yarar, akış görmez
async function kosuGorusleri() {
  const G = gorusler().filter(g => g.izin), D = new Map(); for (const d of new Set(G.map(g => g.id.split('|')[0]))) D.set(d, await dersAl(d).catch(() => null))
  return G.map((g, n) => { const d = g.id.split('|')[0], x = D.get(d); return { id: 'g' + String(n + 1).padStart(3, '0'), ders: g.ders, konu: x?.kart?.konu || kunyesi(d)?.konu || '', kitle: g.kitle, duzey: x?.kitle?.duzey || '', yer: g.yer || 'Dersin tamamı', soz: g.soz, tarih: g.tarih, kisi: 'bu Mac', yerel: g.id } })
}
const HAZIRLA = Hazirlama({
  cagir, dinle: cekirdek && ((ad, f) => cekirdek.event.listen(ad, f)), haber, yap, RENK, AYAR, ayarla, disAc, claude: () => CLAUDE, gorusler: kosuGorusleri, sonucYaz, rafGoster, dersAc: ac, kunyeAc, isteAc: iste,
  olcul: () => { if (!$('#raf').hidden) kur() },
  dersleriOku: async (k) => {
    await raflari(); if (k?.istek && HEPSI().some(r => r.id === k.istek && r.ders !== k.ders)) { localStorage.setItem('tmh-panel', JSON.stringify(HEPSI().map(r => r.id === k.istek ? { ...r, durum: 'bitti', ders: k.ders } : r))); kaydet('tmh-panel') }
    if (k?.ders) { SES.yenile(k.ders); CLAUDE.yenile(k.ders) } if (!location.hash) kur(true)
  },
  // saniyede bir gelen ilerleme listeyi baştan çizdirmez, yalnız yazısını değiştirir
  degisti: (yeniHal) => { if (yeniHal && !location.hash) kur(true); else for (const b of document.querySelectorAll('#istekler [data-istek]')) { const r = HEPSI().find(x => x.id === b.dataset.istek), e = $('.d', b), s = r && istekDurumu(r); if (s && e.textContent !== s) e.textContent = s } if (yeniHal) { icerdekine('raf'); if (!$('#baglanti').hidden) CLAUDE.ciz() } else { icerdekine('hazirlama'); if (!$('#baglanti').hidden) CLAUDE.aylik() } },
  // istek artık bir dersin isteğidir: formda aynı yazı durup ikinci kez başlatılmasın
  // gereksiz: yarım kalan aynı ders sürdürüldü, yeni istek ayrıca hazırlatılmasın diye listeden kalkar
  basladi: (istek, gereksiz) => { if (!istek) return; if (gereksiz) { localStorage.setItem('tmh-panel', JSON.stringify(HEPSI().map(r => r.id === istek ? { ...r, silindi: 'yarım kalan ders sürdürüldü' } : r))); kaydet('tmh-panel'); icerdekine('raf'); if (!location.hash) kur(true) } if (oku('tmh~istek-taslagi', null)?.istek === istek) localStorage.removeItem('tmh~istek-taslagi'); icerdekine('basladi', istek) },
})
window.TMH = { yakin: () => AYAR.yakin, ses: SES, claude: CLAUDE, claudeBagla: claudeye, disAc, kaydet, dersAl, ac, iste, renk, tus, istegin, istekDurumu, istekKosusu, hazirla: HAZIRLA.hazirla, hazirlaGoster: HAZIRLA.goster, konuDersi, gorusler, gorusKarari, dosyaAl, hazir: () => { const f = $('iframe', cerceve); if (!f) return; f.classList.add('acik'); if (!HAZIRLA.acikMi()) f.contentWindow.focus() }, acilamadi: (h) => { console.error('ders açılamadı:', h?.tur || h?.message || h); const d = yap('div', 'acilmadi'); d.append(yap('h2', '', 'Ders açılamadı'), yap('p', '', h?.tur ? acilmaz(h.tur) : 'Uygulamayı kapatıp yeniden açın. Yine açılmazsa dersi hazırlayana haber verin; ilerlemeniz duruyor.')); cerceve.replaceChildren(d); if (h?.tur) raflari().catch(() => {}) } }

if (new URLSearchParams(location.search).get('tema') === 'koyu') kok.dataset.tema = 'koyu'
if (AYAR.yakin !== 1) { kok.style.setProperty('--yakin', AYAR.yakin); cagir?.('yakinlik', { oran: AYAR.yakin }).catch(() => {}) }
await HAZIRLA.yenile(); await raflari().catch(h => { console.error(h); haber('Dersler okunamadı. Uygulamayı kapatıp yeniden açın.', '', null, true) }); await document.fonts.load('700 40px "Barlow Condensed"').catch(() => {}); await document.fonts.load('800 40px Grandstander', 'şğı').catch(() => {}); git()
// tam ekranda pencere düğmeleri kalkar, çubuktaki yerleri de kapanır
const tamMi = () => cekirdek?.window.getCurrentWindow().isFullscreen().then(t => kok.toggleAttribute('data-tam', t)).catch(() => {}), boyla = () => { if (!$('#raf').hidden) kur() }; let bekle = 0, sonra = 0; addEventListener('resize', () => { cancelAnimationFrame(bekle); bekle = requestAnimationFrame(boyla); clearTimeout(sonra); sonra = setTimeout(() => { boyla(); tamMi() }, 120) }); tamMi()
cagir?.('goster').catch(() => {})
})()
