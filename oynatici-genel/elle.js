// Elle yapma etkinlikleri (çocuk): paylaştırma, gruplama, Mino'nun işini düzeltme, yazdığını oynatma, deneyip görme, şartlı küme kurma.
// Ders yalnız sayıları, nesneyi, kişileri verir (plandaki q.elle); dağılımı, kalanı, şartın tutup tutmadığını ve çözümü kod hesaplar (elle-hesap.js).
// Etkinlik kalıbı etkinlik.js ile aynıdır: { el, fazlar:[{ hazir, kontrol, coz, hak, ac }], tus, sil, sok, durum }. kabuk.soyle(hal, baş, sözler) alttaki sözü yazar, kabuk.oynandi() eski sözü kaldırır.
{
// kişi yüzleri: payı az kalan gülümsemez. Hatayı söz değil sahne gösterir
const yuz = (ad) => (Resim[ad] || '').replace(/<path d="M26 42q6 5 12 0"([^>]*)\/>/, '<path class="gulen" d="M26 42q6 5 12 0"$1/><path class="duz" d="M27 44.500h10"$1/>')
const buyuk = (s) => s ? s[0].toLocaleUpperCase('tr') + s.slice(1) : s, bagli = (t) => t.replace(/ ([∩∪]) /g, '\u00a0$1\u00a0')
// tabaktaki nesneler bir bakışta sayılacak biçimde durur (zardaki gibi)
const DIZ = { 1: [[0, 0]], 2: [[-.52, 0], [.52, 0]], 3: [[0, -.5], [-.54, .42], [.54, .42]], 4: [[-.52, -.52], [.52, -.52], [-.52, .52], [.52, .52]], 5: [[-.76, -.76], [.76, -.76], [0, 0], [-.76, .76], [.76, .76]], 6: [[-1.02, -.52], [0, -.52], [1.02, -.52], [-1.02, .52], [0, .52], [1.02, .52]], 7: [[0, 0], [-1.02, 0], [1.02, 0], [-.51, -.9], [.51, -.9], [-.51, .9], [.51, .9]] }
const GEN = { 1: 1.5, 2: 2.3, 3: 2.35, 4: 2.7, 5: 3.15, 6: 3.5, 7: 3.3 }, genisligi = (n) => GEN[n] || Math.ceil(Math.sqrt(n)) * 1.32
const dizilis = (n) => DIZ[n] || (() => { const c = Math.ceil(Math.sqrt(n)), r = Math.ceil(n / c); return Array.from({ length: n }, (_, i) => [(i % c) - (c - 1) / 2, Math.floor(i / c) - (r - 1) / 2]) })()
const izgara = (n) => { const c = n <= 3 ? n : Math.ceil(Math.sqrt(n)); return [c, Math.ceil(n / c)] }, zemini = (nesne, no) => /^(fidan|çiçek)$/.test(nesne) ? 'bahce' : ['ortu', 'pembe', 'mavi'][no % 3]

/* Nesne tahtası. mod: 'paylastir' (kap sayısı belli), 'grupla' (bir kaba kaç sığdığı belli), 'oto' (kod dağıtır, çocuk sayıları değiştirir).
   Dokunma: kaba dokununca ortadan bir tane gider. Sürükleme: her yerden her yere. tasiyarak: kaptaki nesneye dokunmak onu eline almaktır (düzeltme işi). */
function Tahta({ mod, nesne, adet = 0, kisiler = [], kapSayisi = 0, kapasite = 0, kap = 'tabak', baslangic = [], tasiyarak = false, zemin = 'ortu', soyle = () => {}, oynadi = () => {} }) {
  const el = yap('div', `tahta ${mod} z-${zemin}`), orta = yap('div', 'orta'), kaplar = yap('div', 'kaplar'), K = [], O = [], gecmis = [], [ka] = Elle.KAPLAR[kap]
  let kilit = mod === 'oto', bitti = false, secili = null, gelis = 0; el.append(orta, kaplar)
  const icinde = (k) => O.filter(o => o.yer === k).sort((a, b) => a.gelis - b.gelis), say = (k) => O.reduce((t, o) => t + (o.yer === k), 0), sayilar = () => K.map((_, k) => say(k))
  function kapEkle(kisi) {
    const k = K.length, b = yap(mod === 'oto' ? 'div' : 'button', 'kap'), alan = yap('span', mod === 'grupla' || kap !== 'tabak' ? 'kasa k-' + kap : 'tabak'), rozet = yap('span', 'rozet'); b.dataset.k = k; rozet.setAttribute('aria-hidden', 'true')
    if (kisi) { const y = yap('span', 'yuz'); y.innerHTML = yuz(kisi); b.append(y) } if (mod === 'grupla') { alan.style.setProperty('--kc', izgara(kapasite)[0]); for (let i = 0; i < kapasite; i++) alan.append(yap('i', 'goz2')) }
    b.append(alan, rozet); if (kisi) b.append(yap('span', 'kisi', kisi)); if (mod !== 'oto') { b.onclick = () => ver(k); b.onkeydown = (e) => { if (e.key === 'Delete') { e.preventDefault(); cikar(k) } } }
    kaplar.append(b); K.push({ b, alan, rozet, ad: kisi || `${k + 1}. ${kap}` }); return k
  }
  function nesneEkle() { const e = yap('span', 'n'); e.innerHTML = Resim[nesne] || ''; const o = { e, yer: -1, no: O.length, gelis: 0 }; O.push(o); el.append(e); surukle(o); return o }
  const kutu = (e) => { let x = 0, y = 0, c = e; while (c && c !== el) { x += c.offsetLeft; y += c.offsetTop; c = c.offsetParent } return { x, y, w: e.offsetWidth, h: e.offsetHeight } }
  // kaplar çoğalınca tahtayı doldurmasın: ortadaki nesnelere yer kalacak kadar küçülürler
  function sigdir() {
    kaplar.style.removeProperty('--en'); const T = el.clientHeight, H = kaplar.offsetHeight, a = K[0].alan, sira = new Set(K.map(k => k.b.offsetTop)).size, en = T * (sira > 1 ? .66 : .62); if (H <= en || !a.offsetHeight) return
    const pay = (H - sira * a.offsetHeight) / sira, boy = Math.max(26, en / sira - pay); kaplar.style.setProperty('--en', Math.floor(a.offsetWidth * boy / a.offsetHeight) + 'px')
  }
  // ortadaki her nesnenin kendi yeri vardır: biri gidince ötekiler kıpırdamaz
  function yerles() {
    if (!el.clientWidth || !K.length) return; sigdir(); const A = kutu(orta), N = O.length, C = sayilar(), D = K.map(k => kutu(k.alan)), d0 = D[0]
    let s = Math.min(72, Math.sqrt(A.w * A.h / Math.max(N, 6)) * .9), c = Math.max(1, Math.floor(A.w / s)); while (s > 18 && Math.ceil(N / c) * s > A.h + 2) { s -= 1; c = Math.max(1, Math.floor(A.w / s)) } const satir = Math.ceil(N / c), [kc, kr] = izgara(kapasite || 1)
    const enCok = Math.max(1, ...C, mod === 'paylastir' ? Math.ceil(N / K.length) : 0), sk = mod === 'grupla' ? Math.min(d0.w / kc, d0.h / kr) * .9 : Math.min(56, d0.w / genisligi(enCok))
    const koy = (o, x, y, b, don = 0) => { o.x = x; o.y = y; if (!o.tut) { o.e.style.width = o.e.style.height = b + 'px'; o.e.style.transform = `translate(${x}px,${y}px) rotate(${don}deg)` } }
    const L = icinde(-1); if (bitti || mod === 'oto') { const kac = Math.max(1, L.length), r = kac * 40 > A.w ? Math.min(3, Math.ceil(kac * 40 / A.w)) : 1, c2 = Math.ceil(kac / r), b = Math.min(s, 52, A.w / c2 / 1.08, A.h / r / 1.05); L.forEach((o, i) => { const n = Math.min(c2, kac - Math.floor(i / c2) * c2); koy(o, A.x + (A.w - n * b * 1.08) / 2 + (i % c2) * b * 1.08, A.y + (A.h - r * b * 1.05) / 2 + Math.floor(i / c2) * b * 1.05, b) }) }
    else L.forEach(o => { const i = o.no, r = Math.floor(i / c), n = r === satir - 1 ? N - r * c : c, sol = (A.w - n * s) / 2; koy(o, A.x + sol + (i % c) * s + ((i * 37) % 11 - 5) * s * .012, A.y + (A.h - satir * s) / 2 + r * s + ((i * 23) % 9 - 4) * s * .016, s * .94, (i * 53) % 30 - 15) })
    K.forEach((k, i) => {
      const I = icinde(i), d = D[i], n = I.length
      if (mod === 'grupla') I.forEach((o, j) => koy(o, d.x + (j % kc + .5) * d.w / kc - sk / 2, d.y + (Math.floor(j / kc) + .5) * d.h / kr - sk / 2, sk)); else { const Y = dizilis(n); I.forEach((o, j) => koy(o, d.x + d.w / 2 + Y[j][0] * sk - sk / 2, d.y + d.h / 2 + Y[j][1] * sk - sk / 2, sk)) }
      k.rozet.textContent = n; k.b.classList.toggle('dolu', mod === 'grupla' && n === kapasite); k.b.classList.toggle('az', mod === 'paylastir' && n < Math.max(...C)); if (k.b.tagName === 'BUTTON') k.b.setAttribute('aria-label', `${k.ad}: ${n} ${nesne}`)
    })
    el.classList.toggle('ortabos', !L.length)
  }
  const sec = (o) => { secili = o; O.forEach(x => x.e.classList.toggle('secili', x === o)); el.classList.toggle('tutuyor', !!o) }, titre = (b) => { b.classList.remove('titre'); void b.offsetWidth; b.classList.add('titre') }
  const sira = (k) => { const c = el.clientWidth && el.clientWidth < 500 ? 6 : 9; kaplar.style.setProperty('--k', k <= c ? k : Math.ceil(k / Math.ceil(k / c))) }
  const tasi = (o, k) => { if (o.yer === k) return; gecmis.push([o, o.yer]); o.yer = k; o.gelis = ++gelis }
  // boş bir kap hep hazır durur: kaç kap gerektiğini ekran söylemez
  const sonra = () => { sec(null); if (mod === 'grupla' && !bitti && !K.some((_, i) => !say(i)) && say(-1)) kapEkle(); yerles(); oynadi() }
  function ver(k, o = secili) {
    if (kilit) return; if (mod === 'grupla' && say(k) >= kapasite && o?.yer !== k) { titre(K[k].b); return soyle('uyari', '', [`Bu ${kap} doldu. Boş ${kap} yanında duruyor.`]) }
    // seçilen yoksa kaba en yakın duran gider
    if (!o) { const d = kutu(K[k].alan); o = icinde(-1).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0] } if (!o) return soyle('uyari', '', ['Ortada hiç kalmadı.'])
    tasi(o, k); sonra()
  }
  const cikar = (k) => { if (kilit) return; const o = icinde(k).at(-1); if (o) { tasi(o, -1); sonra() } }
  function surukle(o) {
    let bx, by, oynar
    o.e.onpointerdown = (e) => { if (kilit || e.button) return; bx = e.clientX; by = e.clientY; oynar = false; o.tut = true; try { o.e.setPointerCapture(e.pointerId) } catch {} e.preventDefault() }
    o.e.onpointermove = (e) => { if (!o.tut) return; const dx = e.clientX - bx, dy = e.clientY - by; if (!oynar && Math.hypot(dx, dy) < 7) return; oynar = true; o.e.classList.add('ucan'); o.e.style.transform = `translate(${o.x + dx}px,${o.y + dy}px) scale(1.15)`; const h = kapBul(e.clientX, e.clientY); K.forEach((k, i) => k.b.classList.toggle('ustunde', i === h)) }
    const birak = (e) => {
      if (!o.tut) return; o.tut = false; o.e.classList.remove('ucan'); K.forEach(k => k.b.classList.remove('ustunde'))
      if (!oynar) return e.type === 'pointerup' ? dokun(o) : yerles()
      const k = e.type === 'pointerup' ? kapBul(e.clientX, e.clientY) : null; if (k === null || k === o.yer) return yerles(); if (k < 0) { tasi(o, -1); return sonra() } if (mod === 'grupla' && say(k) >= kapasite) { yerles(); return ver(k, o) } tasi(o, k); sonra()
    }
    o.e.onpointerup = birak; o.e.onpointercancel = birak
  }
  // parmağın bırakıldığı yer: kap (hemen yanı da olur), orta (-1), dışarısı (null)
  function kapBul(x, y) { const r = el.getBoundingClientRect(); if (x < r.left - 24 || x > r.right + 24 || y < r.top - 24 || y > r.bottom + 24) return null; let en = -1, u = 14; K.forEach((k, i) => { const b = k.b.getBoundingClientRect(), z = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)); if (z < u) { u = z; en = i } }); return en }
  function dokun(o) { if (o.yer < 0) return sec(secili === o ? null : o); if (secili && secili !== o) return ver(o.yer); if (tasiyarak) return sec(secili === o ? null : o); ver(o.yer, null) }
  orta.onclick = () => { if (!kilit && secili && secili.yer >= 0) { tasi(secili, -1); sonra() } }
  if (mod === 'oto') orta.append(yap('span', 'ortaad', 'Artan'))
  if (mod === 'paylastir') { const n = kisiler.length || kapSayisi; kaplar.style.setProperty('--k', n); for (let i = 0; i < n; i++) kapEkle(kisiler[i]) } else if (mod === 'grupla') for (let i = 0; i < Math.max(1, baslangic.length); i++) kapEkle(); for (let i = 0; i < adet; i++) nesneEkle()
  // Mino'nun koydukları: ortada kalanlar baştaki yerlerinde dursun diye sondan alınır
  { let j = O.length - 1; baslangic.forEach((n, k) => { for (let i = 0; i < n && j >= 0; i++) { O[j].yer = k; O[j--].gelis = ++gelis } }); if (mod === 'grupla' && baslangic.length && !K.some((_, i) => !say(i))) kapEkle() }
  const ro = new ResizeObserver(() => yerles()); ro.observe(el); requestAnimationFrame(yerles)
  return {
    el, K, O, say, sayilar, ver, cikar, yerles, titre, sec, ka,
    geri: () => { if (kilit) return; const g = gecmis.pop(); if (g) { g[0].yer = g[1]; g[0].gelis = ++gelis; sec(null); yerles(); oynadi() } },
    sok: () => ro.disconnect(),
    // iş bitti: boş kaplar kalkar, artanlar bir araya gelir
    bitir: () => { kilit = bitti = true; sec(null); O.forEach(o => { o.tut = false }); el.classList.add('bitti'); if (mod === 'grupla') { const B = new Set(K.filter((_, i) => !say(i))); B.forEach(x => x.b.remove()); const kal = K.filter(x => !B.has(x)), no = new Map(kal.map((x, i) => [K.indexOf(x), i])); O.forEach(o => { if (o.yer >= 0) o.yer = no.get(o.yer) }); K.splice(0, K.length, ...kal) } K.forEach(k => { if (k.b.tagName === 'BUTTON') k.b.tabIndex = -1 }); yerles() },
    // oto: n nesneyi k kaba kod dağıtır
    dagit: (n, k) => { el.classList.remove('serili'); while (K.length < k) kapEkle(); while (K.length > k) K.pop().b.remove(); while (O.length < n) nesneEkle().e.classList.add('yeni'); while (O.length > n) O.pop().e.remove(); const q = Math.floor(n / k); O.forEach((o, i) => { o.yer = i < q * k ? i % k : -1; o.gelis = i; o.e.style.transitionDelay = Math.min(i * 14, 260) + 'ms' }); sira(k); yerles(); O.forEach(o => o.e.classList.remove('yeni')) },
    // oto: n nesne ortada, k boş kap; sonra m tanesi uçup gider
    ser: (n, k) => { el.classList.add('serili'); while (K.length < k) kapEkle(); while (K.length > k) K.pop().b.remove(); while (O.length < n) nesneEkle(); while (O.length > n) O.pop().e.remove(); O.forEach(o => { o.yer = -1; o.e.style.transitionDelay = '0ms' }); sira(k); yerles() },
    // oto: hepsi ilk kaba yığılır, ötekiler boş kalır
    yig: () => { O.forEach((o, i) => { o.yer = 0; o.gelis = i; o.e.style.transitionDelay = Math.min(i * 14, 260) + 'ms' }); yerles(); K.slice(1).forEach(x => titre(x.b)) },
    ucur: (m) => { O.splice(O.length - m, m).forEach((o, i) => { o.e.style.transitionDelay = i * 90 + 'ms'; o.e.classList.add('gitti'); setTimeout(() => o.e.remove(), 900 + i * 90) }); setTimeout(yerles, 650) },
    // çözüm: kod kendisi yerleştirir
    cozum: () => { O.forEach(o => { o.yer = -1 }); const b = mod === 'grupla' ? kapasite : K.length, q = Math.floor(O.length / b); if (mod === 'grupla') while (K.length < q) kapEkle(); O.forEach((o, i) => { if (i < q * b) { o.yer = mod === 'grupla' ? Math.floor(i / b) : i % b; o.gelis = ++gelis } }) },
  }
}

// İş bitince sonucun yazısı: ya söz ("5 kasa doldu, 2 fidan kaldı") ya bölme işareti (22 ÷ 4 = 5 kalan 2). İşaret derste öğretilmeden görünmez (q.elle.isaretli).
// yazdir: iki sayının yeri boştur, çocuk tahtaya bakıp rakamlara dokunarak doldurur
function sonucYazisi(q, { bos = false } = {}) {
  const x = q.elle, s = Elle.sonuc(q), kap = Elle.kap(q), kim = Elle.kisiler(q).length, d = yap('div', 'denklem' + (x.isaretli ? '' : ' sozlu')), P = [], sayi = (v, yer) => { const b = yap(bos && yer !== undefined ? 'button' : 'b', bos && yer !== undefined ? 'yazyeri' : '', bos && yer !== undefined ? '' : String(v)); return b }
  const parca = (once, v, alt, yer) => { const p = yap('span', 'par2'); if (once) p.append(yap('em', '', once)); const y = yap('span', 'say2'), b = sayi(v, yer); y.append(b, yap('small', '', alt)); p.append(y); d.append(p); P.push(p); return b }
  const ortak = q.tur === 'grupla' ? `dolu ${kap}` : kim ? 'herkese' : `her ${Elle.KAPLAR[kap][0]}`; let Y
  if (x.isaretli) { parca('', s.adet, x.nesne); parca('÷', s.bolen, q.tur === 'grupla' ? `her ${Elle.KAPLAR[kap][1]}` : kim ? 'kişi' : kap); Y = [parca('=', s.bolum, ortak, 0), parca('kalan', s.kalan, 'artan', 1)] } else Y = [parca('', s.bolum, q.tur === 'grupla' ? `${kap} doldu` : kim ? 'herkese düştü' : `her ${Elle.KAPLAR[kap][0]} düştü`, 0), parca('', s.kalan, `${x.nesne} kaldı`, 1)]
  P.forEach((p, i) => bos ? p.classList.add('geldi') : setTimeout(() => p.classList.add('geldi'), 350 + i * 420)); return { el: d, Y, D: [s.bolum, s.kalan] }
}
// ikinci aşama: sonucu çocuk yazar. Yanlışta sayması gereken yer parlar
function yazmaAsamasi(kok, T, q, E) {
  const s = Elle.sonuc(q), kap = Elle.kap(q); let Z, deger = ['', ''], etkin = 0, kapali = false, R
  const ciz = () => Z.Y.forEach((b, i) => { b.textContent = deger[i] || '\u00a0'; b.classList.toggle('etkin', i === etkin && !kapali); b.setAttribute('aria-label', `${b.nextSibling.textContent}: ${deger[i] || 'boş'}`) }), bas = (n) => { if (kapali) return; if (deger[etkin].length < 2) deger[etkin] = deger[etkin] === '0' ? String(n) : deger[etkin] + n; ciz() }, sil = () => { if (!kapali) { deger[etkin] = deger[etkin].slice(0, -1); ciz() } }
  const parlat = (ne) => { T.el.classList.remove('bak-kap', 'bak-orta'); void T.el.offsetWidth; T.el.classList.add(ne) }, kapat = () => { kapali = true; deger = Z.D.map(String); ciz(); Z.Y.forEach(b => { b.classList.add('tamam'); b.disabled = true }); R.remove(); T.el.classList.add('sayili'); T.el.classList.remove('bak-kap', 'bak-orta') }
  return {
    hak: 3, azNot: 'İki boş yere de sayı yaz.', hazir: () => { const i = deger.indexOf(''); if (i >= 0) { etkin = i; ciz() } return i < 0 },
    ac() { Z = sonucYazisi(q, { bos: true }); Z.Y.forEach((b, i) => { b.onclick = () => { etkin = i; ciz() } }); R = yap('div', 'rakamlar'); for (const r of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) { const b = yap('button', 'rk', String(r)); b.onclick = () => bas(r); R.append(b) } const g = yap('button', 'rk sil', 'Sil'); g.onclick = sil; R.append(g); kok.append(Z.el, R); E.dugme = 'Kontrol et'; E.rakam = bas; E.sil = sil; E.yaz = (a, b) => { deger = [String(a), String(b)]; ciz() }; ciz() },
    kontrol() {
      const [a, b] = deger.map(Number), da = a === s.bolum, db = b === s.kalan; if (da && db) { kapat(); return { tamam: true, bas: 'Doğru yazdın.', not: '' } }
      if (!da) { etkin = 0; parlat('bak-kap') } else { etkin = 1; parlat('bak-orta') } if (!da) deger[0] = ''; if (!db) deger[1] = ''; ciz()
      const not = a === s.kalan && b === s.bolum ? 'İki sayının yeri karışmış. Altlarındaki yazıya bak.' : !da ? (q.tur === 'grupla' ? `Dolan ${kap} sayısını say, içindekileri değil.` : `Yalnız bir ${Elle.KAPLAR[kap][1]}kileri say.`) : 'Ortada kalanları say.'; return { tamam: false, not }
    }, coz: kapat,
  }
}

const aritmetik = (mod) => (a, q, kabuk) => {
  // bir kaba kaç tane sığdığı belli (grupla) ya da kaç kişi olduğu belli (paylastir); q.elle.baslangic varsa Mino'nun yanlış dağıtımı düzeltilir
  const x = q.elle, s = Elle.sonuc(q), kap = Elle.kap(q), [ka] = Elle.KAPLAR[kap], kim = Elle.kisiler(q), B = Elle.basla(q), grup = mod === 'grupla', el = yap('div', 'elle'), yardim = yap('button', 'elleyardim', `${x.kapasite} tanesini birden koy`); let kapali = false, kez = 0
  const T = Tahta({ mod, nesne: x.nesne, adet: x.adet, kisiler: kim, kapSayisi: s.bolen, kapasite: grup ? x.kapasite : 0, kap, baslangic: B, tasiyarak: B.length > 0, zemin: zemini(x.nesne, kabuk.no?.() || 0), soyle: kabuk.soyle, oynadi: () => { kabuk.oynandi(); yardimYaz() } })
  // iki kabı elle dolduran çocuk gerisini kap kap alabilir: tek tek saymaktan gruba geçiş
  const yardimYaz = () => { const C = T.sayilar(); yardim.hidden = !grup || kapali || C.filter(n => n === x.kapasite).length < 2 || T.say(-1) < x.kapasite || C.some(n => n && n < x.kapasite) }; el.append(T.el); if (grup) { yardim.hidden = true; yardim.onclick = () => { const k = T.sayilar().findIndex(n => !n); if (k >= 0) for (let i = 0; i < x.kapasite; i++) setTimeout(() => T.ver(k, null), i * 110) }; el.append(yardim) }
  const kapat = (goster) => { kapali = true; yardim.remove(); if (goster) T.cozum(); T.bitir(); if (goster || !x.yazdir) { T.el.classList.add('sayili'); el.append(sonucYazisi(q).el) } }
  const bas = grup ? `${s.bolum} ${kap} doldu${s.kalan ? `, ${s.kalan} ${x.nesne} kaldı` : ', hiç artmadı'}.` : s.kalan ? `${kim.length ? 'Herkeste' : `Her ${Elle.KAPLAR[kap][1]}`} ${s.bolum} tane, ortada ${s.kalan} tane.` : `${kim.length ? 'Herkeste' : `Her ${Elle.KAPLAR[kap][1]}`} ${s.bolum} tane, hiç artmadı.`
  const E = {
    el, dugme: 'Bitti', tus: (n) => T.K[n - 1] && T.ver(n - 1), sil: T.geri, sok: T.sok, durum: () => ({ T, ...s }), fazlar: [{
      hak: 5, hazir: () => T.sayilar().some(Boolean), azNot: `Bir ${x.nesne} tutup ${ka} taşı ya da ${ka} dokun.`,
      kontrol() {
        const C = T.sayilar(), orta = T.say(-1)
        if (grup) {
          const yarim = C.findIndex(n => n > 0 && n < x.kapasite); if (yarim >= 0) { T.titre(T.K[yarim].b); return { tamam: false, not: orta >= x.kapasite - C[yarim] ? `Bir ${kap} yarım kaldı. Ortada onu dolduracak kadar var.` : `Bir ${kap} dolmadı. Dolmayanı saymıyoruz: içindekileri dışarı taşı.` } }
          if (orta >= x.kapasite) return { tamam: false, not: `Ortada ${orta} tane duruyor. Bir ${kap} daha dolar mı?` }
        } else {
          const m = Math.max(...C); if (C.some(n => n < m)) { if (++kez > 1) T.el.classList.add('sayili'); C.forEach((n, i) => { if (n < m) T.titre(T.K[i].b) }); return { tamam: false, not: kez > 1 ? 'Sayılara bak: hepsinde aynı sayı olsun.' : kim.length ? 'Yüzlere bak. Gülmeyenin tabağı ötekilerle aynı mı?' : `Titreyen ${kap} ötekilerle aynı mı?` } }
          if (orta >= s.bolen) return { tamam: false, not: `Hepsinde ${m} tane var. Ortada ${orta} tane duruyor. Birer tane daha verebilir misin?` }
        }
        kapat(false); return x.yazdir ? { tamam: true, bas: 'Dağıtma bitti.', not: 'Şimdi tahtaya bak, say ve yaz.' } : { tamam: true, bas, not: '' }
      }, coz: () => kapat(true) }],
  }
  if (x.yazdir) E.fazlar.push(yazmaAsamasi(el, T, q, E)); return E
}

Object.assign(Etkinlik, {
  grupla: aritmetik('grupla'), paylastir: aritmetik('paylastir'),
  // çocuk işlemi kartlarla dizer, sahne yazdığını yapar: yanlış diziliş çarpı işareti değil, yanlış sofra getirir. Denemek hak düşürmez
  yazoynat(a, q, kabuk) {
    const x = q.elle, n = x.adet, k = Elle.bolen(q), ne = x.nesne, kap = Elle.kap(q), [, kapta, kaplar] = Elle.KAPLAR[kap], el = yap('div', 'elle dizoyna'), T = Tahta({ mod: 'oto', nesne: ne, kap, zemin: zemini(ne, kabuk.no?.() || 0) }), ust = yap('div', 'yazust'), yerler = yap('div', 'yazyer'), kartlar = yap('div', 'yazkart'), oyna = yap('button', 'oynat', 'Oynat'); let Y = [null, null, null], saat = [], bitti = false, surer = false
    const KART = karistir([String(n), String(k), '÷', '×', '−'].map(e => ({ e }))).map(z => { const b = yap('button', 'yazk' + (/\d/.test(z.e) ? '' : ' isaretli'), z.e); b.setAttribute('aria-label', { '÷': 'bölü', '×': 'çarpı', '−': 'eksi' }[z.e] || z.e); b.onclick = () => { if (bitti || surer) return; const j = Y.indexOf(z.e); if (j >= 0) Y[j] = null; else { const i = Y.indexOf(null); if (i < 0) return; Y[i] = z.e } kabuk.oynandi(false); ciz() }; kartlar.append(b); return { ...z, b } })
    const YER = Y.map((_, i) => { const b = yap('button', 'yazbos'); b.onclick = () => { if (!bitti && !surer && Y[i]) { Y[i] = null; kabuk.oynandi(false); ciz() } }; yerler.append(b); return b }), sonra = (ms, f) => saat.push(setTimeout(f, ms))
    const ciz = () => { YER.forEach((b, i) => { b.textContent = Y[i] || ''; b.classList.toggle('dolu', !!Y[i]); b.setAttribute('aria-label', Y[i] || 'boş yer') }); KART.forEach(z => z.b.classList.toggle('alindi', Y.includes(z.e))); oyna.disabled = Y.includes(null) || surer }
    // sahneyi yazılan sayılar kurar; ne olduğunu Mino söyler, doğrusunu söylemez
    oyna.onclick = () => {
      if (oyna.disabled || bitti) return; const [u, i, v] = Y, s = +u, t = +v; if (!/[÷×−]/.test(i) || !s || !t) return kabuk.soyle('uyari', '', ['İşaret iki sayının arasına girer. Kartları yeniden diz.'])
      surer = true; ciz(); T.ser(i === '×' ? n : s, i === '÷' ? t : k); const de = (ms, bas, soz) => sonra(ms, () => { surer = false; ciz(); kabuk.soyle('ipucu', bas, [soz, a.ipucu]) })
      if (i === '−') { if (t > s) return de(700, 'Olmadı', `${s} ${ne} var. ${t} tane alınamaz.`); sonra(700, () => T.ucur(t)); return de(2100, `${t} ${ne} gitti`, `${s - t} ${ne} kaldı ama ${kaplar} boş duruyor.`) }
      if (i === '×') { sonra(700, () => T.yig()); return de(1900, `${s} × ${t} = ${s * t}`, `Her ${kapta} ${n} ${ne} olmalıydı. Burada yalnız ${n} ${ne} var, öteki ${kaplar} boş kaldı.`) }
      sonra(700, () => T.dagit(s, t)); if (s === n) { bitti = true; return sonra(1900, () => { T.el.classList.add('bitti'); kabuk.kontrol() }) } de(1700, `${t} ${kap} geldi`, `${buyuk(ne)} yalnız ${s} tane, ${kaplar} boş kaldı.`)
    }
    ust.append(yerler, oyna); el.append(ust, kartlar, T.el); T.ser(n, k); requestAnimationFrame(() => T.ser(n, k)); ciz()
    return { el, aninda: true, tus: (j) => KART.find(z => z.e === String(j))?.b.click(), sil: () => { const i = Y.findLastIndex(Boolean); if (i >= 0) YER[i].click() }, sok: () => { saat.forEach(clearTimeout); T.sok() }, durum: () => ({ T, KART, oyna, yaz: (L) => { Y = [...L]; ciz() } }), fazlar: [{ hak: 99, hazir: () => bitti, kontrol: () => ({ tamam: true, bas: `${n} ÷ ${k} = ${n / k}`, not: '' }), coz: () => {} }] }
  },
  // sayıları çocuk değiştirir, kod dağıtır; kartlar (istenen kalanlar) sırasız yanar, birçok doğru cevap vardır
  dene(a, q, kabuk) {
    const x = q.elle, ne = x.nesne, kap = Elle.kap(q), el = yap('div', 'elle dene'), H = yap('div', 'hedefler'), T = Tahta({ mod: 'oto', nesne: ne, kap, zemin: zemini(ne, kabuk.no?.() || 0) }), P = yap('div', 'ayarlar'); let N = x.adet, K = x.kap_sayisi, saat = 0, bosuna = 0, bitti = false
    const kart = Elle.sonuc(q).kalanlar.map(r => { const d = yap('div', 'hedefkart'), n = yap('small', '', 'nasıl?'); d.append(yap('b', '', r ? `${r} ${ne} artsın` : 'Hiç artmasın'), n); H.append(d); return { r, d, n, oldu: null } })
    const cumle = yap('p', 'canli'), ayar = (ad, al, koy, [alt, ust]) => { const d = yap('div', 'ayar'), az = yap('button', 'art', '−'), cok = yap('button', 'art', '+'), b = yap('b', ''), o = yap('span', 'ayaroku'); o.append(b, yap('span', '', ad)); az.setAttribute('aria-label', `${ad} azalt`); cok.setAttribute('aria-label', `${ad} artır`); const bas = (f) => { const v = Math.min(ust, Math.max(alt, al() + f)); if (v !== al()) { kabuk.oynandi(); koy(v); ciz(true) } }; az.onclick = () => bas(-1); cok.onclick = () => bas(1); d.append(az, o, cok); P.append(d); return () => { b.textContent = al(); az.disabled = al() <= alt; cok.disabled = al() >= ust } }
    const yaz = [ayar(ne, () => N, v => { N = v }, Elle.ADET), ayar(kap, () => K, v => { K = v }, Elle.KAP)]; cumle.setAttribute('role', 'status'); el.append(H, T.el, cumle, P)
    // bir sayının üstünden hızla geçmek kartı yakmaz: durunca yanar
    // hiçbir kaba nesne düşmeyen dağıtım bölme gibi görünmez: orada kart yanmaz
    const bak = () => { if (N < K) return kabuk.soyle('uyari', '', [`${buyuk(Elle.KAPLAR[kap][2])} boş kaldı. Her ${Elle.KAPLAR[kap][0]} en az bir ${ne} düşsün.`]); const r = N % K, z = kart.find(c => c.r === r && !c.oldu); if (z) { z.oldu = [N, K]; z.d.classList.add('yandi'); z.n.textContent = `${N} ${ne}, ${K} ${kap}`; bosuna = 0; if (kart.every(c => c.oldu)) { bitti = true; kabuk.kontrol() } else kabuk.soyle('iyi', 'Bir kart yandı', [`${N} ${ne}, ${K} ${kap}: ${r ? `${r} tane arttı` : 'hiç artmadı'}.`]) } else if (++bosuna >= 7 && !bitti) { bosuna = 0; kabuk.soyle('ipucu', 'Bir ipucu', [a.ipucu]) } }
    function ciz(oynandi) { const pay = Math.floor(N / K), r = N % K; T.dagit(N, K); yaz.forEach(f => f()); cumle.textContent = ''; cumle.append(yap('span', '', `Her ${Elle.KAPLAR[kap][1]} ${pay}`), yap('span', r ? 'artan' : '', r ? `kalan ${r}` : 'kalan yok')); clearTimeout(saat); if (oynandi && !bitti) saat = setTimeout(bak, 750) }
    ciz(false)
    return { el, aninda: true, tus: () => {}, sok: () => { clearTimeout(saat); T.sok() }, durum: () => ({ N, K, kart, git: (n, k) => { kabuk.oynandi(); N = n; K = k; ciz(true) } }), fazlar: [{ hak: 99, hazir: () => bitti, kontrol: () => ({ tamam: true, bas: kart.length > 2 ? 'Üç kart da yandı!' : 'İki kart da yandı!', not: '' }), coz: () => {} }] }
  },
  // iki kümeyi şartları sağlayacak biçimde çocuk kurar; küme yazısı her hareketle değişir, birçok doğru cevap vardır
  kur(a, q, kabuk) {
    const K = q.kumeler.map(k => ({ ...k, elemanlar: [] })), s = sema(K), el = yap('div', 'elle kur'), tepsi = yap('div', 'tepsi'), sartlar = yap('div', 'hedefler'), yazi = canliKume(['A', 'B', 'A ∩ B', 'A ∪ B'].filter(z => !/[∩∪]/.test(z) || gecti(z.match(/[∩∪]/)[0], kabuk)), K), sol = yap('div', 'kursol'), resimli = cizili(q.tepsi), P = q.tepsi.map(e => ({ e: String(e), el: ek(String(e), 'button', resimli), yer: null })); let secili = null, bitti = false, saat = 0, bosuna = 0; const EN_AZ = (Elle.kurCoz(q) || [0]).reduce((t, v) => t + v, 0)
    const S = q.sartlar.map(z => { const d = yap('div', 'hedefkart'), n = yap('small'); d.append(yap('b', '', Elle.sartSozu(z, q.birim)), n); sartlar.append(d); return { ...z, d, n } })
    const sec = (o) => { if (bitti && o) return; secili = o; P.forEach(z => z.el.classList.toggle('secili', z === o)); el.classList.toggle('tutuyor', !!o) }, koy = (o, y) => { if (bitti) return; o.yer = y; (y ? s.yer[y] : tepsi).append(o.el); sec(null); kabuk.oynandi(); hesap(true) }
    function hesap(oynandi) {
      K.forEach(k => { k.elemanlar = P.filter(p => p.yer?.includes(k.ad)).map(p => p.e) }); yazi.ciz(); S.forEach(z => { const v = Kume.deger(z.ifade, K); z.tamam = v === z.deger; z.n.textContent = `şimdi ${v}`; z.d.classList.toggle('yandi', z.tamam) })
      if (oynandi && !bitti && S.every(z => z.tamam)) { bitti = true; saat = setTimeout(() => kabuk.kontrol(), 450) }
      // doğrusuna yetecek hamleden sonra hâlâ tutmuyorsa Mino ipucunu söyler: bu adımda "Kontrol et" yok, yoksa ipucu hiç görünmez
      else if (oynandi && !bitti && ++bosuna >= EN_AZ + 3) { bosuna = EN_AZ - 3; kabuk.soyle('ipucu', 'Bir ipucu', [a.ipucu]) }
    }
    P.forEach(o => { const b = o.el; tepsi.append(b); let bas = null
      b.onpointerdown = (e) => { if (e.button || bitti) return; bas = { x: e.clientX, y: e.clientY, surer: false }; try { b.setPointerCapture(e.pointerId) } catch {} }
      b.onpointermove = (e) => { if (!bas) return; const dx = e.clientX - bas.x, dy = e.clientY - bas.y; if (!bas.surer && Math.hypot(dx, dy) > 7) { bas.surer = true; b.classList.add('ucan') } if (bas.surer) b.style.transform = `translate(${dx}px,${dy}px) scale(1.1)` }
      b.onpointerup = b.onpointercancel = (e) => { if (!bas) return; const v = bas.surer; bas = null; b.style.transform = ''; b.classList.remove('ucan'); if (!v) return; b.dataset.surdu = '1'; setTimeout(() => delete b.dataset.surdu, 60); if (e.type === 'pointerup') { const y = s.nerede(e.clientX, e.clientY); koy(o, y && y !== 'dis' ? y : null) } }
      b.onclick = (e) => { e.stopPropagation(); if (b.dataset.surdu) return; if (secili && secili !== o && o.yer) return koy(secili, o.yer); sec(secili === o ? null : o) }
    })
    s.el.onclick = (e) => { if (!secili) return; const y = s.nerede(e.clientX, e.clientY); koy(secili, y && y !== 'dis' ? y : null) }; tepsi.onclick = () => { if (secili?.yer) koy(secili, null) }
    const dug = yap('div', 'gizlidugme'); [['A', 'Yalnız A'], ['AB', 'İkisinin ortası'], ['B', 'Yalnız B'], ['', 'Tepsi']].forEach(([y, ad]) => { const b = yap('button', '', ad); b.dataset.yer = y; b.onclick = () => secili && koy(secili, y || null); dug.append(b) }); sol.append(s.el, tepsi, dug); const sag = yap('div', 'kursag'); sag.append(sartlar, yazi.el); el.append(sol, sag); hesap(false)
    return { el, aninda: true, tus: () => {}, sok: () => clearTimeout(saat), durum: () => ({ P, S, koy }), fazlar: [{ hak: 99, hazir: () => bitti, kontrol: () => ({ tamam: true, bas: S.length > 2 ? 'Üç şart birden tuttu!' : 'İki şart birden tuttu!', not: '' }), coz: () => {} }] }
  },
})
}
