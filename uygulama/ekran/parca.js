// Ayar ekranlarının (ses.js, claude.js) ortak parçaları: düğme, bölüm, seçenek takımı, iki dokunuşlu onay, anahtar kutusu.
window.Parca = (yap) => {
  const soz = (e, t) => { if (e.textContent !== t) e.textContent = t }, dugme = (ad, is, sinif) => { const b = yap('button', sinif, ad); b.onclick = () => is(b); return b }, p = (t, sinif) => yap('p', sinif, t), bolum = (sinif, ...ic) => { const s = yap('section', sinif); s.append(...ic.filter(Boolean)); return s }
  // seçenek takımı: yeniden çizilmez, yalnız seçili olan değişir. Ok tuşlarıyla geçilir
  function secimler(etiket, sinif, L, simdi, is) {
    const d = yap('div', sinif), B = L.map(([k, ad, alt]) => { const b = yap('button', 'secenek'); b.setAttribute('role', 'radio'); b.append(yap('b', '', ad)); if (alt) b.append(yap('span', '', alt)); b.onclick = () => { if (k === simdi()) return; is(k); isaretle() }; b.k = k; return b }), isaretle = () => B.forEach(b => { b.setAttribute('aria-checked', b.k === simdi()); b.tabIndex = b.k === simdi() ? 0 : -1 })
    d.setAttribute('role', 'radiogroup'); d.setAttribute('aria-label', etiket); d.append(...B); isaretle(); d.onkeydown = (e) => { const y = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!y) return; e.preventDefault(); const n = B[(B.indexOf(document.activeElement) + y + B.length) % B.length]; n.focus(); n.click() }; return d
  }
  // iki dokunuşlu onay; çift tıklama onay sayılmaz
  const emin = (b, soru) => { if (b.dataset.soru && performance.now() - b.dataset.soru > 600) return true; if (!b.dataset.soru) { const once = b.textContent; b.dataset.soru = performance.now(); b.textContent = soru; setTimeout(() => { if (b.dataset.soru) { delete b.dataset.soru; b.textContent = once } }, 6000) } return false }
  // anahtar kutusu: yazılan görünmez. `bagla` anahtarı önce dener, sonra saklar; olmazsa nedenini `niye` söyler ve yazılan durur
  function anahtarKutusu({ ornek, not, bagla, niye }) {
    const f = yap('form'), g = yap('input'), e = yap('label', '', 'Anahtar'), h = p('', 'kusur'), b = yap('button', 'dolu', 'Bağla'), satir = yap('div', 'yaz'), n = p(not, 'not'); b.type = 'submit'; h.setAttribute('role', 'alert'); n.id = 'anahtarnotu'
    Object.assign(g, { type: 'password', id: 'anahtar', autocomplete: 'off', spellcheck: false, placeholder: ornek }); e.htmlFor = 'anahtar'; g.setAttribute('aria-describedby', 'anahtarnotu'); satir.append(g, b); f.append(e, satir, h, n)
    f.onsubmit = async (o) => { o.preventDefault(); const a = g.value.trim(); if (b.disabled) return; if (!a) { h.textContent = 'Önce anahtarı yapıştırın.'; return g.focus() } b.disabled = true; b.textContent = 'Deneniyor…'; h.textContent = ''; try { await bagla(a); g.value = '' } catch (x) { h.textContent = niye(x); g.select() } b.disabled = false; b.textContent = 'Bağla' }
    return f
  }
  return { soz, dugme, p, bolum, secimler, emin, anahtarKutusu }
}
