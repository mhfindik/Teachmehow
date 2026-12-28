// Öğrenenin ilerlemesi: hangi adım bitti, nerede kaldı, yarım yazısı ne. Yalnız hesap yapar, ekrana dokunmaz; oynatıcı da sınama da (kayit-sina.js) bunu kullanır.
// Kayıt adımın sırasına değil parmak izine bağlıdır: ders yeniden yayımlanınca sorusu değişmeyen adımın sonucu kalır, değişeninki düşer, başka bir dersin kaydı hiç uymaz.
// { b: 2, t, sifir, son, kim, yer: { k, n, t }, sonuc: { iz: { d, t } }, yazi: { iz: { v, t } }, gorus: { b3: { v, t }, son: { v, t } } }   t'ler kaydın kendi saatidir, hep ileri gider
// gorus: öğrenenin ders için söyledikleri; ilerleme sayılmaz, "baştan başla" onu silmez
// son: dersin sonuna bir kez varıldı (tablo artık kapaktan açılır). kim: kaydın sahibi; ortak bilgisayarda iki kişinin ilerlemesi karışmaz. yer.n: adımın sırası, sorusu değişmişse oraya yakın sürdürülür
const Kayit = (() => {
  const karma = (s) => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33) ^ c; g = (g * 31) ^ c } return (h >>> 0).toString(36) + (g >>> 0).toString(36) }
  // öğrenenin cevapladığı şey: soru, seçenekler, cevap anahtarı. Metindeki yazım düzeltmesi ilerlemeyi silmesin diye anlatım sayılmaz (yalnız okunan adımda sayılır)
  const izler = (S, P) => { const say = {}, L = (x) => x || []; return S.map((a, i) => { const q = P[i], k = karma(JSON.stringify([q.tur, q.tur === 'oku' ? [a.baslik, a.metin, a.tablo] : 0, a.soru, L(a.secenekler).map(x => [x.metin, x.dogru]), L(a.kutular).map(x => x.ad), L(a.parcalar).map(x => [x.metin, x.kutu]), a.ogeler, a.ifade, L(a.belge?.satirlar).map(x => [x.ad, x.deger, x.sorunlu]), L(a.olcutler).map(x => x.metin), q.deney?.numuneler || [], ...(q.elle || q.sartlar ? [[q.elle || 0, q.kumeler || 0, q.hedef || 0, q.tepsi || 0, q.sartlar || 0]] : [])])); say[k] = (say[k] || 0) + 1; return say[k] > 1 ? k + '-' + say[k] : k }) }
  const bos = () => ({ b: 2, t: 0, sifir: 0, yer: null, sonuc: {}, yazi: {}, gorus: {} }), gecerli = (k) => !!k && typeof k === 'object' && k.b === 2
  // cihazın saati geri kalsa da zaman ileri gider; başka cihazdan gelen kayıtla birleşince onun da ilerisine geçer
  const simdi = (k) => Math.max(Date.now(), (k.t || 0) + 1)
  // iki kayıt birbirini ezmez: her adımın, her yazının ve yerin en yenisi kalır; "baştan başla" kendinden eskileri siler
  const birlestir = (a, b) => {
    const z = Math.max(a.sifir || 0, b.sifir || 0), en = (x, y, z0 = z) => { const o = {}; for (const k of [x, y]) for (const [i, v] of Object.entries(k || {})) if (v && v.t > z0 && !(o[i]?.t >= v.t)) o[i] = v; return o }, Y = [a.yer, b.yer].filter(y => y && y.t > z).sort((x, y) => y.t - x.t)
    const son = Math.max(a.son || 0, b.son || 0), kim = a.kim || b.kim; return { b: 2, t: Math.max(a.t || 0, b.t || 0), sifir: z, ...(son > z ? { son } : {}), ...(kim ? { kim } : {}), yer: Y[0] || null, sonuc: en(a.sonuc, b.sonuc), yazi: en(a.yazi, b.yazi), gorus: en(a.gorus, b.gorus, 0) }
  }
  const sade = (o) => Object.entries(o || {}).map(([k, v]) => [k, v.d ?? v.v, v.t]).sort((x, y) => x[0] < y[0] ? -1 : 1), ayni = (a, b) => { const oz = (k) => JSON.stringify([k.sifir || 0, !!k.son, k.kim || '', k.yer?.k || '', k.yer?.t || 0, sade(k.sonuc), sade(k.yazi), sade(k.gorus)]); return oz(a) === oz(b) }
  // sürdürülecek adım: kalınan yerden başlayarak bitmemiş ilk adım, yoksa baştan ilk bitmemiş; hepsi bittiyse -1
  const devam = (k, IZ) => { const j = IZ.indexOf(k.yer?.k), n = j >= 0 ? j : IZ.some(i => k.sonuc[i]) ? Math.min(IZ.length - 1, Math.max(0, k.yer?.n || 0)) : 0; for (let i = n; i < IZ.length; i++) if (!k.sonuc[IZ[i]]) return i; return IZ.findIndex(i => !k.sonuc[i]) }
  // kaydın bir andan sonraki bölümü: hesabın kime ait olduğu ders açıldıktan sonra öğrenilir, o arada yapılanlar yeni kişinindir
  const sonra = (k, z) => { const s = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v.t > z)); return { b: 2, t: k.t || 0, sifir: (k.sifir || 0) > z ? k.sifir : 0, ...((k.son || 0) > z ? { son: k.son } : {}), yer: k.yer?.t > z ? k.yer : null, sonuc: s(k.sonuc), yazi: s(k.yazi), gorus: s(k.gorus) } }
  // Çocuk oynatıcısının kaydı: { i, sonuc: { a1: … }, iz: { a1: sorunun izi }, son }. Dersin yeni sürümünde sonuç, aynı soru hangi adıma gittiyse oraya geçer; sorusu kalmayanınki düşer.
  // Yeni ya da değişmiş soru varsa çocuk oradan sürer. A: yeni dersin adımları sırayla, [[kimlik, iz]]. Raf (uygulama/ekran/raf.js) ile oynatıcı aynı işlevi kullanır
  const tasi = (k, A) => {
    const e = k.iz, E = Object.keys(e || {}); if (!E.length || (E.length === A.length && A.every(([id, z]) => e[id] === z))) return k
    const yeri = new Map(A.map(([, z], n) => [z, n])), eski = new Set(Object.values(e)), sonuc = {}, yeni = A.findIndex(([, z]) => !eski.has(z)); for (const [id, x] of Object.entries(k.sonuc || {})) { const n = yeri.get(e[id]); if (n !== undefined) sonuc[A[n][0]] = x }
    let i = k.i >= E.length ? A.length : yeri.get(e[E[k.i]]) ?? Math.min(k.i, A.length - 1); if (yeni >= 0) i = Math.min(i, yeni); if (!Object.keys(sonuc).length) i = -1
    return { ...k, sonuc, i, son: !!k.son && yeni < 0, iz: Object.fromEntries(A) }
  }
  return { izler, bos, gecerli, simdi, birlestir, ayni, devam, sonra, tasi }
})()
if (typeof module !== 'undefined') module.exports = Kayit
