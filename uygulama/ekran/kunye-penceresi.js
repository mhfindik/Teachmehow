// Künye penceresi: ders hangi sürüm ve modellerle, ne zaman, neye dayanarak hazırlandı; imzası sağlam mı. Dosyadan ders eklerken karar da burada verilir.
// Sözlerin hepsi textContent ile yazılır: künyeden gelen hiçbir şey sayfaya biçim ya da kod olarak girmez.
window.KunyePenceresi = ({ yap, RENK }) => {
  const taslakSozu = KunyePenceresi.taslakSozu
  const D = document.getElementById('kunyepen'), CABA = { low: 'düşük', medium: 'orta', high: 'yüksek', xhigh: 'çok yüksek', max: 'en yüksek' }, YOK = 'Bilgi yok'; let bitir = null
  const gun = (s) => { const d = new Date(/^\d{4}-\d\d-\d\d$/.test(s || '') ? s + 'T12:00:00' : s || ''); return isNaN(d) ? '' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) }
  const modelAdi = (m) => { const x = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(m); return x ? `Claude\u00a0${x[1][0].toUpperCase()}${x[1].slice(1)}\u00a0${x[2]}${x[3] ? '.' + x[3] : ''}` : /^Claude \S+ [\d.]+$/.test(m) ? m.replace(/ /g, '\u00a0') : m }
  // aynı modelle aynı çabada yapılan işler tek satırda toplanır
  const modeller = (L) => { const G = new Map(); for (const m of L) { const ad = modelAdi(m.model) + (m.caba ? `, ${CABA[m.caba] || m.caba} çaba` : ''); G.set(ad, [...(G.get(ad) || []), m.is]) } return [...G].map(([ad, is]) => { const p = yap('p'); p.append(yap('b', '', is.map((s, i) => i && /^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLocaleLowerCase('tr') + s.slice(1) : s).join(', ') + ': '), ad); return p }) }
  const suresi = ({ gecerli, guncel }) => guncel && guncel !== 'evet' ? 'Güncelliği doğrulanmadı.' : !gecerli ? '' : Date.now() > new Date(gecerli + 'T23:59:59').getTime() ? `Süresi ${gun(gecerli)} tarihinde doldu; ders yeniden denetlenmeli.` : `${gun(gecerli)} tarihine kadar geçerli.`
  // Uygulamada hazırlanan derste denetimin açık bıraktıkları. Kaydın kendisi akışın notudur, olduğu gibi gösterilmez: hangi türden kaç tane olduğu ve hangi sayfada olduğu yazılır
  const BASLIK = ['Düzeltilemeyen eleştiri', 'Doğrulanamayan kaynak bilgisi', 'Derse sığmayan konu', 'Öteki notlar', 'Bilerek dışarıda bırakılan konu']  // sırası kunye.js notTuru
  function notlari(N, ders) {
    const S = ders?.senaryo?.adimlar || [], G = BASLIK.map(() => ({ n: 0, yer: new Set() })); for (const x of N) { if (typeof x?.konu !== 'string') continue; const g = G[Kunye.notTuru(x.konu)]; g.n++; for (const [ad] of String(x.soz || '').matchAll(/(?<![\p{L}\d])a\d{1,3}[a-z]?(?![\p{L}\d])/gu)) { const i = S.findIndex(a => a.id === ad); if (i >= 0) g.yer.add(i) } }
    return G.flatMap((g, i) => { if (!g.n) return []; const L = [...g.yer].sort((a, b) => a - b), u = yap('ul', 'notlar'); u.append(...L.slice(0, 6).map(n => yap('li', '', `${n + 1}. sayfa: ${S[n].baslik}`)), ...(L.length > 6 ? [yap('li', '', `ve ${L.length - 6} sayfa daha`)] : [])); return [yap('p', '', `${BASLIK[i]}: ${g.n}`), ...(L.length ? [u] : [])] })
  }
  function goster({ kunye: K, dosyadan, onceki, ekle, kendi, ders }) {
    bitir?.(false); if (D.open) D.close()
    const R = K.raf, H = K.hazirlik, bas = yap('header'), ad = yap('div'), h = yap('h2', '', R.baslik), L = yap('dl')
    // her satır: ne olduğu, değeri; soluk yazı ayrıntıdır
    const satir = (soz, ...B) => { const s = yap('div'), d = yap('dd'); d.append(...B.filter(Boolean).map(b => typeof b === 'string' ? yap('p', '', b) : b)); s.append(yap('dt', '', soz), d); L.append(s) }, soluk = (t) => t ? yap('p', 'soluk', t) : null
    D.style.setProperty('--renk', RENK[R.kitle] || RENK.yetiskin); D.className = R.oynatici === 'cocuk' ? 'cocuk' : ''; h.id = 'kunyeadi'; h.tabIndex = -1; h.autofocus = true; D.setAttribute('aria-labelledby', h.id); ad.append(h, yap('p', '', `${R.kitle_ad}, ${R.dk} dakika, ${R.bolumler.length} bölüm`)); bas.append(ad); if (!ekle) { const k = yap('button', '', 'Kapat'); k.onclick = () => D.close(); bas.append(k) }
    satir('İmza', kendi ? 'Bu Mac’te hazırlandı; yalnız burada açılır.' : dosyadan ? 'Sağlam: hazırlayan imzaladığından beri değişmedi' : 'Uygulamayla geldi')
    satir('Hazırlandığı gün', H ? `${gun(H.hazirlandi)}, ${H.yol === 'api' ? 'Claude API ile' : 'Claude Code oturumunda'}` : YOK)
    if (H?.taslak) satir('Durum', 'Taslak: son denetimi eksik', soluk(taslakSozu(H.taslak)[0].toLocaleUpperCase('tr') + taslakSozu(H.taslak).slice(1) + '.'))
    { const X = Array.isArray(H?.notlar) ? H.notlar : [], N = notlari(X, ders), kalan = H?.not_sayisi - X.length; if (N.length) { satir('Bakılacaklar', ...N, kalan > 0 ? `Ayrıca ${kalan} not daha var.` : '', X.some(x => Kunye.notTuru(x?.konu) < 2) ? soluk('Dersi başkasına anlatmadan önce adı yazan sayfalara bakın.') : null); L.lastChild.className = 'acik' } }
    satir('Sistem sürümü', H ? H.sistem.surum + (gun(H.sistem.tarih) ? ` (${gun(H.sistem.tarih)})` : '') : YOK, H?.sistem.parmak ? soluk(`Parmak izi ${H.sistem.parmak.slice(0, 16)}`) : null)
    satir('Modeller', ...(H ? modeller(H.modeller) : [YOK]))
    satir('Denetlendiği gün', gun(K.denetim.tarih) || YOK, soluk(suresi(K.denetim)))
    satir('Uzman onayı', K.onay ? [K.onay.ad, gun(K.onay.tarih)].filter(Boolean).join(', ') : 'Yok')
    satir('Dayandığı belgeler', ...(K.kaynaklar.length ? K.kaynaklar.flatMap(k => [k.ad, soluk(k.yayin)]) : [YOK]))
    const ic = yap('div', 'ic2'); ic.tabIndex = 0; ic.setAttribute('role', 'region'); ic.setAttribute('aria-labelledby', h.id); ic.append(L); D.replaceChildren(bas, ic)
    return new Promise(tamam => {
      const son = bitir = (evet) => { if (bitir !== son) return; bitir = null; tamam(evet) }
      if (ekle) { const alt = yap('footer'), b = yap('button', 'dolu', onceki ? 'Yenisiyle değiştir' : 'Rafa ekle'), v = yap('button', 'cizgili', 'Vazgeç'); if (onceki) alt.append(yap('p', '', `Rafınızdaki hâli ${gun(onceki.denetim.tarih)} tarihinde denetlendi. Değiştirince, değişmeyen adımlardaki ilerlemeniz korunur.`)); b.onclick = () => { son(true); D.close() }; v.onclick = () => D.close(); alt.append(b, v); D.append(alt) }
      // önceki pencerenin geç gelen kapanma olayı yenisini kapatmasın
      D.onclose = () => { if (!D.open) son(false) }; D.onclick = (e) => { if (e.target === D && !ekle) D.close() }; D.showModal(); ic.scrollTop = 0
    })
  }
  return { goster, gun, kapat: () => { if (D.open) D.close() } }
}
// akışın taslak nedeni → kişinin okuyacağı söz. Tanınmayan neden olduğu gibi kalır
KunyePenceresi.taslakSozu = (t) => typeof t !== 'string' || !t ? 'son denetimi eksik' : t  // taslak nedenlerinin sözleri bu depoda yok
