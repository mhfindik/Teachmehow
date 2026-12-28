// Küme etkinlikleri ve çocuk dersinin öteki etkinlikleri. Doğru cevabı Kume (kume.js) hesaplar.
// Etkinlik kalıbı etkinlik.js ile aynı: { el, fazlar:[{ hazir, kontrol, coz, hak }], tus, durum }
const Resim = DERS.nesneler || {}
// bir tepside ya hepsinin resmi vardır ya hiçbirinin: yarısı resimli tepsi yarım yapılmış gibi duruyordu
const cizili = (L) => L.every(e => Resim[e])
const ek = (e, etiket = 'button', resimli = !!Resim[e]) => { const b = yap(etiket, 'ek ' + (resimli ? 'resimli' : /\p{L}.*\p{L}.*\p{L}|.{5}/u.test(e) ? 'yazi uzun' : 'yazi')); if (resimli) { const i = yap('i'); i.innerHTML = Resim[e]; b.append(i) } b.append(yap('span', '', e)); b.dataset.e = e; return b }
const kumeAdi = (k) => `${k.ad}: ${k.tanim}`

// ---- çember geometrisi (viewBox 760 x 410)
const GEO = {
  iki: { A: [285, 205, 178], B: [475, 205, 178], kutu: { A: [14.5, 24], AB: [39.5, 21], B: [61.5, 24] } },
  tek: { A: [380, 205, 190], kutu: { A: [28, 44] } },
  icice: { B: [380, 205, 196], A: [380, 262, 112], kutu: { A: [28, 44, 46, 38], AB: [28, 44, 46, 38], B: [17, 66, 6, 26] }, gen: [170, 420] },
}
const YOL = { AB: 'M380 54.500A178 178 0 0 1 380 355.500A178 178 0 0 1 380 54.500Z', A: 'M380 54.500A178 178 0 1 0 380 355.500A178 178 0 0 1 380 54.500Z', B: 'M380 54.500A178 178 0 1 1 380 355.500A178 178 0 0 0 380 54.500Z' }
// işaret derste tanıtılmadan ekranda yazmaz: bu adıma kadar (bu adım dâhil) sözü geçti mi?
const gecti = (im, kabuk) => { const n = kabuk?.no?.() ?? -1; return n < 0 || DERS.senaryo.adimlar.slice(0, n + 1).some(a => [...a.metin, a.soru, ...(a.tablo?.satirlar || []).flat()].some(z => String(z).includes(im))) }
// ifade (A ∩ B) sorunun kendisinde yazmıyorsa ekrana da yazılmaz: hangisi olduğunu çocuk bulur
const sorudaVar = (a, ifade) => String(a.soru || '').replace(/\s/g, '').includes(String(ifade).replace(/\s/g, ''))
function sema(K, { boyanir = false, icice = false } = {}) {
  const g = icice ? GEO.icice : K.length > 1 ? GEO.iki : GEO.tek, el = yap('div', 'sema' + (K.length > 1 ? '' : ' tek') + (icice ? ' icice' : '') + (boyanir ? ' solgun' : '')), c = (k, r) => `<circle cx="${g[k][0]}" cy="${g[k][1]}" r="${g[k][2]}" class="halka ${k}"/>`
  const svg = yap('div', 'halkalar'), ic = icice ? `<circle cx="380" cy="205" r="196" class="dolgu B"/><circle cx="380" cy="262" r="112" class="dolgu AB"/>` : K.length > 1 ? ['A', 'B', 'AB'].map(k => `<path d="${YOL[k]}" class="dolgu ${k}"/>`).join('') : `<circle cx="380" cy="205" r="190" class="dolgu A"/>`
  const [vx, vw] = g.gen || [0, 760]; svg.innerHTML = `<svg viewBox="${vx} 0 ${vw} 410" aria-hidden="true">${ic}${boyanir ? ['A', 'AB', 'B'].map(k => `<path d="${YOL[k]}" class="boyali" data-b="${k}"/>`).join('') : ''}${Object.keys(g).filter(k => k.length === 1).map(k => c(k)).join('')}</svg>`; el.append(svg)
  const yer = {}; for (const [k, [x, w, y = 12, h = 76]] of Object.entries(g.kutu)) { if (yer[k]) continue; const d = yap('div', 'bolge b-' + k); d.style.cssText = `left:${x}%;width:${w}%;top:${y}%;height:${h}%`; el.append(d); yer[k] = d } if (icice) yer.A = yer.AB
  K.forEach(k => { const t = yap('p', 'kad k-' + k.ad); t.append(yap('b', '', k.ad), yap('span', '', k.tanim)); el.append(t) })
  const dis = yap('div', 'disari'); dis.append(yap('span', 'dad', 'Dışarısı')); yer.dis = yap('div', 'disic'); dis.append(yer.dis)
  // noktanın hangi bölgeye düştüğü
  const nerede = (x, y) => { const r = svg.getBoundingClientRect(), px = vx + (x - r.left) / r.width * vw, py = (y - r.top) / r.height * 410, d = dis.getBoundingClientRect(); if (y > d.top && y < d.bottom + 20 && x > d.left - 20 && x < d.right + 20) return 'dis'; if (px < -10 || px > 770 || py < -10 || py > 420) return null; const v = K.filter(k => Math.hypot(px - g[k.ad][0], py - g[k.ad][1]) <= g[k.ad][2] + 6).map(k => k.ad).join(''); return v || 'dis' }
  return { el, yer, dis, nerede, svg }
}

// küme yazısı: çocuk elemanı oynattıkça değişir. Doğru ya da yanlış demez, çocuğun kurduğunu yazar
const canliKume = (ifadeler, K) => { const el = yap('div', 'canlikume'), S = ifadeler.map(i => { const p = yap('p'), v = yap('span'); p.append(yap('b', '', i.replace(/ ([∩∪]) /g, '\u00a0$1\u00a0')), document.createTextNode(' = '), v); el.append(p); return [i, v] }); return { el, ciz: () => S.forEach(([i, v]) => { const L = Kume.deger(i, K); v.textContent = L.length ? `{${L.join(', ')}}` : '{\u00a0}' }) } }

// ---- sürükle ya da dokun: parçayı yerine koyma (venn ve kutular aynı motoru kullanır)
// kalan: tepside bırakılanın sayıldığı yer (çemberde "dışarısı"); boşsa her parça elle konur
function yerlestir({ parcalar, yerler, nerede, dogru, adlar, kutla, degisti = () => {}, kalan = '' }) {
  const el = yap('div', 'yerlestir'), tepsi = yap('div', 'tepsi'), P = karistir(parcalar).map(p => ({ ...p, yer: null })); let secili = null, elle = false, bitti = false; el.append(tepsi)
  const sec = (o, e = false) => { secili = o; elle = e; P.forEach(x => x.el.classList.toggle('secili', x === o)); el.classList.toggle('tutuyor', !!o) }
  const koy = (o, y) => { if (bitti || o.kilit) return; o.el.classList.remove('hatali'); o.yer = y && y !== 'tepsi' ? y : null; (o.yer ? yerler[o.yer] : tepsi).append(o.el); sec(o.yer ? P.find(p => !p.yer) || null : null); tepsi.classList.toggle('bos', P.every(p => p.yer)); degisti(P) }
  P.forEach(o => {
    const b = o.el; tepsi.append(b); let bas = null
    b.onpointerdown = (e) => { if (bitti || o.kilit || e.button) return; bas = { x: e.clientX, y: e.clientY, surer: false }; b.setPointerCapture(e.pointerId) }
    b.onpointermove = (e) => { if (!bas) return; const dx = e.clientX - bas.x, dy = e.clientY - bas.y; if (!bas.surer && Math.hypot(dx, dy) > 7) { bas.surer = true; sec(o, true); b.classList.add('ucan') } if (bas.surer) b.style.transform = `translate(${dx}px,${dy}px) scale(1.06)` }
    b.onpointerup = b.onpointercancel = (e) => { if (!bas) return; const s = bas.surer; bas = null; b.style.transform = ''; b.classList.remove('ucan'); if (s && e.type === 'pointerup') { const y = nerede(e.clientX, e.clientY); if (y) koy(o, y); else { if (o.yer) koy(o, null); sec(o, true) } b.dataset.surdu = '1'; setTimeout(() => delete b.dataset.surdu, 60) } }
    b.onclick = (e) => { e.stopPropagation(); if (b.dataset.surdu || bitti || o.kilit) return; if (o.yer && elle && secili && secili !== o) return koy(secili, o.yer); if (o.yer) koy(o, null); sec(o, true) }
  })
  sec(P[0])
  // klavye ve ekran okuyucu için bölge düğmeleri
  const dug = yap('div', 'gizlidugme'); adlar.forEach(([y, ad]) => { const b = yap('button', '', ad); b.dataset.yer = y; b.onclick = () => secili && koy(secili, y); dug.append(b) }); el.append(dug)
  const kapat = () => { bitti = true; sec(null); P.forEach(p => { const d = dogru(p); p.el.classList.remove('hatali'); p.el.classList.add(p.yer === d || p.kilit ? 'dogru' : 'tasindi'); p.yer = d; yerler[d].append(p.el); if (p.el.tagName === 'BUTTON') p.el.tabIndex = -1; if (p.neden) p.el.append(yap('small', '', p.neden)) }); tepsi.remove(); el.classList.add('bitti'); degisti(P); kutla?.() }
  return { el, P, koySecili: (y) => secili && koy(secili, y), tus: () => {}, durum: () => P, fazlar: [{
    hak: 3, hazir: () => kalan ? P.some(p => p.yer) : P.every(p => p.yer), azNot: kalan ? 'Önce birini yerine taşı.' : 'Tepsideki her şeyi bir yere koy.',
    kontrol() { if (kalan) P.filter(p => !p.yer).forEach(p => koy(p, kalan)); const Y = P.filter(p => p.yer !== dogru(p)); if (!Y.length) { kapat(); return { tamam: true, not: '' } } P.forEach(p => { if (!Y.includes(p)) { p.kilit = true; p.el.classList.add('kilitli') } }); Y.forEach(p => { koy(p, null); p.el.classList.add('hatali') }); sec(Y[0]); return { tamam: false, not: Y.length === P.length ? 'Hepsi başka yere gitmeli. Tepsiye geri koydum.' : `${Y.length} tanesi başka yere gitmeli. ${Y.length > 1 ? 'Onları' : 'Onu'} tepsiye geri koydum.` } },
    coz: kapat }] }
}

// ---- çok rakamlı sonuç: çocuk rakamlara dokunarak yazar. Virgül hep durur ki sonucun ondalıklı olup olmadığını düğmeler söylemesin (en küçük kitlede yalnız gerekince)
function tuslu(a, D) {
  const el = yap('div', 'tuslu'), goz = yap('div', 'gosterge'), sayi = yap('b', '', ''), T = yap('div', 'tuslar'); let y = '', bitti = false; goz.append(sayi, yap('span', '', a.birim)); goz.setAttribute('aria-live', 'polite'); if (a.veriler?.length) el.append(veriTablosu(a.veriler)); el.append(goz, T)
  const ciz = () => { sayi.textContent = y || '\u00a0' }, bas = (t) => { if (bitti) return; goz.classList.remove('hatali'); if (t === 'sil') y = y.slice(0, -1); else if (t === ',') { if (y && !y.includes(',')) y += ',' } else if (y.replace(',', '').length < 5) y = y === '0' ? t : y + t; ciz() }
  const L = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ...(KT.id === '7-9' && Number.isInteger(D) ? [] : [',']), '0', 'sil'].map(t => { const b = yap('button', 'rakam', t === 'sil' ? 'Sil' : t); b.dataset.t = t; b.onclick = () => bas(t); T.append(b); return b }); ciz()
  const kapat = (goster) => { bitti = true; y = yazSayi(D, 2); ciz(); goz.classList.add('dogru'); T.remove(); if (goster && a.cozum) el.append(yap('p', 'cozum', a.cozum)) }
  return { el, tus: () => {}, rakam: (n) => bas(String(n)), sil: () => bas('sil'), virgul: () => bas(','), durum: () => ({ D, yaz: (v) => { y = yazSayi(v, 2); ciz() } }), fazlar: [{ hak: 3, hazir: () => isFinite(sayiOku(y)), azNot: 'Rakamlara dokunup sayıyı yaz.', kontrol() { const v = sayiOku(y); if (Math.abs(v - D) < .005) { kapat(); return { tamam: true, not: '' } } goz.classList.add('hatali'); return { tamam: false, not: v > D ? 'Cevap bundan küçük.' : 'Cevap bundan büyük.' } }, coz: () => kapat(true) }] }
}

Object.assign(Etkinlik, {
  venn(a, q, kabuk) {
    const K = q.kumeler, s = sema(K), KK = K.map(k => ({ ...k, elemanlar: [] })), yazi = DERS.tema === 'bahce' || !gecti('{', kabuk) ? null : canliKume(K.length > 1 ? ['A', 'B', ...(gecti('∩', kabuk) ? ['A ∩ B'] : [])] : ['A'], KK), resimli = cizili(q.tepsi), adlar = K.length > 1 ? [['A', 'Yalnız sarı çember'], ['AB', 'Yeşil orta'], ['B', 'Yalnız mavi çember'], ['dis', 'Dışarısı']] : [['A', 'Çemberin içi'], ['dis', 'Dışarısı']]
    const Y = yerlestir({ parcalar: q.tepsi.map(e => ({ e, el: ek(e, 'button', resimli) })), yerler: s.yer, nerede: s.nerede, dogru: (p) => Kume.bolge(p.e, K), adlar, kalan: DERS.tema === 'bahce' ? '' : 'dis', degisti: (P) => { KK.forEach(k => { k.elemanlar = P.filter(p => p.yer && p.yer !== 'dis' && p.yer.includes(k.ad)).map(p => p.e) }); yazi?.ciz(); if (P.some(p => p.yer)) kabuk?.oynandi?.(false) } }), alan = yap('div', 'bahce'); alan.append(s.el, s.dis); Y.el.append(alan); if (yazi) { Y.el.append(yazi.el); yazi.ciz(); Y.el.classList.add('yazili') }
    alan.onclick = (e) => { const y = s.nerede(e.clientX, e.clientY); if (y) Y.koySecili(y) }; return Y
  },
  siniflandir(a) {
    const kutular = yap('div', 'kutular'), yerler = {}; kutular.style.setProperty('--n', a.kutular.length)
    a.kutular.forEach((k, i) => { const d = yap('div', 'kutu r' + i); d.dataset.yer = k.id; d.append(yap('b', '', k.ad)); if (k.aciklama) d.append(yap('small', 'kacik', k.aciklama)); const ic = yap('div', 'kutuic'); d.append(ic); yerler[k.id] = ic; kutular.append(d) })
    const Y = yerlestir({ parcalar: a.parcalar.map(p => { const b = yap('button', 'ek kart'); b.append(yap('span', '', p.metin)); return { ...p, el: b } }), yerler, nerede: (x, y) => document.elementsFromPoint(x, y).map(n => n.closest('.kutu')).find(Boolean)?.dataset.yer || null, dogru: (p) => p.kutu, adlar: a.kutular.map(k => [k.id, k.ad]) }); Y.el.append(kutular)
    kutular.onclick = (e) => { const k = e.target.closest('.kutu'); if (k) Y.koySecili(k.dataset.yer) }; return Y
  },
  // süslü parantezin içine küme yazma. Tepside aynı eleman iki kez durabilir: çocuk "her eleman bir kez yazılır" kuralını yanlış yapabildiği yerde öğrenir
  liste(a, q) {
    const H = Kume.deger(q.hedef, q.kumeler), el = yap('div', 'yazma'), satir = yap('p', 'yazim'), ic = yap('span', 'ic'), tepsi = yap('div', 'tepsi'); if (DERS.tema !== 'bahce') { const d = yap('p', 'tanimlar'); q.kumeler.forEach(k => { const z = yap('span', 'k-' + k.ad); z.append(yap('b', '', k.ad), document.createTextNode(' ' + k.tanim)); d.append(z) }); el.append(d) } satir.append(...(DERS.tema === 'bahce' || sorudaVar(a, q.hedef) ? [yap('b', '', q.hedef + ' =')] : []), yap('span', 'par', '{'), ic, yap('span', 'par', '}')); el.append(satir, tepsi); let Y = [], bitti = false, bosOnay = false
    const resimli = cizili(q.tepsi), T = karistir(q.tepsi.map(e => ({ e }))).map(o => { o.el = ek(o.e, 'button', resimli); o.el.onclick = () => { if (bitti) return; Y = Y.includes(o) ? Y.filter(x => x !== o) : [...Y, o]; bosOnay = false; ciz() }; tepsi.append(o.el); return o })
    const ciz = (sinif = {}) => { ic.textContent = ''; Y.forEach((o, i) => { if (i) ic.append(yap('span', 'vir', ', ')); const b = yap('button', 'yaz ' + (sinif[o.e] || ''), o.e); b.onclick = () => o.el.click(); ic.append(b) }); if (!Y.length) ic.append(yap('span', 'bosluk', bitti ? ' ' : '     ')); T.forEach(t => { t.el.classList.toggle('alindi', Y.includes(t)); t.el.setAttribute('aria-pressed', Y.includes(t)) }) }
    const kapat = () => { const S = {}, V = Y.map(o => o.e); H.forEach(e => { S[e] = V.includes(e) ? 'dogru' : 'tasindi' }); Y = [...Y.filter((o, i) => H.includes(o.e) && V.indexOf(o.e) === i), ...H.filter(e => !V.includes(e)).map(e => T.find(t => t.e === e))]; bitti = true; ciz(S); tepsi.remove(); el.classList.add('bitti') }; ciz()
    return { el, tus: () => {}, durum: () => ({ H, T }), fazlar: [{
      hak: 3, hazir: () => Y.length > 0 || bosOnay || (bosOnay = true, false), azNot: 'Parantezin içi boş. Boş kalsın istiyorsan bir daha bas. Eleman yazmak için karta dokun.',
      kontrol() { const V = Y.map(o => o.e), f = V.filter(e => !H.includes(e)).length, e = H.filter(x => !V.includes(x)).length, iki = V.find((x, i) => V.indexOf(x) !== i); if (!f && !e && !iki) { kapat(); return { tamam: true, not: '' } } bosOnay = false; return { tamam: false, not: [iki ? `${iki} iki kez yazıldı.` : '', f ? `${f} tanesi bu kümede olmamalı.` : '', e ? `${e} eleman eksik.` : ''].filter(Boolean).join(' ') } },
      coz: kapat }] }
  },
  // istenen bölgeyi boyama
  boya(a, q, kabuk) {
    const K = q.kumeler, H = Kume.bolgeler(q.hedef), s = sema(K, { boyanir: true }), el = yap('div', 'boyama'), sec = new Set(), [ac, kap] = gecti('{', kabuk) ? '{}' : ['', '']; let bitti = false; if (DERS.tema === 'bahce' || sorudaVar(a, q.hedef)) el.append(yap('p', 'hedef', q.hedef)); el.append(s.el); { const L = [...new Set(K.flatMap(k => k.elemanlar))], resimli = cizili(L); L.forEach(e => s.yer[Kume.bolge(e, K)].append(ek(e, 'span', resimli))) }
    const canli = DERS.tema === 'bahce' ? null : yap('p', 'boyadigin'), ciz = () => { s.svg.querySelectorAll('.boyali').forEach(p => p.classList.toggle('acik', sec.has(p.dataset.b))); if (canli) { const L = [...new Set(K.flatMap(k => k.elemanlar))].filter(e => sec.has(Kume.bolge(e, K))); canli.textContent = `Boyadığın yerde: ${L.length ? ac + L.join(', ') + kap : ac ? '{\u00a0}' : 'daha yok'}` } }, degis = (b) => { if (bitti) return; sec.has(b) ? sec.delete(b) : sec.add(b); kabuk?.oynandi?.(false); ciz() }; if (canli) { el.append(canli); el.classList.add('yazili'); ciz() }
    s.el.onclick = (e) => { const y = s.nerede(e.clientX, e.clientY); if (y && y !== 'dis') degis(y) }
    const dug = yap('div', 'gizlidugme'); [['A', 'Yalnız sarı'], ['AB', 'Yeşil orta'], ['B', 'Yalnız mavi']].forEach(([b, ad]) => { const d = yap('button', '', ad); d.dataset.yer = b; d.onclick = () => degis(b); dug.append(d) }); el.append(dug)
    const kapat = () => { bitti = true; sec.clear(); H.forEach(b => sec.add(b)); ciz(); el.classList.add('bitti') }
    return { el, tus: () => {}, durum: () => ({ H, sec }), fazlar: [{
      hak: 3, hazir: () => sec.size > 0, azNot: 'Boyamak için çemberin bir bölgesine dokun.',
      kontrol() { const f = [...sec].filter(b => !H.includes(b)).length, e = H.filter(b => !sec.has(b)).length; if (!f && !e) { kapat(); return { tamam: true, not: '' } } return { tamam: false, not: f && e ? `${f} yer fazla, ${e} yer eksik.` : f ? (f > 1 ? `${f} bölge fazla boyandı.` : 'Bir bölge fazla boyandı.') : (e > 1 ? `Boyanacak ${e} bölge daha var.` : 'Boyanacak bir bölge daha var.') } },
      coz: kapat }] }
  },
  // satır satır doğru işareti seçme; işareti kod hesaplar
  doldur(a, q) {
    const el = yap('div', 'doldur'), I = a.kutular.map(k => k.id), an = yap('p', 'okunus'); a.kutular.forEach(k => { an.append(yap('b', '', k.ad), yap('span', '', k.aciklama)) }); el.append(an); let bitti = false
    const R = a.parcalar.map(p => { const [sol, sag] = p.metin.split('__').map(s => s.trim()), d = yap('div', 'satir'), l = Resim[sol] || !/[{A-Z∅]/.test(sol[0]) || Resim[sol] ? ek(sol, 'span') : yap('span', 'kume', sol), g = yap('span', 'isaretler'), o = { sol, sag, dogru: Kume.isaret(sol, sag, I, q.kumeler), sec: null, neden: p.neden, d }; o.B = I.map(i => { const b = yap('button', 'isaret', i); b.setAttribute('aria-pressed', 'false'); b.onclick = () => { if (bitti || o.kilit) return; o.sec = i; d.classList.remove('hatali'); o.B.forEach(x => x.setAttribute('aria-pressed', x === b)) }; g.append(b); return b }); d.append(l, g, yap('span', 'kume', sag)); el.append(d); return o })
    const kapat = () => { bitti = true; R.forEach(o => { o.d.classList.remove('hatali'); o.d.classList.add(o.sec === o.dogru ? 'dogru' : 'tasindi'); o.B.forEach((b, i) => { b.disabled = true; b.setAttribute('aria-pressed', I[i] === o.dogru) }); if (o.neden) o.d.append(yap('small', '', o.neden)) }) }
    return { el, tus: () => {}, durum: () => R, fazlar: [{
      hak: 3, hazir: () => R.every(o => o.sec), azNot: 'Her satır için bir işaret seç.',
      kontrol() { const Y = R.filter(o => o.sec !== o.dogru); if (!Y.length) { kapat(); return { tamam: true, not: '' } } R.forEach(o => { if (!Y.includes(o)) { o.kilit = true; o.d.classList.add('kilitli') } else { o.sec = null; o.d.classList.add('hatali'); o.B.forEach(b => b.setAttribute('aria-pressed', 'false')) } }); return { tamam: false, not: Y.length === R.length ? 'Bütün satırlara bir daha bak.' : `${Y.length} satıra bir daha bak. Ötekiler doğru.` } },
      coz: kapat }] }
  },
  // sayı: işlemdeki sayılar küçükse 0-9 düğmeleri, değilse tuş takımı. Yalnız sonuca bakılırsa (6 + 5 - 2) sık yapılan yanlış (11) yazılamaz, düğmeler sonucun tek rakam olduğunu da söyler
  hesap(a, q) {
    const D0 = +hesapla(a.ifade).toFixed(2); if (!Number.isInteger(D0) || D0 > 9 || (DERS.tema !== 'bahce' && (String(a.ifade).match(/\d+(?:[.,]\d+)?/g) || []).reduce((t, v) => t + parseFloat(v.replace(',', '.')), 0) > 9)) return tuslu(a, D0)
    const D = Math.round(D0), el = yap('div', 'sayilar'); let sec = null; const B = [...Array(10).keys()].map(n => { const b = yap('button', 'rakam', n); b.setAttribute('aria-pressed', 'false'); b.onclick = () => { if (b.disabled) return; sec = n; B.forEach(x => x.setAttribute('aria-pressed', x === b)) }; el.append(b); return b }); el.append(yap('span', 'birim', a.birim))
    const kapat = (goster) => { B.forEach((b, n) => { b.disabled = true; b.setAttribute('aria-pressed', n === D); b.classList.toggle('dogru', n === D) }); if (goster && a.cozum) el.append(yap('p', 'cozum', a.cozum)) }
    return { el, tus: () => {}, rakam: (n) => B[n]?.click(), durum: () => ({ D, B }), fazlar: [{ hak: 3, hazir: () => sec !== null, azNot: 'Bir sayı seç.', kontrol() { if (sec === D) { kapat(); return { tamam: true, not: '' } } const f = sec > D; B[sec].disabled = true; B[sec].classList.add('yanlis'); sec = null; B.forEach(x => x.setAttribute('aria-pressed', 'false')); return { tamam: false, not: f ? 'Bundan daha az.' : 'Bundan daha çok.' } }, coz: () => kapat(true) }] }
  },
})
{ const s = Etkinlik.sec; Etkinlik.sec = (a, q, k) => { const E = s(a, q, k); E.fazlar[0].hak = 2; return E }; const c = Etkinlik.cok; Etkinlik.cok = (a, q, k) => { const E = c(a, q, k), f = E.fazlar[0], o = f.kontrol; f.hak = 3; f.azNot = 'En az birini işaretle.'; f.kontrol = () => { const r = o(); r.not = r.not.replace('doğru seçenek eksik', 'doğru satır daha var').replace('seçenek fazladan işaretli', 'işaretin yanlış satırda'); return r }; return E } }
