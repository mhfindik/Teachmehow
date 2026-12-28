// Köprü: dersin ve istek ekranının uygulamayla konuştuğu yer. Bu sayfalar rafın içinde ayrı bir çerçevede açılır.
// Oynatıcılar ilerlemeyi localStorage'a yazar ("tmh-…"); buradan geçen her yazma aynı anda uygulamanın klasörüne de gider.
{
  const K = parent !== window && parent.TMH, asil = { yaz: Storage.prototype.setItem, sil: Storage.prototype.removeItem }
  if (K) {
    window.TMH = K; document.documentElement.classList.add('uygulamada'); document.documentElement.style.setProperty('--yakin', K.yakin()); { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../uygulama.css'; document.head.append(l) }
    Storage.prototype.setItem = function (k, v) { asil.yaz.call(this, k, v); if (this === localStorage && String(k).startsWith('tmh-')) K.kaydet(String(k)) }
    Storage.prototype.removeItem = function (k) { asil.sil.call(this, k); if (this === localStorage && String(k).startsWith('tmh-')) K.kaydet(String(k)) }
    // dersi okuyan ses: kullanıcı bu yaş için ElevenLabs sesi seçtiyse o, seçmediyse ya da ulaşılamıyorsa cihazın Türkçe sesi. Oynatıcılar bunu "tts" adıyla ister
    const ses = async () => {
      const S = window.speechSynthesis, bul = () => S?.getVoices().find(v => /^tr/i.test(v.lang) && v.localService !== false), kitle = DERS.kitle.id
      for (let i = 0; S && i < 20 && !bul(); i++) await new Promise(r => setTimeout(r, 100)); if (!bul() && !K.ses.secili(kitle)) return null
      let dinleyen = () => {}, no = 0, calan = null, hal = 'idle'; const de = (state) => { if (state !== hal) dinleyen({ state: hal = state }) }, dur = () => { no++; S?.cancel(); if (calan) { calan.pause(); URL.revokeObjectURL(calan.src); calan = null } }
      const mac = (metin, bu) => new Promise((tamam) => { if (!bul()) return de('idle'), tamam(); const u = new SpeechSynthesisUtterance(metin), son = () => { if (bu === no) de('idle'); tamam() }; u.voice = bul(); u.lang = 'tr-TR'; u.rate = kitle === '7-9' ? .9 : kitle === '10-13' ? .95 : 1; u.onstart = () => { if (bu === no) de('speaking') }; u.onend = u.onerror = son; S.speak(u) })
      const cal = (b, bu) => new Promise((tamam, dustu) => { const a = calan = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }))), son = () => { if (bu === no) { dur(); de('idle') } tamam() }; a.playbackRate = K.ses.hiz(kitle); a.onplaying = () => { if (bu === no) de('speaking') }; a.onended = son; a.onerror = () => bu === no ? dustu({ tur: 'calma' }) : tamam(); a.play().catch(h => bu === no ? dustu({ tur: 'calma', soz: String(h) }) : tamam()) })
      addEventListener('pagehide', dur)
      return {
        onState: (f) => { dinleyen = f }, stop: () => { dur(); de('idle') },
        speak: async (metin) => {
          dur(); const bu = no; if (K.ses.secili(kitle)) try { de('starting'); const b = await K.ses.derste(DERS.id, kitle, metin); if (bu !== no) return; return await cal(b, bu) } catch (h) { if (bu !== no) return; if (calan) { URL.revokeObjectURL(calan.src); calan = null } K.ses.dustu(h, !!bul()) }
          return mac(metin, bu)
        },
      }
    }
    // derste yazarak sormak ("sample"): yalnız yetişkin dersinde, kullanıcı kendi Claude anahtarını bağladıysa. Yaş kuralını çekirdek ayrıca uygular (claude.rs)
    const claude = async () => {
      if (DERS.kitle?.id !== 'yetiskin' || !DERS.kitle.serbest_soru) return null
      const kutu = document.getElementById('psoru'), yap = (e, s, t) => Object.assign(document.createElement(e), { className: s, textContent: t })
      // bağlı değilken panel bunu söyler ve bağlama ekranına götürür; ders yerini saklar
      const bagli = await K.claude.bagli()  // null: anahtarın durduğu zincir açılamadı
      if (!bagli) { for (const e of [...kutu.children].slice(1)) e.hidden = true; const b = yap('button', 'ana', bagli === null ? 'Claude ekranını aç' : 'Claude’u bağla'); b.type = 'button'; b.onclick = K.claudeBagla; kutu.append(yap('p', 'sessiz', bagli === null ? `${K.claude.zincir() || 'Anahtarınıza ulaşılamadı.'} Anahtarınız orada duruyor; zinciri açınca soru sorabilirsiniz.` : 'Sorunuzu Claude, bu dersin kaynak kartına bakarak cevaplar. Bunun için kendi Claude API anahtarınızı bir kez bağlamanız gerekir. Dersteki yeriniz durur.'), b); return { kur: true } }
      const alt = yap('p', 'sessiz harcanan', ''), yaz = () => { alt.textContent = K.claude.harcanan() }; kutu.append(alt); yaz(); addEventListener('pagehide', K.claude.dur)
      const sor = async (sozler, { sabit, bicim, onText } = {}) => { try { return { text: await K.claude.sor(DERS.id, { sabit, sozler, bicim }, (text) => onText?.({ text })) } } catch (h) { throw Object.assign(Error(h?.tur || 'hata'), { soz: K.claude.niye(h) }) } finally { yaz() } }
      return Object.assign(sor, { sabit: true, json: async (soz, o) => { const c = await sor([{ role: 'user', content: soz }], o); try { return JSON.parse(c.text) } catch { throw Object.assign(Error('biçim'), { soz: 'Cevabı yarım geldi.' }) } } })
    }
    window.claude = { use: async (ad) => ad === 'tts' ? ses() : ad === 'sample' ? claude() : null }
    // kaynak bağlantısı kişinin kendi tarayıcısında açılır; pencere kendi sayfalarından başkasına gitmez
    addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (a && !a.getAttribute('href').startsWith('#')) { e.preventDefault(); K.disAc(a.href) } }, true)
    // menüdeki kısayollar çerçevenin içindeyken de çalışır (menüsü olmayan sistemlerde)
    addEventListener('keydown', (e) => K.tus(e))
    // ders açıkken pencereye bırakılan dosya da rafa eklenir; sayfanın yerine açılmaz
    const dosyali = (e) => [...(e.dataTransfer?.types || [])].includes('Files'); addEventListener('dragover', (e) => { if (dosyali(e)) e.preventDefault() }); addEventListener('drop', (e) => { if (dosyali(e)) { e.preventDefault(); K.dosyaAl(e.dataTransfer.files[0]) } })
  }
}
