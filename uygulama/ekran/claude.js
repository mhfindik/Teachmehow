// Claude: kullanıcının kendi API anahtarı ve onunla açılan iki iş, yetişkin dersinde yazarak soru sormak ve yeni ders hazırlatmak (hazirla.js).
// Anahtar buradan çekirdeğe bir kez geçer ve geri gelmez. İsteği, yaş kuralını, aylık sınırı ve harcama kaydını çekirdek tutar (cekirdek/src/claude.rs).
// raf.js kurar; ders sayfaları kopru.js üzerinden `bagli`, `sor`, `harcanan` ile konuşur.
window.ClaudeBaglantisi = ({ cagir, haber, yap, KITLE, RENK, dersler, dersAl, disAc, dersAc, hazirlama }) => {
  const kok = document.querySelector('#baglanti'), { soz, dugme, p, bolum, secimler, emin, anahtarKutusu } = Parca(yap)
  const MODEL = { 'claude-sonnet-5-6': ['Sonnet 5.6', 'Hızlı ve ucuz'], 'claude-opus-5-6': ['Opus 5.6', 'Daha güçlü, iki katı ücret'] }, SINIR = [2, 5, 10, 20]
  const para = (d, hane = 2) => `${d.toLocaleString('tr-TR', { minimumFractionDigits: hane, maximumFractionDigits: hane })} dolar`, sent = (d) => d < .015 ? 'yaklaşık 1 sent' : `yaklaşık ${Math.round(d * 100)} sent`
  // çekirdeğin söylediği aksaklık türü → ekrandaki söz. Burada adı olmayan nedende Claude'un kendi cümlesi gösterilir
  const NIYE = {
    yok: 'Claude bağlı değil.', anahtar: 'Claude bu anahtarı artık kabul etmiyor. Claude ekranında bağlantıyı kaldırıp yeni anahtar girin.', alan: 'Bu anahtar tek bir çalışma alanına bağlı değil. Console’da “Scope” için bir çalışma alanı seçerek yeni anahtar oluşturun.', izin: 'Bu anahtarın Claude’a soru sorma izni yok.', saklamasiz: 'Seçili model, 30 günlük veri saklaması kapalı olan çalışma alanında açılmıyor. Claude ekranından öteki modeli seçin.', kredi: 'Claude API hesabınızda kredi kalmamış.',
    kota: 'Claude API hesabınızın harcama sınırına gelindi. Sınırı Console’dan görebilirsiniz.', model: 'Bu anahtarla seçili model kullanılamıyor. Claude ekranından öteki modeli seçin.', cok: 'Claude hesabınıza kısa sürede çok istek geldi. Biraz sonra yeniden deneyin.', mesgul: 'Claude şu an yoğun. Biraz sonra yeniden deneyin.', ag: 'Claude’a ulaşılamadı. İnternet bağlantınıza bakın.',
    ret: 'Claude bu soruyu cevaplamadı. Kaynak kartında arayabilirsiniz.', yas: 'Bu derste soru kutusu yok.', kopya: 'Teachmehow’un açık olan başka bir kopyası bu anahtarla ders hazırlıyor. Önce orada durdurun.', sunucu: 'Claude’dan tam bir cevap gelmedi. Yeniden deneyin.', kesildi: 'Cevap yarıda kesildi.',
  }, niye = (h) => { if (h?.tur !== 'kesildi') console.error('claude', h?.tur || h, h?.soz || ''); return h?.tur === 'sinir' ? `Bu ay için koyduğunuz ${para(ozet?.sinir ?? +h.soz, 0)} sınırını aşabileceği için soru gönderilmedi. Sınırı Claude ekranından değiştirebilirsiniz.` : NIYE[h?.tur] || (h?.tur === 'saklama' ? h.soz : `Claude isteği yerine getirmedi${h?.soz ? `: “${h.soz}”` : '.'}`) }

  let donus = null  // nereden gelindi: { ad, yeni, is }. Bağlanınca oraya dönülür, hiçbir şey kendiliğinden başlamaz
  let bagli = null, zincir = '', ozet = null, aksaklik = '', aksakTur = ''  // zincir: Anahtar Zinciri açılamadıysa nedeni
  // Kartın boyundan: 1,9 harf 1 jeton; adımın verisi ile soru 1.500, cevap (düşünmesiyle) 850 jeton. Kart beş dakika hatırlanır; o arada gelen soru onu yeniden ödemez
  const KART = new Map(), tahmin = (harf) => { const [girdi, yazma, okuma, cikti] = ozet.fiyat[ozet.model], j = harf / 1.9, ek = 1500 * girdi + 850 * cikti; return [(j * yazma + ek) / 1e6, (j * okuma + ek) / 1e6] }
  const sorulan = () => dersler().filter(k => k.kitle === 'yetiskin' && k.oynatici === 'yetiskin')

  function ciz() {
    if (kok.hidden) return; const tanit = bolum('tanit', yap('h1', '', 'Claude'), yap('h2', '', 'Ders hazırlatın, soru sorun'), p('Hazır konularda yeni dersi Claude hazırlar. Yetişkin derslerinde aklınıza takılanı da yazarak sorarsınız: Claude dersin kaynak kartına bakarak cevaplar, dayandığı maddeyi gösterir; açık uçlu cevaplarınızı da değerlendirir. Rafınızdaki dersleri okumak için gerekmez.'))
    kok.replaceChildren(...(donus ? [donusBandi()] : []), tanit, ...(bagli === null ? [zincir ? bolum('serit', p(`${zincir} Anahtarınız orada duruyor; zinciri açıp yeniden deneyin.`), dugme('Yeniden dene', () => { zincir = ''; ciz(); bak().then(ciz) }, 'cizgili')) : bolum('serit', p('Bakılıyor…'))] : bagli ? [hesap(), sinirlar(), dersleri()] : [baglama()]), bolum('dip', p('Soru sorarken Claude’a sorunuz ya da değerlendirttiğiniz cevap, bulunduğunuz adımın metni, o dersteki son sorularınız ve dersin kaynak kartı gider; adınız ve ilerlemeniz gitmez. 18 yaşından küçüklere hazırlanan derslerde soru kutusu açılmaz.'), p('Ders hazırlanırken isteğiniz, notunuz ve kullanılmasına izin verdiğiniz görüşler de gider.'), p('Sorularınıza verilen cevapları kimse denetlemez. Karar vermeden önce gösterilen maddeye bakın.')))
  }
  function donusBandi() {
    const hazir = bagli && !donus.yeni, d = yap('div'); d.append(yap('b', '', hazir ? 'Claude bağlandı.' : 'Önce anahtarınız'), p(hazir ? `“${donus.ad}” dersine dönebilirsiniz.` : bagli ? `“${donus.ad}” için yeni anahtar girecekseniz önce aşağıdaki bağlantıyı kaldırın, sonra yeni anahtarı yapıştırın.` : `“${donus.ad}” için anahtarınızı aşağıdan bağlayın. Seçimleriniz duruyor.`)); return bolum('serit donus', d, bagli && dugme('Derse dön', () => donus.is(), 'dolu'))
  }
  function baglama() {
    const L = yap('ol'), bir = yap('li'), iki = yap('li')
    bir.append(yap('h2', '', 'Anahtar oluşturun'), p('Claude Console’da “Create key”e basın; önce başka yollar önerirse “Somewhere else”i seçin. “Linked account” için kendi adınızı, “Scope” için tek bir çalışma alanını seçin; “Organization” seçilen anahtar burada çalışmaz.'), p('Çıkan anahtarı hemen kopyalayın: Console bütününü bir daha göstermez.'), dugme('Anahtar sayfasını aç', () => disAc('https://platform.claude.com/keys/api-keys'), 'cizgili'), p('Kullandığınız kadarı kendi Claude API hesabınızdan düşer.', 'not'))
    iki.append(yap('h2', '', 'Buraya yapıştırın'), anahtarKutusu({ ornek: 'sk-ant-…', not: 'Anahtar bu Mac’in Anahtar Zinciri’nde saklanır. Bu ekranda bir daha görünmez, derslere ve kayıtlara yazılmaz.', niye: (x) => x?.tur === 'anahtar' ? 'Claude bu anahtarı kabul etmedi. Süresi dolmuş ya da eksik kopyalanmış olabilir.' : niye(x), bagla: async (a) => { await cagir('claude_bagla', { anahtar: a }); bagli = true; zincir = aksaklik = ''; if (donus) donus.yeni = false; await tazele(); ciz(); hazirlama().baglandi(); if (donus) { scrollTo(0, 0); kok.querySelector('.donus .dolu').focus({ preventScroll: true }) } } }), p('Bağlamak ücretsizdir. Para, soru sorduğunuzda, yazdığınız cevabı değerlendirttiğinizde ve ders hazırlattığınızda harcanır.', 'not')); L.append(bir, iki); return bolum('baglama', L)
  }
  // ---- bağlıyken: ne harcandı, hangi model, ayda en çok ne kadar
  let H = null
  function hesap() {
    H = { harcanan: p(''), dersler: p(hazirlama().buAy()), son: p('', 'kusur') }; const d = yap('div'), kes = dugme('Bağlantıyı kaldır', async (b) => { const ders = hazirlama().suren(); if (!emin(b, ders ? 'Hazırlanan ders de duracak. Emin misiniz? Evet' : 'Emin misiniz? Evet')) return; try { await cagir('claude_kes'); bagli = false; aksaklik = ''; if (donus) donus.yeni = false; ciz(); if (ders) { haber('Bağlantı kaldırıldı, ders durdu. Biten adımlar saklandı.', '', null, true); hazirlama().yenile() } else hazirlama().ciz() } catch (x) { haber(niye(x), '', null, true) } }, 'ince'); d.append(yap('b', '', 'Bağlı'), H.harcanan, H.dersler, p('Bunlar uygulamanın kendi hesabıdır; kesin tutar Console’dadır.', 'not'), H.son); hesapYaz()
    return bolum('serit', d, secimler('Cevabı hangi model yazsın?', 'kalite', Object.entries(MODEL).map(([id, [ad, alt]]) => [id, ad, alt]), () => ozet?.model, (model) => ayarla({ model })), kes)
  }
  const hesapYaz = () => { if (!H) return; soz(H.harcanan, ozet ? `Bu ay ${ozet.soru} soru ve değerlendirme, ${para(ozet.bu_ay)}.` : ''); soz(H.son, aksaklik && `Son aksaklık: ${aksaklik}`) }
  function sinirlar() {
    const L = [...new Set([...SINIR, ozet?.sinir].filter(Boolean))].sort((a, b) => a - b), d = yap('div'); d.append(yap('b', '', 'Sorular için ayda en çok'), p('Bu sınır yalnız sorularınız içindir. Ders hazırlatırken sınırı her ders için ayrıca yazarsınız.')); return bolum('serit', d, secimler('Sorulara ayda en çok kaç dolar harcansın?', 'kalite', L.map(n => [n, `${n.toLocaleString('tr-TR')} dolar`]), () => ozet?.sinir, (sinir) => ayarla({ sinir })))
  }
  async function ayarla(o) { const once = ozet; ozet = { ...ozet, ...o }; dersYaz(); try { ozet = await cagir('claude_ayarla', { ayar: { model: ozet.model, sinir: ozet.sinir } }) } catch (x) { ozet = once; ciz(); haber(niye(x)); return hesapYaz() } if (['sinir', 'model', 'saklamasiz'].includes(aksakTur)) aksaklik = aksakTur = ''; hesapYaz() }  // sınır ya da model değişince ona bağlı eski uyarı geçerli değildir
  // ---- soru sorulabilen dersler ve bir sorunun tahminî bedeli
  const SATIR = new Map()
  function dersleri() {
    const D = sorulan(), s = bolum('seslenen', yap('h2', '', 'Nerede sorulur?'), p(D.length ? 'Dersi açın, yukarıdaki “Soru sor”a ya da S tuşuna basın.' : 'Rafta yetişkin dersi yok. Yetişkin dersi eklenince burada görünür.')), l = yap('div', 'liste'); SATIR.clear(); if (!D.length) return s
    for (const k of D) { const e = yap('div', 'ders'), m = yap('div'), hal = yap('span', 'hal'); e.style.setProperty('--renk', RENK[k.kitle]); m.append(yap('b', '', k.baslik), yap('span', '', KITLE[k.kitle])); e.append(m, hal, dugme('Dersi aç', () => dersAc(k.id), 'dolu')); l.append(e); SATIR.set(k.id, hal) } s.append(l); dersYaz(); return s
  }
  async function dersYaz() {
    for (const [id, hal] of SATIR) try {
      if (!KART.has(id)) { const K = (await dersAl(id)).kart; KART.set(id, 3000 + K.iddialar.reduce((t, k) => t + k.id.length + (k.madde || '').length + k.iddia.length + 8, 0) + K.bosluklar.join('\n').length) }
      const [ilk, sonra] = tahmin(KART.get(id)); soz(hal, `İlk soru ${sent(ilk)}, hemen ardından gelenler ${sent(sonra)}.`)
    } catch (h) { console.error(h) }
  }
  // ders hazırlatmanın bu ayki tutarı. Bütün ekran yeniden çizilmez: yarım yazılmış anahtar ve "Emin misiniz?" sorusu silinmesin
  const aylik = () => { if (H) soz(H.dersler, hazirlama().buAy()) }
  async function tazele() { try { ozet = await cagir('claude_ozet') } catch (h) { console.error(h) } hesapYaz() }
  async function bak() { if (!cagir) return false; if (bagli === null) try { bagli = await cagir('claude_bagli'); zincir = '' } catch (h) { zincir = niye(h) } if (bagli) await tazele(); return bagli }

  return {
    donus: (o) => { donus = o }, baglantisiz: () => bagli === false, ciz,
    ac: () => { kok.hidden = false; ciz(); bak().then(ciz); hazirlama().yenile().then(aylik) }, aylik, kapat: () => { kok.hidden = true; kok.replaceChildren(); H = null; SATIR.clear() }, yenile: (id) => { KART.delete(id); if (!kok.hidden) ciz() },
    // ---- derslerden gelen istekler (kopru.js)
    niye, bagli: async () => { await bak(); return bagli }, zincir: () => zincir, harcanan: () => ozet ? `Bu ay sorulara ${para(ozet.bu_ay)} harcandı, sınırınız ${para(ozet.sinir, 0)}.` : '', dur: () => cagir?.('claude_dur').catch(() => {}),
    // gelen(yazı): cevap geldikçe o ana kadarki bütün yazı
    async sor(ders, { sabit = '', sozler, bicim = null }, gelen) {
      const kanal = new window.__TAURI__.core.Channel(); kanal.onmessage = gelen
      try { const c = await cagir('claude_sor', { ders, sabit, sozler, bicim, kanal }); aksaklik = ''; return c } catch (h) { if (!['kesildi', 'yas'].includes(h?.tur)) { aksaklik = niye(h); aksakTur = h?.tur || '' } throw h } finally { await tazele() }
    },
  }
}
