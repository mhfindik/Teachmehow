// Çocuk dersi oynatıcısı. DERS = { id, plan, senaryo, kart, nesneler, kapsam, kitle }. kitle: yaş grubu ve izinler (ilk küme dersinde yoktur). Mino konuşur, çocuk yapar; her soruda bekler. Cevap, çocuk denemeden ekranda görünmez.
{
// işaretler satır sonunda bölünmesin: A ∩ B hep bir arada
const bagla = (o) => typeof o === 'string' ? o.replace(/(^| )([∩∪∈∉⊂⊄⊆=≠]) (?=[“"'‘])/g, '$1$2\u00a0').replace(/ ([∩∪∈∉⊂⊄⊆=≠]) /g, '\u00a0$1\u00a0').replace(/\{ \}/g, '{\u00a0}') : Array.isArray(o) ? o.map(bagla) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, bagla(v)])) : o
// adımın parmak izi, yazı bağlanmadan önceki asıl metindendir: uygulama rafta aynı izi hesaplar (uygulama/ekran/kunye.js)
const IZLER = Object.fromEntries(Kayit.izler(DERS.senaryo.adimlar, DERS.plan.adimlar).map((z, n) => [DERS.plan.adimlar[n].id, z]))
DERS.senaryo = bagla(DERS.senaryo)
const $ = (i) => document.getElementById(i), P = DERS.plan.adimlar, S = DERS.senaryo.adimlar, B = DERS.plan.bolumler, YER = 'tmh-' + DERS.id
const YENI = !!DERS.kitle, SONU = new Map((DERS.senaryo.bolum_sonlari || []).map(b => [b.id, b])), cizimi = (q) => q.cizim && q.cizim !== 'sema' && DERS.cizimler?.[q.cizim]
let KAYIT = { i: -1, sonuc: {} }; try { KAYIT = { ...KAYIT, ...JSON.parse(localStorage.getItem(YER) || '{}') } } catch {}
KAYIT = Kayit.tasi(KAYIT, Object.entries(IZLER))  // dersin yeni sürümü: değişmeyen soruların sonucu kalır
// sürdürülecek adım: son bakılandan başlayarak ilk yapılmamış, yoksa baştan ilk yapılmamış; raf da aynı kuralı kullanır (uygulama/ekran/raf.js, yer)
const siradaki = () => { const L = P.map((p, n) => n).filter(n => !KAYIT.sonuc[P[n].id]); return L.find(n => n >= KAYIT.i) ?? L[0] ?? -1 }
let saklanir = true
const sakla = () => { KAYIT.iz = IZLER; try { localStorage.setItem(YER, JSON.stringify(KAYIT)); saklanir = localStorage.getItem(YER) !== null } catch { saklanir = false } }
let i = -1, E = null, faz = 0, deneme = 0, toplam = 0, kotu = false, bitti = true, ara = false, kuyruk = null, donus = null
const bolumNo = (n) => B.findIndex(b => b.id === P[n].bolum), bolumAdim = (b) => P.map((p, n) => n).filter(n => P[n].bolum === B[b].id), ISTE = ['Doğru!', 'Evet, tam yerinde.', 'Doğru buldun.', 'Oldu!']

// ---- ses: uygulamada seçilen ses (Mac'in ya da ElevenLabs'in), sayfada Claude'un sesi, o da yoksa cihazın Türkçe sesi; hiçbiri yoksa düğme görünmez. Sayı ve işaretler seslik.js'te sözcüğe çevrilir
let SES = null, yerel = null, sesKapali = false, konusan = false, bekliyor = false, baslayinca = null, soylenen = 0
const yerelBul = () => { if (sesKapali) return; try { yerel = speechSynthesis.getVoices().find(v => /^tr/i.test(v.lang)) || null } catch { yerel = null } sesYaz() }
const sesYaz = () => { $('dinle').hidden = !(SES || yerel) || !document.body.classList.contains('ders'); $('dinle').setAttribute('aria-pressed', konusan || bekliyor); $('dinle').textContent = bekliyor ? 'Bekle…' : konusan ? 'Durdur' : 'Dinle'; $('mino').classList.toggle('konusuyor', konusan) }
const sus = () => { baslayinca = okunanSoru = null; soylenen++; try { Promise.resolve(SES?.stop?.()).catch(() => {}); speechSynthesis.cancel() } catch {} konusan = bekliyor = false; sesYaz() }
// söz ancak ses gerçekten başlayınca okunmuş sayılır: beklerken vazgeçilen söz sırasını kaybetmez
const sesHali = (h, neden) => { bekliyor = h === 'starting'; konusan = !bekliyor && h !== 'idle'; if (konusan && baslayinca) { const f = baslayinca; baslayinca = null; f() } if (/^(not_granted|unavailable)$/.test(neden)) sesKapandi(); else sesYaz() }
// Claude sayfasında sesli okuma kapatıldıysa düğme kalkar, tarayıcının sesi onun yerine geçmez
const sesKapandi = () => { sesKapali = true; SES = yerel = null; konusan = bekliyor = false; sesYaz() }, sesDustu = (h) => { if (/^(not_granted|unavailable)$/.test(h?.code)) sesKapandi(); else if (/^(rate_limited|busy|no_gesture|upstream_error)$/.test(h?.code)) { $('dinle').textContent = 'Şimdi olmadı'; setTimeout(sesYaz, 2500) } }
const oku = (t, basla = null, soru = null) => {
  baslayinca = basla; okunanSoru = soru; if (SES) return Promise.resolve(SES.speak(t, { language: 'tr' })).catch(sesDustu)
  try { const bu = ++soylenen, u = new SpeechSynthesisUtterance(t); speechSynthesis.cancel(); u.voice = yerel; u.lang = 'tr-TR'; u.rate = .95; u.onstart = () => { if (bu === soylenen) sesHali('speaking') }; u.onend = u.onerror = () => { if (bu === soylenen) sesHali('idle') }; speechSynthesis.speak(u) } catch {}
}
// Dinle sırayla okur: yeni açılan hazır soru, yeni gelen söz, sonra adımın kendisi. Adımın yazısı hep aynıdır (Seslik.adim, bir daha çevrilmez), önceden hazırlanmış ses bulunur
let acilan = null, okunanSoru = null, yeniSoz = false, basildi = 0
$('dinle').onclick = () => {
  if (performance.now() - basildi < 400) return; basildi = performance.now(); if (konusan || bekliyor) return sus(); const soz = (...L) => Seslik.kes(Seslik.yaz(L.filter(Boolean).map(Seslik.nokta).join(' '))), yazilar = (L) => [...L].map(x => x.textContent), M = $('mesaj').children
  if (i >= S.length) return oku(soz($('son').querySelector('h2').textContent, $('son').querySelector('.giris').dataset.soz)); const d = acilan
  if (d?.open && d.isConnected) return oku(soz(...yazilar(d.querySelectorAll('summary, p'))), () => { if (acilan === d) acilan = null }, d)
  if (yeniSoz && M.length) return oku(soz(...yazilar(M)), () => { yeniSoz = false }); oku(Seslik.adim(S[i], true), () => { yeniSoz = !!M.length })
}

// ---- hazır sorular: çocuk yazarak soramaz, dokunur; cevabı ders hazırlanırken yazılıp denetlendi. "sonra" olan, soru cevaplanmadan ekrana hiç konmaz
const hazirSoru = (x) => { const d = yap('details', 'hazir'); d.append(yap('summary', '', x.soru), yap('p', '', x.cevap)); d.ontoggle = () => { if (d.open) { acilan = d; if (konusan || bekliyor) sus() } else { if (acilan === d) acilan = null; if (okunanSoru === d) sus() } }; return d }
const merakYaz = () => { $('balon').querySelectorAll('.sonra').forEach(e => e.remove()); if (bitti && i >= 0 && i < S.length) (S[i].merak || []).filter(x => x.ne_zaman === 'sonra').forEach(x => { const d = hazirSoru(x); d.classList.add('sonra'); $('balon').append(d) }) }

// ---- altta açılan söz: ipucu, doğru, çözüm
function mesaj(tur, bas, M) { if (bas || M.some(Boolean)) { acilan = null; yeniSoz = true; if (konusan || bekliyor) sus() }  // eski söz okunurken yenisi gelirse ses susar
  const m = $('mesaj'); document.body.dataset.hal = tur; m.textContent = ''; if (bas) m.append(yap('b', '', bas)); M.filter(Boolean).forEach(t => m.append(yap('p', '', t))); m.scrollTop = 0 }
const dugme = () => { const b = $('ana'); b.hidden = !bitti && !!E?.aninda; b.textContent = bitti ? 'Devam' : E?.dugme || 'Kontrol et'; $('atla').hidden = bitti }
const minoHal = (h) => { const m = $('mino'); m.classList.remove('sevindi', 'dusunuyor'); if (h) { void m.offsetWidth; m.classList.add(h) } }

function kontrol() {
  if (bitti || !E) return; const f = E.fazlar[faz], a = S[i]; if (!f.hazir()) return mesaj('uyari', '', [f.azNot || 'Önce cevabını tamamla.'])
  const r = f.kontrol(); deneme++; toplam++
  // iş iki aşamalı olabilir: önce elle yap, sonra sonucunu yaz. Aşama geçmek yanlış sayılmaz
  if (r.tamam && E.fazlar[faz + 1]) { toplam--; faz++; deneme = 0; mesaj('iyi', r.bas || 'Oldu!', [r.not]); E.fazlar[faz].ac?.(); return dugme() } if (r.tamam) return bit(r, false)
  if (deneme >= (f.hak || 3)) { f.coz(); return bit(r, true) }
  mesaj('ipucu', E.dugme ? 'Bir bak' : 'Henüz değil', [r.not, E.dugme && deneme < 2 ? '' : a.ipucu]); minoHal('dusunuyor'); dugme()
}
function bit(r, cozum) { bitti = true; document.body.classList.add('biten'); const a = S[i]; const o = KAYIT.sonuc[a.id]; KAYIT.sonuc[a.id] = { durum: cozum ? 'cozum' : toplam > 1 ? 'ipucu' : 'ilk', ...(o?.durum === 'cozum' || o?.sonra ? { sonra: true } : {}) }; sakla(); ust(); mesaj(cozum ? 'cozum' : 'iyi', cozum ? 'Şöyle olmalı' : r.bas || ISTE[i % ISTE.length], [cozum ? '' : r.not, a.neden]); minoHal(cozum ? '' : 'sevindi'); merakYaz(); dugme(); $('ana').focus({ preventScroll: true }) }
// soyle: etkinliğin kendi sözü; no: adımın sırası. oynandi: çocuk bir şey yaptı, eski uyarı kalkar, telefonda öykü katlanır.
// Kalan iş öyküdeki bilgiyi istiyorsa (listeler, notlar, sayılar) etkinlik oynandi(false) der, öykü yerinde durur. Çocuk katlanan yazıyı açarsa o adımda bir daha katlanmaz
let yaziAcik = false; const yaziyiAc = () => { yaziAcik = true; document.body.classList.remove('oynandi') }
const kabuk = { kontrol, soyle: (h, b, M) => { if (!bitti) mesaj(h, b, M) }, oynandi: (katla = true) => { if (katla && !yaziAcik) document.body.classList.add('oynandi'); if (!bitti && $('mesaj').childElementCount) mesaj('', '', []) }, no: () => i, faz: () => faz, hazir: dugme, taslak: () => '', degerlendir: async () => null }

// ---- adım
function goster(n, sirada = false) {
  if (!sirada) kuyruk = donus = null
  sus(); E?.sok?.(); acilan = null; ara = false; i = n; $('bolumsonu').hidden = true; $('uyg').inert = false; if (n >= S.length) return son(); const a = S[n], q = P[n]
  faz = deneme = toplam = 0; kotu = bitti = yaziAcik = false; KAYIT.i = n; sakla(); document.body.className = 'ders t-' + q.tur; $('balon').textContent = ''; const h = yap('h2', '', a.baslik); h.tabIndex = -1; $('balon').append(h); a.metin.filter(Boolean).forEach(m => $('balon').append(yap('p', '', m))); $('balon').append(...(a.merak || []).filter(x => x.ne_zaman === 'once').map(hazirSoru)); if (a.soru) $('balon').append(yap('p', 'soru', a.soru)); { const b = yap('button', 'yaziac', 'Yazıyı göster'); b.onclick = yaziyiAc; $('balon').append(b) }
  const A = $('adim'); A.textContent = ''; A.className = 'is-' + q.tur; if (q.cizim === 'sema') { const ic = q.kumeler.length > 1 && q.kumeler[0].elemanlar.every(e => q.kumeler[1].elemanlar.includes(e)), s = sema(q.kumeler, { icice: ic }), d = yap('div', 'bahce durgun'); q.tepsi.forEach(e => s.yer[Kume.bolge(e, q.kumeler)].append(ek(e, 'span'))); d.append(s.el); if (q.tepsi.some(e => Kume.bolge(e, q.kumeler) === 'dis')) d.append(s.dis); A.append(d) }
  const cz = cizimi(q); if (cz) { const c = DERS.plan.cizimler.find(c => c.id === q.cizim), f = yap('figure', 'cizim' + (q.vurgu.length ? ' vurgulu' : '')); f.innerHTML = cz; f.querySelectorAll('g[id]').forEach(g => { if (q.vurgu.includes(g.id)) g.classList.add('vurgu') }); f.setAttribute('role', 'img'); f.setAttribute('aria-label', c?.ne || ''); A.append(f); A.classList.add('cizimli') }
  if (a.tablo?.satirlar.length) A.append(tablo(a.tablo.basliklar, a.tablo.satirlar))
  E = Etkinlik[q.tur](a, q, kabuk); if (E.el) A.append(E.el); bitti = !E.fazlar.length; if (bitti) KAYIT.sonuc[a.id] = KAYIT.sonuc[a.id] || { durum: 'okundu' }
  mesaj('', '', []); minoHal(''); ust(); dugme(); sesYaz(); $('sahne').scrollTop = 0; h.focus({ preventScroll: true })
}
const tablo = (H, R) => { const d = yap('div', 'kaydir'), t = yap('table'), h = yap('tr'); H.forEach(x => h.append(yap('th', '', x))); const th = yap('thead'), g = yap('tbody'); th.append(h); R.forEach(r => { const s = yap('tr'); r.forEach(x => s.append(yap('td', '', x))); g.append(s) }); t.append(th, g); d.append(t); return d }
// bölüm çemberleri: her adım çemberin bir dilimini doldurur
const cember = (b, buyuk) => { const L = bolumAdim(b), R = 15, C = 2 * Math.PI * R, k = L.filter(n => KAYIT.sonuc[P[n].id]).length; return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${R}" class="iz"/><circle cx="20" cy="20" r="${R}" class="dolan" stroke-dasharray="${C * k / L.length} ${C}" transform="rotate(-90 20 20)"/><text x="20" y="25.500" text-anchor="middle">${b + 1}</text></svg>` }
function ust() { const U = $('yol'); U.textContent = ''; const s = i >= 0 && i < P.length ? bolumNo(i) : -1; B.forEach((b, j) => { const x = yap('button', j === s ? 'simdi' : ''); x.innerHTML = cember(j); x.setAttribute('aria-label', `${j + 1}. bölüm: ${b.ad}`); x.title = b.ad; x.onclick = () => goster(bolumAdim(j).find(n => !KAYIT.sonuc[P[n].id]) ?? bolumAdim(j)[0]); U.append(x) }); if (s >= 0) { const L = bolumAdim(s); $('nerede').textContent = `${B[s].ad} · ${L.indexOf(i) + 1}/${L.length}` } else $('nerede').textContent = '' }

// ---- görüş: çocuk yalnız dokunur; söyledikleri bu cihazda kalır, veli isterse "Veli için" bölümünden kopyalar
const BADI = B.map((b, j) => [b.id, `${j + 1}. ${b.ad}`]), SADI = (j) => bolumAdim(j).map(n => [P[n].id, S[n].baslik])
const GYER = new Map([...B.map((b, j) => [b.id, gorusYeri(b.id, [b.ad, bolumAdim(j).map(n => S[n])])]), ['son', gorusYeri('son', [DERS.plan.baslik, S.map(a => a.metin)])]])
// çocuğa sözünün duyulduğu söylenir; "yeniden yapmak istersin" dediği bölüm oradan açılır, düğme boşa basılmış gibi kalmaz
const notAldim = (yer) => { const j = yer === 'son' ? B.findIndex(b => b.id === KAYIT.gorus?.[GYER.get('son')]?.v?.yeniden?.at(-1)) : -1; if (j < 0) return 'Not aldım.'; const b = yap('button', 'bag', `${j + 1}. bölümü aç`); b.onclick = () => goster(bolumAdim(j)[0]); return ['Not aldım. ', b] }
const gorusu = (yer, j) => gorusKutusu({ yer, bolumler: BADI, adimlar: j == null ? [] : SADI(j), durum: (dolu) => dolu ? notAldim(yer) : '', oku: (y) => KAYIT.gorus?.[GYER.get(y)]?.v, yaz: (y, v) => { KAYIT.gorus = { ...(KAYIT.gorus || {}), [GYER.get(y)]: { v, ad: j == null ? 'Dersin tamamı' : BADI[j][1], soz: gorusSozu(y, v, { bolumler: BADI, adimlar: j == null ? [] : SADI(j) }) } }; sakla(); document.querySelectorAll('.veli').forEach(d => d.gorusCiz?.()) } })
const gorusMetni = () => Object.values(KAYIT.gorus || {}).filter(x => x.soz && Object.keys(x.v || {}).length).map(x => `${x.ad}: ${x.soz}`)

// ---- bölüm sonu: ara verilebilecek yer
const takilan = (L) => L.filter(n => P[n].tur !== 'oku' && (KAYIT.sonuc[P[n].id]?.durum || 'cozum') === 'cozum')
const dene = (L, sonra) => { kuyruk = [...L]; donus = sonra; goster(kuyruk.shift(), true) }
function bolumSonu(b) {
  ara = true; const L = bolumAdim(b), T = takilan(L), d = $('bolumsonu'), k = yap('div', 'kart'), c = yap('div', 'buyukcember'), g = yap('div', 'dugmeler'), son = b + 1 === B.length, ekle = (sinif, ad, is) => { const x = yap('button', sinif, ad); x.onclick = is; g.append(x); return x }; sus(); if (!son) { KAYIT.i = L.at(-1) + 1; sakla() } d.textContent = ''; c.innerHTML = cember(b)
  k.append(c, yap('h2', '', T.length ? `${b + 1}. bölümün sonu` : `${b + 1}. bölüm bitti`), yap('p', '', T.length ? (T.length > 1 ? `${T.length} soruyu bir daha denemek iyi olur.` : 'Bir soruyu bir daha denemek iyi olur.') + ' İstersen sonra da dönebilirsin.' : YENI ? '' : B[b].sonunda)); const KS = SONU.get(B[b].id)?.kalsin || []; if (KS.length && L.every(n => KAYIT.sonuc[P[n].id])) { const z = yap('div', 'kalsin'); z.append(yap('h3', '', 'Aklında kalsın'), ...KS.map(m => yap('p', '', m))); k.append(z) }
  const ileri = () => goster(L.at(-1) + 1), ad = b + 1 < B.length ? `Sıradaki: ${B[b + 1].ad}` : 'Dersi bitir', ilk = T.length ? ekle('ana', 'Bir daha dene', () => dene(T, () => bolumSonu(b))) : ekle('ana', ad, ileri); if (T.length) ekle('ikinci', ad, ileri); if (b + 1 < B.length) ekle('ikinci', 'Burada ara ver', () => { kuyruk = donus = null; kapak() })
  if (!saklanir && !son) k.append(yap('p', 'kucuk', 'Bu cihaz yerini aklında tutamıyor. Dönünce kapakta sıradaki bölümün çemberine dokun.'))
  k.append(g); const GK = son ? null : gorusu(B[b].id, b); if (GK) k.append(GK); d.append(k); d.hidden = false; $('uyg').inert = true; minoHal(T.length ? '' : 'sevindi'); ilk.focus()
}
let sonBasis = -9999; const cift = (e) => { if (!e?.isTrusted) return false; const z = performance.now(), c = z - sonBasis < 600; sonBasis = z; return c }
$('ana').onclick = (e) => { if (cift(e)) return; if (!bitti) return kontrol(); if (kuyruk) { const n = kuyruk.shift(); if (n !== undefined) return goster(n, true); const f = donus; kuyruk = donus = null; return f() } const b = bolumNo(i); if (i === P.length - 1 || bolumNo(i + 1) !== b) bolumSonu(b); else goster(i + 1) }
$('atla').onclick = (e) => { if (cift(e)) return; bitti = true; $('ana').onclick() }; $('geri').onclick = () => i > 0 ? goster(i - 1) : kapak(); $('kapaga').onclick = () => kapak()

// ---- son
function son() {
  KAYIT.i = S.length; KAYIT.son = true; sakla(); i = S.length; E = null; bitti = true; document.body.className = 'ders bitis'; mesaj('', '', []); const A = $('son'); A.textContent = ''; const O = DERS.senaryo.ozet; ust()
  const Z = takilan(P.map((p, n) => n))
  A.append(yap('h2', '', Z.length ? 'Dersin sonuna geldin' : 'Bütün çemberler doldu'), yap('p', 'giris', Z.length < 4 ? DERS.senaryo.kapanis : `${Z.length} soru seni bekliyor; istediğinde dönebilirsin.`)); if (Z.length < 4) A.lastChild.dataset.soz = DERS.senaryo.kapanis
  if (Z.length) { A.append(yap('h3', '', 'Bunlara bir daha bakabilirsin')); const u = yap('div', 'donus'); Z.forEach(n => { const b = yap('button', 'ikinci', S[n].baslik); b.onclick = () => dene([n], () => goster(S.length)); u.append(b) }); A.append(u) }
  const GS = gorusu('son'); if (GS) A.append(GS)
  A.append(yap('h3', '', O.baslik), tablo(O.basliklar, O.satirlar.map(r => r.hucreler))); const g = yap('div', 'donus'), b = yap('button', 'ikinci', 'Baştan oyna'); b.onclick = () => { if (!b.dataset.emin) { b.dataset.emin = '1'; b.textContent = 'Sonuçların silinecek. Silmek için bir daha dokun.'; return } KAYIT = { i: -1, sonuc: {}, ...(KAYIT.gorus ? { gorus: KAYIT.gorus } : {}) }; sakla(); goster(0) }; g.append(b); A.append(g, veli()); sesYaz(); $('sahne').scrollTop = 0
}
const gun = (s) => new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
// veli bölümü: resmî yeri, eklenen, bırakılan, sonuçlar
function veli() {
  const d = yap('details', 'veli'); d.append(yap('summary', '', 'Veli için')); const L = DERS.kapsam || [], ul = (B, X) => { d.append(yap('h4', '', B)); const u = yap('ul'); X.forEach(x => u.append(yap('li', '', x))); d.append(u) }
  { const N = (DERS.velinotu || '').split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u); for (let j = 0; j < N.length; j += 3) d.append(yap('p', '', N.slice(j, j + 3).join(' '))) } if (YENI) ul('Bölümler', B.map(b => `${b.ad}: ${b.sonunda}`)); else ul('2018 programındaki kazanım ve açılımı', L.filter(x => x.yer === 'derste' && x.nereden === 'program').map(x => x.hukum)); if (!YENI) ul('Kazanımda olmayan, eklenenler', L.filter(x => x.yer === 'derste' && x.nereden === 'ek').map(x => x.hukum)); if (!YENI) ul('Bilerek bırakılanlar', L.filter(x => x.yer === 'disarida').map(x => `${x.hukum}: ${x.gerekce}`))
  const R = { ilk: 'ilk denemede', ipucu: 'ipucuyla', cozum: 'çözüm gösterildi', okundu: 'okundu' }; ul('Bu cihazdaki sonuçlar', P.map((p, n) => { const x = KAYIT.sonuc[p.id]; return `${n + 1}. ${S[n].baslik} (${x?.sonra && x.durum !== 'cozum' ? 'çözümü gördükten sonra kendisi yaptı' : R[x?.durum] || 'yapılmadı'})` })); d.lastChild.className = 'sonuclar'; if (KT.gorus) {
    // çocuk bölüm açıkken de bir düğmeye basabilir: liste her seferinde kayıttan yeniden yazılır
    const g = yap('div'); d.gorusCiz = () => { const GM = gorusMetni(), u = yap('ul'); (GM.length ? GM : ['Henüz bir şey söylemedi.']).forEach(x => u.append(yap('li', '', x))); g.replaceChildren(yap('h4', '', 'Çocuğunuzun ders için söyledikleri'), u); if (!GM.length) return; if (window.TMH) { const a = yap('button', 'bag', 'İzin vermek için aç'); a.onclick = () => TMH.iste('gorusler'); return g.append(yap('p', '', 'Bu cihazda durur. Siz izin vermeden sonraki dersler hazırlanırken kullanılmaz.'), a) } const b = yap('button', 'bag', 'Görüşleri kopyala'); b.onclick = async () => { try { await navigator.clipboard.writeText(`${DERS.plan.baslik} (${KT.ad})\n${gorusMetni().join('\n')}`); b.textContent = 'Kopyalandı' } catch { b.textContent = 'Kopyalanamadı' } }; g.append(yap('p', '', 'Bu cihazda durur, kendiliğinden gönderilmez. Sonraki dersi düzeltmek için dersi hazırlayana iletebilirsiniz.'), b) }
    d.gorusCiz(); d.append(g)
  }
  const k = yap('p', '', 'Kaynaklar: '); DERS.kart.belgeler.forEach((b, n) => { if (n) k.append(', '); const a = yap('a', '', `${b.ad} (${b.yayin})`); a.href = b.url; a.target = '_blank'; a.rel = 'noopener'; k.append(a) }); d.append(k); if (DERS.denetim) d.append(yap('p', '', `Bilgiler ${gun(DERS.denetim.tarih)} tarihinde denetlendi. Dersi Claude hazırladı ve denetledi; bir öğretmen henüz onaylamadı.${!YENI ? '' : guncelsiz(DERS.denetim) ? ' ' + guncelsizSozu(DERS.denetim) : Date.now() > new Date(DERS.denetim.gecerli + 'T23:59:59').getTime() ? ` Denetimin süresi ${gun(DERS.denetim.gecerli)} tarihinde doldu; ders yeniden denetlenmeli.` : ` Bilgiler ${gun(DERS.denetim.gecerli)} tarihine kadar geçerli${DERS.denetim.neden ? ': ' + DERS.denetim.neden : '.'}`}`)); return d
}

// ---- kapak: çemberler, bölümler
function kapak() {
  sus(); ara = false; $('uyg').inert = false; document.body.className = 'kapakta'; document.body.dataset.hal = ''; $('bolumsonu').hidden = true; const n = siradaki(), basladi = KAYIT.i > 0 || Object.keys(KAYIT.sonuc).length > 0; $('basla').textContent = !basladi ? 'Başla' : n < 0 ? 'Baştan gez' : 'Kaldığım yerden sürdür'; $('basla').onclick = () => goster(basladi && n >= 0 ? n : 0); $('kartac').hidden = !KAYIT.son; $('velikapak').replaceChildren(veli()); $('kartac').onclick = () => goster(S.length)
  const L = $('bolumler'); L.textContent = ''; B.forEach((b, j) => { const x = yap('button', ''); x.innerHTML = cember(j); x.append(yap('span', '', b.ad)); x.onclick = () => goster(bolumAdim(j).find(n => !KAYIT.sonuc[P[n].id]) ?? bolumAdim(j)[0]); L.append(x) })
}
$('baslik').textContent = DERS.plan.baslik; $('altbaslik').textContent = DERS.plan.alt_baslik; { const L = B.map((b, j) => Math.max(1, Math.round(bolumAdim(j).reduce((t, n) => t + (P[n].sure_sn || 60), 0) / 60))), a = Math.min(...L), z = Math.max(...L); $('sure').textContent = YENI ? `${B.length} bölüm, her biri ${a === z ? a : a + '-' + z} dakika` : `${B.length} bölüm, her biri 6-8 dakika`; if (YENI) $('kartac').textContent = DERS.senaryo.ozet.baslik } $('mino').innerHTML = Resim.mino; $('mino').onclick = yaziyiAc
if (YENI) { const z = yap('div', 'kapakkart'), m = yap('div', 'kapakmino'); z.innerHTML = DERS.cizimler?.kapak || ''; m.innerHTML = Resim.mino; $('kapaksahne').append(...(DERS.cizimler?.kapak ? [z] : []), m) } else { const v = (e, x, y, b, d) => `<g transform="translate(${x} ${y}) rotate(${d}) scale(${b / 64}) translate(-32 -32)">${Resim[e].replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`; $('kapaksahne').innerHTML = `<svg viewBox="40 60 860 540" aria-hidden="true"><g class="tebesirli"><g transform="translate(-44 52) scale(1.208)"><path d="${YOL.A}" class="dolgu A"/><path d="${YOL.B}" class="dolgu B"/><path d="${YOL.AB}" class="dolgu AB"/><circle cx="285" cy="205" r="178" class="halka A"/><circle cx="475" cy="205" r="178" class="halka B"/></g></g>${v('kelebek', 196, 222, 118, -12)}${v('gemi', 200, 392, 128, 4)}${v('kurbağa', 415, 300, 132, 0)}${v('davul', 632, 216, 116, 8)}${v('araba', 628, 384, 128, -5)}${v('arı', 828, 132, 84, 14)}${Resim.mino.replace('<svg', '<svg x="716" y="372" width="180" height="220"')}</svg>` }

// ---- klavye
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return; const D = document.body.classList; if (!D.contains('ders') || D.contains('bitis') || ara) return; if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('summary, a')) return; const d = e.target.tagName === 'BUTTON' && e.target.id !== 'ana' && !e.target.closest('.tuslar, .rakamlar, .yazyeri')  // hazır soruyu ve bağlantıyı tarayıcı açar; rakam tuşundayken Enter cevabı denetler
  if (e.key === 'Enter' && !(d && e.target.closest('.siklar,.yazma,.sayilar,.doldur,.gizlidugme'))) { if (d) return; e.preventDefault(); if (!$('ana').hidden) $('ana').click() } else if (/^[0-9]$/.test(e.key) && !bitti) E?.rakam ? E.rakam(+e.key) : +e.key && E?.tus?.(+e.key); else if (e.key === 'Backspace' && !bitti && E?.sil) E.sil(); else if (/^[.,]$/.test(e.key) && !bitti && E?.virgul) E.virgul(); else if (e.key === 'ArrowLeft') $('geri').click(); else if (e.key === 'ArrowRight' && bitti) $('ana').click(); else if (e.key.toLowerCase() === 'd' && !$('dinle').hidden) $('dinle').click()
})
const kullan = async (ad) => { try { return (await window.claude?.use?.(ad)) || null } catch { return null } }
kullan('tts').then(t => { SES = t; t?.onState?.(({ state, reason }) => sesHali(state, reason)); sesYaz() }); yerelBul(); try { speechSynthesis.addEventListener('voiceschanged', yerelBul) } catch {}
// Claude masaüstü uygulamasında dersi uygulama olarak kurma: velinin işi, kapağın en altında durur
const simge = () => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), daire = (x, r) => { const p = new Path2D(); p.arc(x, 256, r, 0, 7); return p }; g.fillStyle = '#3b4250'; g.beginPath(); g.roundRect(24, 24, 464, 464, 104); g.fill(); g.fillStyle = '#ffd433'; g.fill(daire(196, 132)); g.fillStyle = '#6bb7ff'; g.fill(daire(316, 132)); g.save(); g.clip(daire(196, 132)); g.fillStyle = '#4ecb86'; g.fill(daire(316, 132)); g.restore(); g.lineWidth = 16; g.strokeStyle = '#ffc400'; g.stroke(daire(196, 132)); g.strokeStyle = '#2f8ff2'; g.stroke(daire(316, 132)); return c.toDataURL('image/png') }
kullan('desktop').then(async d => {
  if (!d) return; if (d.fs) { d.app?.dock?.setIcon(simge()).catch(() => {}); d.window?.setOptions({ width: 1280, height: 860, minWidth: 900, minHeight: 640 }).catch(() => {}); return }
  const s = await d.install?.state().catch(() => ''); if (s !== 'available' && !(s === 'installed' && d.install.open)) return; const b = $('kur'); b.hidden = false; b.textContent = s === 'available' ? 'Bilgisayara uygulama olarak kur' : 'Kurulu uygulamayı aç'; b.onclick = () => d.install[s === 'available' ? 'request' : 'open']?.()?.catch?.(() => {})
}).catch(() => {})
const sicak = window.claude?.hot; sicak?.snapshot?.(() => ({ i: document.body.classList.contains('ders') ? i : -1 })); if (sicak?.ready) sicak.ready((d) => { kapak(); if (d?.i >= 0) goster(d.i) }); else kapak()
window.TMG = { goster, kontrol, KAYIT: () => KAYIT, durum: () => ({ i, faz, deneme, bitti, mesgul: false, ara }), E: () => E, P, S, cocuk: true, bolumSonu, temizle: () => { KAYIT = { i: -1, sonuc: {} }; try { localStorage.removeItem(YER) } catch {} } }
}
