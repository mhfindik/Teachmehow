// Seslendirme: dersleri kim okusun. Mac'in kendi sesi ya da kullanıcının ElevenLabs hesabı; her yaşa ayrı ses.
// Anahtar buradan çekirdeğe bir kez geçer ve geri gelmez. Ağ işini, saklamayı ve "aynı yazıya iki kez ödeme"yi çekirdek üstlenir (cekirdek/src/ses.rs).
// raf.js kurar; ders sayfaları kopru.js üzerinden `secili`, `derste`, `dustu` ile konuşur.
window.Seslendirme = ({ cagir, oku, yaz, haber, yap, uyu, KITLE, RENK, dersler, dersAl, disAc, git }) => {
  const $ = (s, k = document) => k.querySelector(s), kok = $('#ses'), D = $('#secim')
  const AD = 'tmh-ses', A = { kaynak: 'mac', model: 'eleven_v4', sesler: {}, ...oku(AD, {}) }, koy = (o) => { Object.assign(A, o); yaz(AD, A) }
  // 1.000 harfin fiyatı, dolar (ElevenLabs'in API fiyat sayfası, 27 Aralık 2026). Yalnız tahmin için
  const MODEL = { eleven_v4: { ad: 'En doğal', fiyat: .08 }, eleven_flash_v2_5: { ad: 'Yarı fiyatına', fiyat: .04 } }
  if (!MODEL[A.model]) A.model = 'eleven_v4'; if (!A.sesler || typeof A.sesler !== 'object') A.sesler = {}; for (const k of Object.keys(A.sesler)) if (typeof A.sesler[k]?.id !== 'string') delete A.sesler[k]
  // yeni modelde konuşma hızı ayarı yok: küçükler için çalarken yavaşlatılır, ses kalınlaşmaz
  const HIZ = { '7-9': .92, '10-13': .96 }, hiz = (kitle) => HIZ[kitle] || 1
  const DENEME = { '7-9': 'Merhaba! Dört sincap yirmi ceviz buldu. Hadi cevizleri eşit paylaştıralım.', '10-13': 'Merhaba! Bu iki kümede ortak olan ne var? Hadi birlikte bakalım.', '14-17': 'Merhaba. Önce durumu okuyalım, sonra kararı sen ver.', yetiskin: 'Merhaba. Önce durumu okuyalım, sonra kararı siz verin.' }
  const binlik = (n) => Math.round(n).toLocaleString('tr-TR'), para = (d) => d < .01 ? '1 sentten az' : d < 1 ? `yaklaşık ${Math.round(d * 100)} sent` : `yaklaşık ${d.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} dolar`, tutar = (harf) => para(harf / 1000 * MODEL[A.model].fiyat)
  // çekirdeğin söylediği aksaklık türü → ekrandaki söz. Burada adı olmayan nedende ElevenLabs'in kendi cümlesi gösterilir
  const NIYE = {
    yok: 'ElevenLabs bağlı değil.', anahtar: 'ElevenLabs bu anahtarı kabul etmedi.', izin: 'Anahtarın bu işe izni yok. ElevenLabs’te anahtara Text to Speech ve Voices (okuma ve yazma) izni verin.', kredi: 'ElevenLabs hakkınız ya da anahtara koyduğunuz sınır dolmuş.', odeme: 'ElevenLabs aboneliğinizde ödenmemiş fatura var.',
    engel: 'ElevenLabs bu hesabı ya da ağı şimdilik kabul etmiyor. VPN açıksa kapatıp yeniden deneyin.', plan: 'Bu ses ElevenLabs’te ücretli plan istiyor.', ses: 'Bu ses ElevenLabs’te bulunamadı.', yer: 'ElevenLabs hesabınızda ses yeri kalmamış. Orada bir sesi silin ya da başka ses seçin.', cok: 'ElevenLabs şu an yoğun.', ag: 'ElevenLabs’e ulaşılamadı. İnternet bağlantınıza bakın.', gec: 'ElevenLabs geç kaldı.', calma: 'Ses geldi ama çalınamadı.',
  }, niye = (h) => { console.error('seslendirme', h?.tur || h, h?.soz || ''); return NIYE[h?.tur] || (h?.tur === 'saklama' ? h.soz : `ElevenLabs isteği yerine getirmedi${h?.soz ? `: “${h.soz}”` : '.'}`) }

  let bagli = null, zincir = '', kotu = null, kotuAn = 0, hesap, duyuru = '', aksaklik = '', oran = {}  // zincir: Anahtar Zinciri açılamadıysa nedeni. kotu: ElevenLabs'e az önce ulaşılamadı. hesap: undefined bakılmadı, null anahtarın görme izni yok. oran: model → harf başına kredi
  const elevenMi = () => A.kaynak === 'eleven', secili = (kitle) => (elevenMi() && A.sesler[kitle]) || null
  // yoğunlukta ve sunucu hatasında bir daha denenir; bağlantı kopmasında denenmez, çünkü ilk istek ücretlenmiş olabilir
  const sabirla = async (f, kez, sursun = () => true) => { for (let n = 1; ; n++) try { return await f() } catch (h) { if (n >= kez || !['cok', 'sunucu'].includes(h?.tur)) throw h; for (let k = 0; k < 5 * 2 ** n && sursun(); k++) await uyu(150); if (!sursun()) throw h } }
  // olan: derste, parası ödenmiş ses hangi kalitede olursa olsun çalar
  const okut = (ders, s, metin, olan = false) => sabirla(() => cagir('ses_oku', { ders, ses: s.id, model: A.model, metin, olan }), 2)

  // ---- çalmak: aynı anda tek ses
  let calan = null
  const sus = () => { const c = calan; calan = null; if (c) { c.ses?.pause(); speechSynthesis.cancel(); c.bitti() } }
  async function cal(dugme, getir, kitle) {
    const once = calan?.dugme; sus(); if (once && once === dugme) return; const c = calan = { dugme, bitti: () => { dugme?.removeAttribute('data-calan'); if (c.url) URL.revokeObjectURL(c.url) } }; dugme?.setAttribute('data-calan', 'bekle')
    try { const b = await getir(); if (calan !== c) return; c.url = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })); c.ses = new Audio(c.url); c.ses.playbackRate = hiz(kitle); c.ses.onended = c.ses.onerror = () => { if (calan === c) sus() }; dugme?.setAttribute('data-calan', 'caliyor'); await c.ses.play().catch(h => { throw { tur: 'calma', soz: String(h) } }) } catch (h) { const benim = calan === c; if (benim) sus(); else c.bitti(); if (benim) throw h }
  }
  const macSesi = () => speechSynthesis.getVoices().find(v => /^tr/i.test(v.lang) && v.localService !== false)
  const macDene = (dugme) => { const once = calan?.dugme; sus(); if (once === dugme) return; const u = new SpeechSynthesisUtterance(DENEME.yetiskin), c = calan = { dugme, bitti: () => dugme.removeAttribute('data-calan') }; u.voice = macSesi(); u.lang = 'tr-TR'; dugme.setAttribute('data-calan', 'caliyor'); u.onend = u.onerror = () => { if (calan === c) sus() }; speechSynthesis.speak(u) }

  const { soz, dugme, p, bolum, secimler, emin, anahtarKutusu } = Parca(yap)

  // ---- ekran: üstte kim okusun, altında ona göre bölümler
  const ust = [yap('h1', '', 'Seslendirme'), secimler('Dersleri kim okusun?', 'okuyan', [['mac', 'Mac’in sesi', 'Ücretsizdir, internet istemez.'], ['eleven', 'ElevenLabs', 'Daha doğal konuşur. Kendi hesabınızla çalışır; okunan harf kadar siz ödersiniz.']], () => A.kaynak, (k) => { koy({ kaynak: k }); if (k === 'mac') hepsiniDurdur('ayar'); ciz(); if (bagli) say(); bak() })], govde = yap('div')
  function ciz() {
    if (kok.hidden) return; if (calan && govde.contains(calan.dugme)) sus(); if (!ust[0].isConnected) kok.replaceChildren(...ust, govde)
    govde.replaceChildren(...(!elevenMi() ? [mac()] : bagli === null ? [zincir ? bolum('serit', p(`${zincir} Anahtarınız orada duruyor; zinciri açıp yeniden deneyin.`), dugme('Yeniden dene', () => { zincir = ''; ciz(); bak() }, 'cizgili')) : bolum('serit', p('Bakılıyor…'))] : bagli ? [hesapSeridi(), duvar(), derslerListesi(), alt()] : [baglama(), alt()]))
  }
  let bakildi = false; const macBekle = async () => { for (let n = 0; n < 25 && !macSesi(); n++) await uyu(100); bakildi = true; if (!elevenMi()) ciz() }  // Mac'in ses listesi sayfa açıldıktan biraz sonra dolar
  const mac = () => { const v = macSesi(); return v ? bolum('serit', p(`Bu Mac’teki Türkçe ses: ${v.name}. Bütün yaşlar için aynı ses okur.`), dugme('Örneği dinle', macDene, 'cal')) : bolum('serit', p(bakildi ? 'Bu Mac’te Türkçe ses yok, bu yüzden derslerde “Dinle” görünmez. Sistem Ayarları’nda Erişilebilirlik bölümünden Türkçe bir ses indirebilirsiniz.' : 'Bakılıyor…')) }

  // ---- bağlama
  function baglama() {
    const s = bolum('baglama'), ucret = p('', 'not'), f = anahtarKutusu({
      ornek: 'sk_…', not: 'Anahtar bu Mac’in Anahtar Zinciri’nde saklanır. Bu ekranda bir daha görünmez, Claude’a gitmez.', niye: (x) => niye(x) + (x?.tur === 'anahtar' ? ' Bütününü kopyalayamadıysanız ElevenLabs’te yeni bir anahtar açın.' : ''),
      bagla: async (a) => { await cagir('ses_bagla', { anahtar: a }); bagli = true; hesap = undefined; duyuru = aksaklik = ''; kotu = null; ciz(); say(); bak() },
    })
    const L = yap('ol'), bir = yap('li'), iki = yap('li'); bir.append(yap('h2', '', 'Anahtar oluşturun'), p('ElevenLabs’te hesabınız yoksa önce açın. Sonra yeni bir API anahtarı oluşturun; Text to Speech, Voices (okuma ve yazma) ve User (okuma) izinleri yeter. Orada harcama sınırı da koyabilirsiniz.'), p('Çıkan anahtarı hemen kopyalayın: ElevenLabs bütününü bir daha göstermez.'), dugme('ElevenLabs’i aç', () => disAc('https://elevenlabs.io/app/api/api-keys'), 'cizgili'), p('Türkçe kitaplık sesleri ücretli plan ister; en küçüğü ayda 6 dolar.', 'not'), ucret); iki.append(yap('h2', '', 'Buraya yapıştırın'), f, p('Bağlanana kadar dersleri Mac’in sesi okur.', 'not')); L.append(bir, iki); s.append(L)
    say().then(() => { const U = dersler().filter(k => DURUM.has(k.id)).slice(0, 4).map(k => `${k.baslik} ${tutar(DURUM.get(k.id).tum)}`); if (U.length) ucret.textContent = `Bir dersi baştan sona okutmak: ${U.join('; ')}.` }); return s
  }
  // ---- hesap: ne bağlı, ne kaldı, son aksaklık
  let H = null
  function hesapSeridi() {
    H = { ad: yap('b'), kalan: p(''), son: p('', 'kusur') }; const d = yap('div'), k = dugme('Bağlantıyı kaldır', async (b) => { if (!emin(b, 'Emin misiniz? Evet')) return; hepsiniDurdur('kes'); try { await cagir('ses_kes'); bagli = false; hesap = undefined; ciz() } catch (x) { haber(niye(x), '', null, true) } }, 'ince'); d.append(H.ad, H.kalan, H.son); hesapYaz()
    return bolum('serit', d, secimler('Ses kalitesi', 'kalite', Object.entries(MODEL).map(([id, m]) => [id, m.ad, `1.000 harf ${Math.round(m.fiyat * 100)} sent`]), () => A.model, (id) => { koy({ model: id }); say() }), k)
  }
  function hesapYaz() {
    if (!H) return; const h = hesap, plan = !h?.plan ? '' : h.plan === 'free' ? ', ücretsiz plan' : `, ${h.plan[0].toUpperCase()}${h.plan.slice(1).replace(/_/g, ' ')} planı`; soz(H.ad, 'Bağlı' + plan); soz(H.son, aksaklik && `Derste son aksaklık: ${aksaklik}`)
    soz(H.kalan, duyuru || (h === undefined ? 'Hesabınıza bakılıyor…' : h === null ? 'Kalan hakkınız görünmüyor; görmek için anahtara User (okuma) izni verin. Seslendirme yine çalışır.' : h.sinir ? `Bu dönem ${binlik(h.kullanilan)} / ${binlik(h.sinir)} kredi kullanıldı${h.yenilenme ? `, ${new Date(h.yenilenme * 1000).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} günü yenilenir` : ''}.` : ''))
  }

  // ---- her yaşa bir ses
  function duvar() {
    const d = bolum('yaslar'); for (const [kitle, ad] of Object.entries(KITLE)) {
      const v = A.sesler[kitle], a = yap('article'), dz = yap('div', 'dz'); a.style.setProperty('--renk', RENK[kitle]); a.append(yap('h2', '', ad), yap('b', '', v ? v.ad : 'Ses seçilmedi'), p(v ? v.tanim || '' : 'Seçene kadar Mac’in sesi okur.'))
      if (v) { const o = dugme('Örneği dinle', (b) => cal(b, () => okut('deneme', v, DENEME[kitle]), kitle).catch(h => haber(niye(h))), 'cal'); o.setAttribute('aria-label', `${ad}: örneği dinle`); dz.append(o) }
      const s = dugme(v ? 'Değiştir' : 'Ses seç', () => secimAc(kitle)); s.dataset.odak = 'sec-' + kitle; s.setAttribute('aria-label', `${ad}: ${v ? 'sesi değiştir' : 'ses seç'}`); dz.append(s); a.append(dz); d.append(a)
    } return d
  }

  // ---- ses seçme penceresi
  const CINS = { female: 'kadın', male: 'erkek' }, YAS = { young: 'genç', middle_aged: 'orta yaşlı', old: 'yaşlı' }, KULLANIM = { narrative_story: 'öykü anlatımı', informative_educational: 'öğretici anlatım', conversational: 'sohbet', characters_animation: 'karakter sesi', social_media: 'sosyal medya', entertainment_tv: 'eğlence', advertisement: 'reklam' }
  const dilAdi = (d) => { try { return new Intl.DisplayNames(['tr'], { type: 'language' }).of(d) } catch { return '' } }
  const tanim = (v) => [CINS[v.cinsiyet] && `${YAS[v.yas] ? YAS[v.yas] + ' ' : ''}${CINS[v.cinsiyet]}`, KULLANIM[v.kullanim], v.dil && v.dil !== 'tr' && dilAdi(v.dil) && `asıl dili ${dilAdi(v.dil)}`, v.ek && 'ek ücretli'].filter(Boolean).join(', ').replace(/^./, c => c.toLocaleUpperCase('tr'))
  const UYGUN = { '7-9': [['narrative_story', 'characters_animation', 'conversational'], ['young']], '10-13': [['narrative_story', 'conversational', 'informative_educational'], ['young']], '14-17': [['informative_educational', 'conversational', 'narrative_story'], ['young', 'middle_aged']], yetiskin: [['informative_educational', 'narrative_story', 'conversational'], ['middle_aged', 'young']] }
  const puan = (v, [K, Y]) => { const k = K.indexOf(v.kullanim), y = Y.indexOf(v.yas); return (k < 0 ? 0 : (3 - k) * 2) + (y < 0 ? 0 : 1.5 - y * .75) + (v.dil === 'tr' ? 9 : 0) }
  const duz = (s) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i')  // aramada I, ı, İ ve i ayrılmaz
  let acilis = 0
  function secimAc(kitle) {
    sus(); const bu = ++acilis, acikMi = () => D.open && bu === acilis, LISTE = {}, DAHASI = { kitaplik: false }, bas = yap('header'), kapat = dugme('Kapat', () => D.close()), durum = p('', 'durum'), ul = yap('ul'), ara = yap('input'), suz = yap('div', 'suz'); let yer = hesap?.plan === 'free' ? 'hesap' : 'kitaplik', cins = '', sira = 0, denenen = '', secildi = false
    durum.setAttribute('role', 'status'); D.style.setProperty('--renk', RENK[kitle]); { const h = yap('h2', '', `${KITLE[kitle]} için ses`); h.id = 'secimadi'; h.tabIndex = -1; h.autofocus = true; bas.append(h, kapat) } D.setAttribute('aria-labelledby', 'secimadi'); Object.assign(ara, { type: 'search', placeholder: 'Ada göre ara' }); ara.setAttribute('aria-label', 'Ada göre ara'); let araSaati = 0, sayfa = 0; ara.oninput = () => { clearTimeout(araSaati); araSaati = yer === 'kitaplik' && ara.value.trim().length > 1 ? setTimeout(() => { araSaati = 0; dahaAl(ara.value.trim(), 0) }, 600) : 0; listele() }  // kitaplık yüzer yüzer gelir: aranan ad ElevenLabs'e de sorulur
    const yerler = yap('div', 'sekme'), cinsler = yap('div', 'sekme'), sekme = (kap, L, al, ver) => { const isaretle = () => { for (const b of kap.children) b.setAttribute('aria-pressed', b.k === al()) }; kap.append(...L.map(([k, ad]) => { const b = yap('button', '', ad); b.onclick = () => { ver(k); isaretle(); yukle() }; b.k = k; return b })); isaretle() }
    sekme(yerler, [['kitaplik', 'Türkçe kitaplık'], ['hesap', 'Hesabınızdakiler']], () => yer, (k) => { yer = k }); sekme(cinsler, [['', 'Hepsi'], ['female', 'Kadın'], ['male', 'Erkek']], () => cins, (k) => { cins = k }); suz.append(yerler, cinsler, ara); D.replaceChildren(bas, suz, durum, ul)
    // bu yaşın hazır dersi varsa ses değişince yeniden okutmak gerekir: önce söylenir
    const hazirlar = dersler().filter(k => k.kitle === kitle && DURUM.get(k.id)?.hazir === DURUM.get(k.id)?.toplam && DURUM.has(k.id)).length, HIC = 'Ücretsiz planda buradan okutulabilecek ses yok. ElevenLabs’te planınızı yükseltin ya da Mac’in sesini kullanın.'
    const olagan = () => hesap?.plan === 'free' && yer === 'kitaplik' ? LISTE.hesap && !LISTE.hesap.length ? HIC : 'Kitaplık sesleri ücretsiz planda uygulamadan okutulamaz; ElevenLabs ücretli plan istiyor. “Hesabınızdakiler”e bakın.' : hazirlar ? `Bu yaşın ${hazirlar} dersi şimdiki sesle hazır. Ses değişirse yeniden okutmak ücretlidir; eski sese dönerseniz kayıtları durur.` : 'Örnekler ücretsizdir. Seçtiğiniz ses, denemek için kısa bir cümle okur (yaklaşık 70 harf). Bu yaşa en uygun etiketliler önce gelir.'
    function listele() {
      const L = LISTE[yer]; if (!L) return; if (calan && ul.contains(calan.dugme)) sus(); const s = duz(ara.value.trim()), G = L.filter(v => (!cins || v.cinsiyet === cins) && (!s || duz(v.ad).includes(s))).map((v, n) => [v, puan(v, UYGUN[kitle]), n]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0])
      ul.replaceChildren(...G.map(v => { const li = yap('li'), o = dugme('', (b) => cal(b, () => cagir('ses_ornek', { url: v.ornek }).then(b => { kotu = null; return b }), 'yetiskin').catch(h => { durum.textContent = h?.tur === 'ag' ? niye(h) : 'Bu sesin örneği açılmadı.' }), 'ornek'), m = yap('div'), secili_ = A.sesler[kitle]?.kaynak === v.id, b = dugme(denenen === v.id ? 'Deneniyor…' : secili_ ? 'Seçili' : 'Seç', () => sec(v, b), 'dolu'); b.toggleAttribute('data-secili', secili_); b.disabled = !!denenen; o.disabled = !v.ornek; o.setAttribute('aria-label', `${v.ad}: örneği dinle`); b.setAttribute('aria-label', `${v.ad}: ${secili_ ? 'seçili' : 'seç'}`); m.append(yap('b', '', v.ad), yap('span', '', tanim(v))); li.append(o, m, b); return li }), ...(yer === 'kitaplik' && DAHASI.kitaplik && !s ? [(() => { const li = yap('li', 'daha'), b = dugme('Daha fazla ses', () => { b.disabled = true; dahaAl('', ++sayfa) }, 'dolu'); li.append(b); return li })()] : []))
      if (!denenen) durum.textContent = G.length ? olagan() : araniyor || araSaati ? 'Kitaplıkta aranıyor…' : L.length ? 'Bu aramaya uyan ses yok.' : yer === 'hesap' ? hesap?.plan === 'free' ? HIC : 'Hesabınızda ses yok; kitaplıktan seçin.' : 'Kitaplıkta Türkçe ses bulunamadı.'
    }
    async function yukle() { const n = ++sira, y = yer; if (LISTE[y]) return listele(); ul.replaceChildren(); durum.textContent = 'Sesler alınıyor…'; try { const [L, d] = await cagir('ses_listesi', { kitaplik: y === 'kitaplik', ara: '', sayfa: 0 }); LISTE[y] = L; DAHASI[y] = d } catch (h) { if (n === sira && acikMi()) durum.textContent = niye(h); return } if (n === sira && acikMi()) listele() }
    let araniyor = 0
    async function dahaAl(soz, s) { araniyor++; listele(); try { const [L, d] = await cagir('ses_listesi', { kitaplik: true, ara: soz, sayfa: s }), var_ = new Set((LISTE.kitaplik ||= []).map(v => v.id)); LISTE.kitaplik.push(...L.filter(v => !var_.has(v.id))); if (!soz) DAHASI.kitaplik = d } catch (h) { if (acikMi()) haber(niye(h)) } araniyor--; if (acikMi() && yer === 'kitaplik') listele() }
    // önce denenir, sonra seçilir: plan, izin ya da hak sorunu derste değil burada çıkar. Pencere o arada kapanırsa vazgeçilmiş sayılır
    async function sec(v) {
      if (denenen) return; sus(); denenen = v.id; listele(); durum.textContent = `${v.ad} kısa bir cümle okuyacak…`
      try {
        let id = Object.values(A.sesler).find(s => s.kaynak === v.id)?.id || v.id, ses; const dene = () => okut('deneme', { id }, DENEME[kitle])
        // bazı kitaplık sesleri ancak hesaba eklenince okur; daha önce eklendiyse hesaptaki kimliği kullanılır
        try { ses = await dene() } catch (h) { if (h?.tur !== 'ses' || !v.sahip || !acikMi()) throw h; try { id = await cagir('ses_ekle', { sahip: v.sahip, id: v.id, ad: v.ad }) } catch (e) { if (e?.tur !== 'ekli') throw e; const [L] = await cagir('ses_listesi', { kitaplik: false, ara: '', sayfa: 0 }), b = L.find(x => x.ad === v.ad); if (!b) throw h; id = b.id } ses = await dene() }
        if (!acikMi()) return; koy({ sesler: { ...A.sesler, [kitle]: { id, kaynak: v.id, ad: v.ad, tanim: tanim(v) } } }); secildi = true; D.close(); ciz(); say(); bak(); await cal($(`[data-odak="sec-${kitle}"]`, kok)?.previousElementSibling, async () => ses, kitle).catch(h => haber(niye(h)))
      } catch (h) { if (!acikMi()) return; denenen = ''; listele(); durum.textContent = niye(h) + (h?.tur === 'plan' ? ' “Hesabınızdakiler”den bir ses seçin ya da ElevenLabs’te planınızı yükseltin.' : '') }
    }
    // önceki pencerenin geç gelen kapanma haberi, yeni açılanı boşaltmaz
    D.onclose = () => { if (bu !== acilis || D.open) return; if (!secildi) sus(); D.replaceChildren(); $(`[data-odak="sec-${kitle}"]`, kok)?.focus() }; D.onclick = (e) => { if (e.target === D) D.close() }; D.showModal(); yukle()
  }

  // ---- dersi şimdiden seslendirmek: "Dinle"nin okuyacağı adım yazıları, harfi harfine aynı (Seslik.adim). Yazı her seferinde dersten yeniden kurulur: ders yenilenmiş olabilir
  const DURUM = new Map(), ISLER = new Map(), SATIR = new Map()  // ders → hazır, toplam, kalan harf, bütün harf; süren iş; ekrandaki satır
  const yazilari = async (id) => { const k = dersler().find(k => k.id === id), D = await dersAl(id); return [...new Set(D.senaryo.adimlar.map(a => Seslik.adim(a, k.oynatici === 'cocuk')).filter(Boolean))] }
  let sayim = 0
  async function say(yalniz) {
    const bu = yalniz ? sayim : ++sayim, model = A.model; if (!cagir) return; const o = await cagir('ses_ozet').catch(() => null); if (o) oran = o.oran || {}
    for (const k of yalniz ? [yalniz] : dersler()) { const v = A.sesler[k.kitle]; try { const M = await yazilari(k.id), sor = (olan) => v ? cagir('ses_hazir', { ders: k.id, ses: v.id, model, metinler: M, olan }) : M.map(() => false), H_ = await sor(false), O_ = await sor(true); if (bu !== sayim || model !== A.model) return; DURUM.set(k.id, { toplam: M.length, hazir: H_.filter(Boolean).length, olan: O_.filter(Boolean).length, harf: M.reduce((t, m, n) => t + (H_[n] ? 0 : m.length), 0), tum: M.reduce((t, m) => t + m.length, 0) }) } catch (h) { console.error(h) } satirYaz(k) } altYaz(o)
  }
  function derslerListesi() {
    const s = bolum('seslenen', yap('h2', '', 'Dersi şimdiden seslendirin'), p('Adımların yazısı önceden hazırlanır; beklemeden, internetsiz çalar. Seslendirmezseniz her yazı “Dinle”ye ilk basıldığında hazırlanır; çocuk dersindeki ipucu, açıklama ve hazır sorular her zaman böyledir. Hazırlanmış yazıya ikinci kez ödenmez. Ücret ElevenLabs planınızın kredisinden düşer, dolar tutarı tahmindir.')), l = yap('div', 'liste'); SATIR.clear()
    for (const k of dersler()) { const e = yap('div', 'ders'), m = yap('div'), hal = yap('span', 'hal'), b = yap('button'); e.style.setProperty('--renk', RENK[k.kitle] || RENK.yetiskin); m.append(yap('b', '', k.baslik), yap('span', '', KITLE[k.kitle] || '')); hal.setAttribute('role', 'status'); let an = 0; b.onclick = () => { if (performance.now() - an < 600) return; an = performance.now(); const is = ISLER.get(k.id); if (is) { is.dur ||= 'kisi'; satirYaz(k) } else seslendir(k) }; e.append(m, hal, b); l.append(e); SATIR.set(k.id, { hal, b }); satirYaz(k) }
    s.append(l); return s
  }
  // satır yerinde yazılır: iş ilerlerken düğme yeniden kurulmaz, klavye odağı kaybolmaz
  function satirYaz(k) {
    const s = SATIR.get(k.id); if (!s) return; const d = DURUM.get(k.id), is = ISLER.get(k.id), v = A.sesler[k.kitle], tam = !!d && d.hazir === d.toplam, adim = d && `${d.hazir} / ${d.toplam} adım hazır`, kredi = d && oran[A.model] ? d.harf * oran[A.model] : 0, az = hesap?.sinir && kredi > hesap.sinir - hesap.kullanilan
    soz(s.hal, !d ? '' : is ? adim : !v ? 'Önce bu yaş için ses seçin.' : tam ? k.oynatici === 'cocuk' ? 'Adımları hazır.' : 'Hazır, internetsiz de okunur.' : `${d.olan === d.toplam ? 'Yarı fiyatlı sesle hazır. Yenilemek ' : ''}${binlik(d.harf)} harf, ${tutar(d.harf)}${d.hazir ? `. ${adim}` : ''}${az ? '. Kalan hakkınız yetmeyebilir' : ''}`)
    s.b.hidden = !d || !v || (tam && !is); s.b.disabled = !!is?.dur; s.b.className = is ? 'cizgili' : 'dolu'; soz(s.b, is ? is.dur ? 'Duruyor…' : 'Durdur' : d?.hazir ? 'Kalanı seslendir' : 'Seslendir'); s.b.setAttribute('aria-label', `${k.baslik}: ${s.b.textContent}`)
  }
  // bütün dersler birlikte aynı anda en çok iki istek yollar: hesabın eşzamanlı sınırını uygulamanın kendisi doldurmasın
  let acik = 0; const bekleyen = [], sirayla = async (f) => { while (acik >= 2) await new Promise(r => bekleyen.push(r)); acik++; try { return await f() } finally { acik--; bekleyen.shift()?.() } }
  // neden: ayar (ses ya da kaynak değişti), kes (bağlantı kaldırıldı), ders (ders yenilendi ya da kaldırıldı), sil. Süren istekler bitince söz verir
  const hepsiniDurdur = (neden, yalniz) => Promise.all([...ISLER].filter(([id]) => !yalniz || id === yalniz).map(([, is]) => { is.dur ||= neden; return is.biter })), DURDU = { ayar: 'ses ayarı değişti', kes: 'bağlantı kaldırıldı' }
  async function seslendir(k) {
    const v = A.sesler[k.kitle], model = A.model, is = { dur: '' }; if (!v || ISLER.has(k.id)) return; let bitti; is.biter = new Promise(r => { bitti = r }); ISLER.set(k.id, is); satirYaz(k); let hata = null
    const sursun = () => { if (!is.dur && !(elevenMi() && bagli && A.model === model && A.sesler[k.kitle]?.id === v.id && dersler().some(d => d.id === k.id))) is.dur = 'ayar'; return !is.dur && !hata }
    try {
      const M = await yazilari(k.id), H_ = await cagir('ses_hazir', { ders: k.id, ses: v.id, model, metinler: M, olan: false }), kalan = M.filter((_, n) => !H_[n])
      const isci = async () => { while (kalan.length && sursun()) await sirayla(async () => { if (!kalan.length || !sursun()) return; const m = kalan.shift(); try { await sabirla(() => cagir('ses_hazirla', { ders: k.id, ses: v.id, model, metin: m }), 5, sursun); const d = DURUM.get(k.id); if (d) { d.hazir++; d.harf -= m.length } satirYaz(k) } catch (h) { hata ||= h } }) }
      await Promise.all([isci(), isci()])
    } catch (h) { hata ||= h }
    // satır, iş kayıttan silinmeden yeniden sayılır: arada düğmeye basmak işi baştan başlatmasın
    bitti(); const varMi = dersler().some(d => d.id === k.id); if (varMi && is.dur !== 'sil') await say(k); ISLER.delete(k.id); satirYaz(k); const d = DURUM.get(k.id)
    if (is.dur === 'ders') { if (varMi) haber(`“${k.baslik}” yenilendi, seslendirme durdu. Kalanı için yeniden basın.`) } else if (DURDU[is.dur]) haber(`“${k.baslik}” yarım kaldı, çünkü ${DURDU[is.dur]}. Hazır olanlar duruyor.`); else if (is.dur) { /* kişi durdurdu ya da sildi: görüyor */ } else if (hata) haber(`${niye(hata)} “${k.baslik}” yarım kaldı; hazır olanlar duruyor.`, '', null, true); else if (d && d.hazir === d.toplam) haber(`“${k.baslik}” seslendirildi.`); bak()
  }

  // ---- en altta: ne gidiyor, ne harcandı, ne kadar yer tutuyor
  const alt = () => { const s = bolum('dip', p('ElevenLabs’e yalnız okunacak yazı gider, öğrenenin adı gitmez. Çocuk dersinde okunan ipucu ve açıklama, verilen cevaba göre değişir.')); setTimeout(altYaz); return s }
  async function altYaz(o) {
    o ||= cagir && await cagir('ses_ozet').catch(() => null); const s = $('.dip', kok); if (!o || !s || s.querySelector('[data-soru]')) return; const harf = Object.values(o.harf).reduce((a, b) => a + b, 0), dolar = Object.entries(o.harf).reduce((t, [m, h]) => t + h / 1000 * (MODEL[m]?.fiyat || .08), 0); s.querySelectorAll('.harcanan,button').forEach(x => x.remove()); if (!harf && !o.dosya) return
    s.append(p(`Bu uygulamadan şimdiye kadar ${binlik(harf)} harf okutuldu, ${para(dolar)}. Kayıtlı sesler ${o.bayt < 1e6 ? '1 MB’tan az' : binlik(o.bayt / 1e6) + ' MB'} yer tutuyor.`, 'harcanan')); if (o.dosya) s.append(dugme('Kayıtlı sesleri sil', async (b) => { if (!emin(b, 'Yeniden okutmak ücretli. Silinsin mi? Evet')) return; delete b.dataset.soru; b.disabled = true; b.textContent = 'Siliniyor…'; await hepsiniDurdur('sil'); try { await cagir('ses_sil') } catch (x) { haber(niye(x), '', null, true) } say() }, 'ince'))
  }

  // ---- açılınca: bağlı mı, hesapta ne kaldı. Hesap sorulamazsa ekran yine çalışır
  async function bak() {
    if (!elevenMi() || !cagir) return; if (bagli === null) { try { bagli = await cagir('ses_bagli'); zincir = '' } catch (h) { zincir = niye(h) } ciz(); if (bagli) say() } if (!bagli) return
    try { const h = await cagir('ses_hesap'); if (!bagli) return; hesap = h; duyuru = ''; kotu = null } catch (h) { duyuru = h?.tur === 'anahtar' ? 'ElevenLabs bu anahtarı artık kabul etmiyor. Bağlantıyı kaldırıp yeni anahtar girin.' : niye(h) } hesapYaz(); for (const k of dersler()) satirYaz(k)
  }

  // ---- derslerden gelen istekler (kopru.js)
  let soylenen = ''  // aynı aksaklık bir ders boyunca bir kez söylenir
  return {
    ac: () => { kok.hidden = false; ciz(); if (bagli) say(); bak(); if (!bakildi) macBekle() }, kapat: () => { sus(); if (D.open) D.close(); kok.hidden = true; kok.replaceChildren(); H = null; SATIR.clear() },
    // ders eklendi, yenilendi ya da kaldırıldı: o dersin süren seslendirmesi eski yazıyı okutmasın
    yenile: (id) => { hepsiniDurdur('ders', id); if (!kok.hidden && elevenMi() && bagli) { ciz(); say() } }, dersAcildi: () => { soylenen = '' }, hiz, secili,
    // derste bekletmez: ses 20 saniyede gelmezse Mac okur, istek arkada sürer ve sonraki basışta hazırdır. Az önce ulaşılamadıysa bir dakika boyunca yalnız diskteki sese bakılır
    async derste(ders, kitle, metin) {
      const s = secili(kitle), hazir = (await cagir('ses_hazir', { ders, ses: s.id, model: A.model, metinler: [metin], olan: true }))[0]; if (!hazir && kotu && Date.now() - kotuAn < 60000) throw kotu
      const is = okut(ders, s, metin, true); is.then(() => { if (!hazir) { kotu = null; aksaklik = '' } }, () => {}); try { return await Promise.race([is, uyu(20000).then(() => { throw { tur: 'gec' } })]) } catch (h) { if (['ag', 'gec'].includes(h?.tur)) { kotu = h; kotuAn = Date.now() } throw h }
    },
    dustu: (h, macVar) => { const s = niye(h); aksaklik = s; if (soylenen === s) return; soylenen = s; haber(`${s} ${macVar ? 'Şimdilik Mac’in sesi okuyor.' : 'Bu Mac’te Türkçe ses olmadığı için okunamadı.'}`, 'Seslendirme', () => git()) },
  }
}
