// İki oynatıcının ortak yanı: kitleye göre hitap ve izinler, görüş kutusu.
// kitle bilgisi dersten gelir (derle.js, kitle.json); eski derslerde yoktur, onlar da eskisi gibi çalışır
const KT = { ...(DERS.tema === 'bahce' ? { id: 'cocuk', hitap: 'sen', kim: '10 yaşında bir çocuk', serbest_soru: false, yazi_okuyan: 'kendisi', madde_gorunur: false } : { id: 'yetiskin', hitap: 'siz', kim: 'Kendi başına çalışan bir yetişkin', serbest_soru: true, yazi_okuyan: 'claude', madde_gorunur: true }), olcum: true, duzey: '', ...(DERS.kitle || {}) }
const hit = (siz, sen) => KT.hitap === 'sen' ? sen : siz
// dersin dayandığı metin son sürüm mü: 'evet', 'hayir', 'bakilamadi'; eski derslerde bu alan yoktur, denetlenmiş sayılır
const guncelsiz = (d) => !!d?.guncel && d.guncel !== 'evet', guncelsizSozu = (d) => d.guncel === 'hayir' ? 'Dersin dayandığı metnin daha yeni bir sürümü var.' : 'Dersin dayandığı metnin bugün de geçerli olup olmadığına bakılamadı.'

// görüş, söylendiği hâline bağlıdır: bölümün adı ya da metni değişen yeni sürümde kutu boş açılır, eski söz kendi adıyla kayıtta kalır
const gorusYeri = (yer, icerik) => { let h = 5381; const s = JSON.stringify(icerik); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return `${yer}-${h.toString(36)}` }
// ---- görüş: bölüm sonunda tek dokunuş, ders sonunda birkaç kısa soru. Sorular kitle dosyasındadır; her cevap sonraki derste değişecek bir ayara bağlıdır
// oku(yer): son kayıt; yaz(yer, kayıt); durum(): kayıt nerede duruyor. yer: bölümün kimliği ya da 'son'. bolumler, adimlar: [[kimlik, ad]]
function gorusKutusu({ yer, bolumler = [], adimlar = [], oku, yaz, durum }) {
  const G = KT.gorus; if (!G) return null
  const son = yer === 'son', d = yap('section', 'gorus'), C = [], al = () => JSON.parse(JSON.stringify(oku(yer) || {})), koy = (v) => { yaz(yer, v); ciz() }
  // ilk şık "tam yerinde"dir: ötekilerle birlikte seçilmez; ona dönülünce gösterilmiş sayfalar da silinir
  const begenmedi = (v) => !!v.secim?.length && v.secim[0] !== G.bolum.secenekler[0][0]
  const secmeli = (s, L) => {
    const p = yap('div', 'gsoru'), g = yap('div', 'gsec'); p.append(yap(son || s.ek ? 'p' : 'h3', '', s.soru), g); g.setAttribute('role', 'group'); g.setAttribute('aria-label', s.soru)
    const B = L.map(([id, ad]) => { const b = yap('button', '', ad); b.onclick = () => { const v = al(), e = v[s.id] || []; v[s.id] = e.includes(id) ? e.filter(x => x !== id) : !s.cok || (s.tek && id === L[0][0]) ? [id] : [...e.filter(x => !s.tek || x !== L[0][0]), id]; if (!v[s.id].length) delete v[s.id]; if (s.id === 'secim' && !begenmedi(v)) delete v.adimlar; koy(v) }; g.append(b); return [id, b] })
    C.push(() => { const e = al()[s.id] || []; B.forEach(([id, b]) => b.setAttribute('aria-pressed', e.includes(id))) }); return p
  }
  const ek = yap('div', 'gek'); if (son) d.append(yap('h3', '', 'Ders nasıldı?')); (son ? G.son : [{ ...G.bolum, id: 'secim', cok: true, tek: true }]).forEach(s => { const L = s.bolumler ? bolumler : s.secenekler; if (L.length > 1) d.append(secmeli(s, L)) })
  if (!son && adimlar.length > 1 && G.bolum.nerede) ek.append(secmeli({ id: 'adimlar', soru: G.bolum.nerede, cok: true, ek: true }, adimlar))
  let kutu = null, yazdi = false; if (G.kutu) { const t = kutu = yap('textarea'); let z = 0; t.rows = son ? 3 : 2; t.placeholder = son ? G.kutu : G.bolum.kutu || G.kutu; t.setAttribute('aria-label', t.placeholder); t.value = al().soz || ''; const sakla = () => { clearTimeout(z); if (!yazdi) return; yazdi = false; const v = al(), s = t.value.trim().slice(0, 1500); if (s === (v.soz || '')) return; if (s) v.soz = s; else delete v.soz; koy(v) }; t.oninput = () => { yazdi = true; clearTimeout(z); z = setTimeout(sakla, 900) }; t.onblur = d.bosalt = sakla; ek.append(t) }
  const alt = yap('p', 'gdurum'); if (ek.firstChild) d.append(ek); d.append(alt)
  // bölüm sonunda ayrıntı ancak bir şey beğenilmediyse sorulur
  // başka cihazdan söz geldiyse, kişi o sırada yazmıyorsa kutu yenilenir
  function ciz() { C.forEach(f => f()); const v = al(); if (kutu && !yazdi && document.activeElement !== kutu) kutu.value = v.soz || ''; ek.hidden = !son && !begenmedi(v) && !v.soz; alt.textContent = ''; alt.append(...[durum(Object.keys(v).length > 0)].flat()) }
  d.ciz = ciz; ciz(); return d
}
// görüşün okunur özeti: sonraki dersi hazırlayan, hangi düğmenin ne demek olduğunu bilmek zorunda kalmasın
function gorusSozu(yer, v, { bolumler = [], adimlar = [] } = {}) {
  const G = KT.gorus || {}, ad = (L, ids) => ids.map(i => (L.find(x => x[0] === i) || [i, i])[1]), S = yer === 'son' ? G.son || [] : [{ ...(G.bolum || {}), id: 'secim' }], P = []
  for (const s of S) if (v[s.id]?.length) P.push(`${s.soru} ${ad(s.bolumler ? bolumler : s.secenekler || [], v[s.id]).join(', ')}.`); if (v.adimlar?.length && (v.soz || (v.secim?.length && v.secim[0] !== G.bolum?.secenekler[0][0]))) P.push(`Yeri: ${ad(adimlar, v.adimlar).join('; ')}.`); if (v.soz) P.push(`Kendi sözü: “${v.soz}”`); return P.join(' ')
}
