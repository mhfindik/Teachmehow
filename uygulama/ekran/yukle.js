// Dersi raftan alır, sonra oynatıcının dosyalarını sırayla çalıştırır. (Sayfa sürümünde ders ve oynatıcı tek dosyadır; burada oynatıcı bir kez durur, ders veridir.)
{
  const L = document.currentScript.dataset.betikler.split(' '), id = new URLSearchParams(location.search).get('ders'), K = window.TMH
  ;(async () => {
    window.DERS = await K.dersAl(id); document.title = DERS.plan.baslik
    for (const f of L) await new Promise((tamam, dur) => { const s = document.createElement('script'); s.src = f; s.onload = tamam; s.onerror = () => dur(Error(f + ' yüklenemedi')); document.body.append(s) })
    if (!window.TMG) throw Error('oynatıcı kurulamadı'); K.hazir()
  })().catch(h => { console.error(h?.tur || h); K?.acilamadi(h) })
}
