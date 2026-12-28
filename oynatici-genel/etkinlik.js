// Genel hazır etkinlikler. Doğruluğu burada kod denetler; ders dosyası yalnızca içerik verir.
// Her etkinlik { el, fazlar:[{ hazir(), kontrol() -> {tamam, not}, coz(), ac?() }], tus?(sayi), odak?() } döndürür. Kabuk en çok iki deneme verir.
const yap = (etiket, sinif, icerik) => { const e = document.createElement(etiket); if (sinif) e.className = sinif; if (icerik != null) e.textContent = icerik; if (etiket === 'button') e.type = 'button'; return e }
const karistir = (L) => { const a = L.map((x, i) => i); do { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } } while (a.length > 2 && a.every((x, i) => x === i)); return a.map(i => ({ ...L[i], asil: i })) }

const Etkinlik = {
  // ---- tek doğru: tıklamak yeter
  sec(a, q, kabuk) {
    const el = yap('div', 'siklar'); el.setAttribute('role', 'group')
    const L = karistir(a.secenekler).map((x, j) => { const b = yap('button', 'sik'); b.append(yap('kbd', '', j + 1), yap('span', '', x.metin)); b.onclick = () => { if (!b.disabled) { sec = { ...x, b }; kabuk.kontrol() } }; el.append(b); return { ...x, b } }); let sec = null
    const kapat = () => L.forEach(x => { x.b.disabled = true; if (x.dogru) x.b.classList.add('dogru') })
    return { el, aninda: true, tus: (n) => L[n - 1]?.b.click(), odak: () => L[0].b.focus(), fazlar: [{
      tekHak: L.length < 3, hazir: () => !!sec,
      kontrol() { const x = sec; sec = null; if (x.dogru) { kapat(); return { tamam: true, not: x.donut } } x.b.disabled = true; x.b.classList.add('yanlis'); return { tamam: false, not: x.donut } },
      coz: kapat }] }
  },

  // ---- doğru olanların hepsi
  cok(a) {
    const el = yap('div', 'siklar cok')
    const L = karistir(a.secenekler).map((x, j) => { const b = yap('button', 'sik'); b.setAttribute('aria-pressed', 'false'); b.append(yap('kbd', '', j + 1), yap('span', '', x.metin)); b.onclick = () => { if (!b.disabled) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true') }; el.append(b); return { ...x, b } })
    const S = (x) => x.b.getAttribute('aria-pressed') === 'true', kapat = () => L.forEach(x => { x.b.disabled = true; x.b.classList.add(x.dogru ? 'dogru' : S(x) ? 'yanlis' : 'sonuk'); x.b.lastChild.append(yap('small', '', x.donut)) })
    return { el, tus: (n) => L[n - 1]?.b.click(), odak: () => L[0].b.focus(), fazlar: [{
      hazir: () => L.some(S),
      kontrol() { const e = L.filter(x => x.dogru && !S(x)).length, f = L.filter(x => !x.dogru && S(x)).length; if (!e && !f) { kapat(); return { tamam: true, not: '' } } return { tamam: false, not: [e ? `${e} doğru seçenek eksik.` : '', f ? `${f} seçenek fazladan işaretli.` : ''].filter(Boolean).join(' ') } },
      coz: kapat }] }
  },

  // ---- parçaları kutulara ayırma: sürükle, ya da sıradaki parça için kutuya tıkla / kutu numarasına bas
  siniflandir(a) {
    const el = yap('div', 'ayir'), havuz = yap('div', 'havuz'), kutular = yap('div', 'kutular'); kutular.style.setProperty('--n', a.kutular.length)
    const K = a.kutular.map((k, j) => { const d = yap('div', 'kutu'), bas = yap('button', 'kutubas'); bas.append(yap('kbd', '', j + 1), yap('b', '', k.ad)); if (k.aciklama) bas.append(yap('small', '', k.aciklama)); const ic = yap('div', 'kutuic'); d.append(bas, ic); bas.onclick = () => { if (secili) koy(secili, j) }; d.ondragover = (e) => { e.preventDefault(); d.classList.add('ustunde') }; d.ondragleave = () => d.classList.remove('ustunde'); d.ondrop = (e) => { e.preventDefault(); d.classList.remove('ustunde'); if (tutulan) koy(tutulan, j) }; kutular.append(d); return { ...k, d, ic } })
    let secili = null, tutulan = null, bitti = false
    const P = karistir(a.parcalar).map(p => { const b = yap('button', 'parca'); b.append(yap('span', '', p.metin)); b.draggable = true; const o = { ...p, b, yer: -1 }; b.onclick = () => { if (bitti || o.kilit) return; if (o.yer >= 0) { o.yer = -1; havuz.append(b) } sec(o) }; b.ondragstart = (e) => { if (bitti || o.kilit) return e.preventDefault(); tutulan = o; sec(o); e.dataTransfer.setData('text/plain', p.metin) }; b.ondragend = () => { tutulan = null }; havuz.append(b); return o })
    havuz.ondragover = (e) => e.preventDefault(); havuz.ondrop = () => { if (tutulan) { tutulan.yer = -1; havuz.append(tutulan.b) } }
    const sec = (o) => { secili = o; P.forEach(x => x.b.classList.toggle('secili', x === o)) }, sirada = () => sec(P.find(p => p.yer < 0) || null)
    const koy = (o, j) => { if (bitti || o.kilit) return; o.yer = j; o.b.classList.remove('hatali'); K[j].ic.append(o.b); sirada(); havuz.classList.toggle('bos', !P.some(p => p.yer < 0)) }
    el.append(havuz, kutular); sirada()
    const kapat = () => { bitti = true; P.forEach(p => { const j = K.findIndex(k => k.id === p.kutu), dog = p.yer === j; p.yer = j; K[j].ic.append(p.b); p.b.disabled = true; p.b.draggable = false; p.b.classList.remove('secili', 'hatali'); p.b.classList.add(dog || p.kilit ? 'dogru' : 'tasindi'); p.b.append(yap('small', '', p.neden)) }); havuz.remove(); el.classList.add('bitti') }
    return { el, tus: (n) => { if (secili && K[n - 1]) koy(secili, n - 1) }, odak: () => {}, fazlar: [{
      hazir: () => P.every(p => p.yer >= 0),
      kontrol() { const Y = P.filter(p => K[p.yer].id !== p.kutu); if (!Y.length) { kapat(); return { tamam: true, not: '' } } P.forEach(p => { if (!Y.includes(p)) { p.kilit = true; p.b.classList.add('kilitli') } }); Y.forEach(p => { p.yer = -1; p.b.classList.add('hatali'); havuz.append(p.b) }); havuz.classList.remove('bos'); sirada(); return { tamam: false, not: `${Y.length} parça yanlış kutudaydı, yukarı döndü. Ötekiler doğru.` } },
      coz: kapat }], durum: () => P }
  },

  // ---- sırasıyla tıklayarak dizme
  sirala(a) {
    const el = yap('div', 'siklar sira'), L = karistir(a.ogeler.map(m => ({ metin: m }))).map((x, j) => { const b = yap('button', 'sik'), no = yap('kbd', 'bosno', ''); b.append(no, yap('span', '', x.metin)); const o = { ...x, b, no, sira: 0, j }; b.onclick = () => { if (bitti) return; if (o.sira) { const s = o.sira; L.forEach(y => { if (y.sira >= s) { y.sira = 0 } }) } else o.sira = Math.max(0, ...L.map(y => y.sira)) + 1; ciz() }; el.append(b); return o }); let bitti = false
    const ciz = () => L.forEach(o => { o.no.textContent = o.sira || ''; o.no.classList.toggle('bosno', !o.sira); o.b.classList.toggle('secili', !!o.sira) })
    const kapat = () => { bitti = true; L.sort((x, y) => x.asil - y.asil).forEach((o, i) => { o.sira = i + 1; o.b.disabled = true; o.b.classList.add('dogru'); el.append(o.b) }); ciz() }
    return { el, tus: (n) => L[n - 1]?.b.click(), odak: () => L[0].b.focus(), fazlar: [{
      hazir: () => L.every(o => o.sira),
      kontrol() { const S = [...L].sort((x, y) => x.sira - y.sira); let n = 0; while (n < S.length && S[n].asil === n) n++; if (n === S.length) { kapat(); return { tamam: true, not: '' } } L.forEach(o => { if (o.sira > n) o.sira = 0 }); ciz(); return { tamam: false, not: n ? `İlk ${n} iş doğru sırada. ${hit('Kalanı yeniden sıralayın.', 'Kalanı yeniden sırala.')}` : hit('İlk iş başka biri. Baştan sıralayın.', 'İlk sıraya başka biri gelmeli. Baştan sırala.') } },
      coz: kapat }] }
  },

  // ---- sayı bulma
  hesap(a) { const el = yap('div', 'hesap'); if (a.veriler.length) el.append(veriTablosu(a.veriler)); const s = sayiAlani(hesapla(a.ifade), a.birim, a.cozum); el.append(s.el); return { el, odak: s.odak, fazlar: [s.faz] } },

  // ---- belge inceleme, istenirse sonunda karar
  rapor(a, q, kabuk) {
    const el = yap('div', 'raporalani'), b = yap('div', 'belge'); b.append(yap('span', 'uydurma', 'Uydurma örnek'), yap('h3', '', a.belge.baslik)); const u = yap('dl'); a.belge.ust.forEach(x => u.append(yap('dt', '', x.ad), yap('dd', '', x.deger))); b.append(u)
    const L = a.belge.satirlar.map((x, j) => { const r = yap('button', 'satir'); r.setAttribute('aria-pressed', 'false'); r.append(yap('kbd', '', j + 1), yap('span', 'ad', x.ad), yap('span', 'deger', x.deger), yap('i', 'isaret', '')); r.onclick = () => { if (!r.disabled) r.setAttribute('aria-pressed', r.getAttribute('aria-pressed') !== 'true') }; b.append(r); return { ...x, r } }), S = (x) => x.r.getAttribute('aria-pressed') === 'true'
    const kapat = () => L.forEach(x => { x.r.disabled = true; x.r.classList.add(x.sorunlu ? 'sorunlu' : 'temiz'); if (S(x) !== x.sorunlu) x.r.classList.add('kacan'); x.r.append(yap('small', '', x.neden)) }); el.append(b)
    const F = [{ hazir: () => L.some(S), kontrol() { const e = L.filter(x => x.sorunlu && !S(x)).length, f = L.filter(x => !x.sorunlu && S(x)).length; if (!e && !f) { kapat(); return { tamam: true, not: '' } } return { tamam: false, not: [e ? `Gözden kaçan ${e} satır daha var.` : '', f ? `${hit('İşaretlediğiniz', 'İşaretlediğin')} ${f} satırda sorun yok.` : ''].filter(Boolean).join(' ') } }, coz: kapat }]
    let K = null; if (a.secenekler.length) { K = Etkinlik.sec(a, q, kabuk); F.push({ ...K.fazlar[0], ac() { const d = yap('div', 'karar'); d.append(yap('p', 'altsoru', hit('Kararınız nedir?', 'Kararın ne?')), K.el); el.append(d); d.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }) } }) }
    return { el, tus: (n) => (K && kabuk.faz() === 1 ? K.tus(n) : L[n - 1]?.r.click()), odak: () => L[0].r.focus(), fazlar: F, belge: L }
  },

  // ---- kendi sözüyle cevap: Claude değerlendirir, yoksa öğrenen kendisi karşılaştırır.
  // Claude hata verirse adım bitmez: nedeni yazılır, yazı açık kalır; kişi yeniden değerlendirtir ya da kendisi karşılaştırmayı seçer
  acik(a, q, kabuk) {
    const el = yap('div', 'acik'), t = yap('textarea'); t.rows = 5; t.id = 'acik-' + a.id; t.placeholder = hit('Cevabınızı buraya yazın', 'Cevabını buraya yaz'); t.setAttribute('aria-label', a.soru); t.value = kabuk.taslak(a.id) || ''; t.oninput = () => kabuk.taslak(a.id, t.value); el.append(t); let kendim = false
    return { el, odak: () => t.focus(), dugme: () => kabuk.okuyan?.() ? 'Değerlendir' : 'Karşılaştır', fazlar: [{
      hazir: () => t.value.trim().length >= 15, azNot: hit('En az bir cümle yazın.', 'En az bir cümle yaz.'),
      async kontrol() {
        el.querySelector('.olcut')?.remove(); t.readOnly = true; const s = yap('div', 'olcut'); el.append(s); s.append(yap('p', 'altsoru', hit('Cevabınız okunuyor…', 'Cevabın okunuyor…'))); let niye = ''; const r = kendim ? null : await kabuk.degerlendir(a, t.value).catch((h) => { niye = h?.soz || 'Cevap alınamadı.'; return null }); s.textContent = ''
        if (niye) { const b = yap('button', 'ikinci', hit('Kendim karşılaştırayım', 'Kendim karşılaştırayım')); b.type = 'button'; b.onclick = () => { kendim = true; kabuk.kontrol() }; s.append(yap('p', 'sessiz', `Claude değerlendiremedi. ${niye} ${hit('Yazınız duruyor; yeniden değerlendirtebilir ya da örnek cevapla kendiniz karşılaştırabilirsiniz.', 'Yazın duruyor; yeniden değerlendirtebilir ya da örnek cevapla kendin karşılaştırabilirsin.')}`), b); t.readOnly = false; return { bekle: true } }
        s.append(yap('p', 'altsoru', r ? (r.genel || hit('Cevabınızda aranan noktalar', 'Cevabında aranan noktalar')) : hit('Cevabınızı şu noktalarla karşılaştırın', 'Cevabını şu noktalarla karşılaştır; olanları işaretle')))
        a.olcutler.forEach((o, i) => { const d = yap('label', 'nokta'), x = r?.olcutler?.[i]; if (r) d.append(yap('b', x?.var ? 'var' : 'yok', x?.var ? 'Var' : 'Eksik')); else { const k = yap('input'); k.type = 'checkbox'; d.append(k) } const y = yap('span', '', o.metin); if (x?.not) y.append(yap('small', '', x.not)); d.append(y); s.append(d) })
        const e = yap('div', 'ornek'); e.append(yap('b', '', 'Örnek cevap'), yap('p', '', a.ornek)); s.append(e); return { tamam: true, not: '', acik: true, tam: r ? r.olcutler?.every(x => x.var) : null }
      }, coz() {} }] }
  },

  oku(a) { return { el: null, fazlar: [] } },
}

function veriTablosu(V) { const d = yap('dl', 'veriler'); V.forEach(v => { d.append(yap('dt', '', v.ad), yap('dd', '', v.deger + (v.birim ? ' ' + v.birim : ''))) }); return d }
// cevap kutusu; yaygın sapmaları adıyla söyler. ozel: [{deger, not}] etkinliğe özgü tanınan yanlışlar
function sayiAlani(dogru, birim, cozum, ozel = [], olcum = KT.olcum !== false) {
  const el = yap('div', 'sayi'), l = yap('label'), i = yap('input'); i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Cevap, ' + birim); l.append(i, yap('span', '', birim)); el.append(l); const y = (v, d) => Math.abs(v - d) <= sayiPayi(d, olcum)
  const BAK = hit('bakın.', 'bak.'), ORAN = [[60, 'Saniye ile dakika arasındaki dönüşüme ' + BAK], [1 / 60, 'Saniye ile dakika arasındaki dönüşüme ' + BAK], [10, 'Bir ondalık basamak kaymış.'], [.1, 'Bir ondalık basamak kaymış.'], [100, 'Yüzde ya da birim dönüşümüne ' + BAK], [.01, 'Yüzde ya da birim dönüşümüne ' + BAK], [1000, 'Birim dönüşümüne ' + BAK], [.001, 'Birim dönüşümüne ' + BAK]]
  const kapat = () => { i.value = sayiGoster(dogru); i.readOnly = true; el.classList.add('bitti'); if (cozum) el.append(yap('p', 'cozum', cozum)) }
  return { el, odak: () => i.focus(), giris: i, faz: { hazir: () => isFinite(sayiOku(i.value)), azNot: hit('Bir sayı yazın.', 'Bir sayı yaz.'), kontrol() { const v = sayiOku(i.value); if (y(v, dogru)) { kapat(); return { tamam: true, not: '' } } const o = ozel.find(x => y(v, x.deger)), r = ORAN.find(([k]) => Math.abs(v / dogru - k) < k * .02); i.select(); return { tamam: false, not: o ? o.not : r ? r[1] : v > dogru ? 'Sonuç bundan küçük.' : 'Sonuç bundan büyük.' } }, coz: kapat } }
}
