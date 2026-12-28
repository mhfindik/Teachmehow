// Sayı cevapları: okuma, yazma ve payı. İki oynatıcı ile kod denetimi (denetle.js) aynı kodu kullanır; ekranda doğru sayılan ile planda doğru sayılan ayrı düşmesin.
const sayiOku = (t) => { const s = String(t).trim().replace(/\s/g, '').replace(/[.,]$/, ''); if (!/^-?\d+([.,]\d+)?$/.test(s)) return NaN; return parseFloat(s.replace(',', '.')) }
const yazSayi = (v, n = 1) => String(+v.toFixed(n)).replace('.', ',')
// biten ondalık (1/8 = 0,125 gibi, en çok dört basamak): öğrenen bunu olduğu gibi yazabilir, yuvarlaması gerekmez
const sayiKisa = (d) => Math.abs(d * 1e4 - Math.round(d * 1e4)) < 1e-6
// uzun ondalık kaç basamağa yuvarlanır: 10'dan büyükte bire, 1'den büyükte bir basamağa, küçükte en az iki anlamlı basamağa
const sayiBasamak = (d) => { const m = Math.abs(d); return m >= 10 ? 0 : m >= 1 ? 1 : Math.max(2, Math.ceil(-Math.log10(m || 1)) + 1) }
// Kabul edilen sapma. Tam sayı ve biten ondalık aynen beklenir (1/4 için 0,3 yanlıştır); uzun ondalıkta yuvarlamanın payı kadar.
// olcum: mevzuat konusu; ölçüyle bulunan büyük sonuçlarda (92,6 mm/dakika) bire yuvarlamak ya da kesmek her zaman kabul edilir
const sayiPayi = (d, olcum = false) => olcum && Math.abs(d) >= 10 ? Math.max(.6, Math.abs(d) * .006) : sayiKisa(d) ? 1e-6 : .5 * 10 ** -sayiBasamak(d) + 1e-9
// ekranda gösterilen doğru cevap: biten ondalık bütünüyle, uzun ondalık bir basamak fazlasıyla
const sayiGoster = (d) => yazSayi(d, sayiKisa(d) ? 4 : Math.max(1, sayiBasamak(d) + (Math.abs(d) >= 1 && Math.abs(d) < 10 ? 1 : 0)))
// İşlemin sonucu: yalnız sayılar, + - * / ve parantez; önce çarpma ve bölme, soldan sağa. Metinden kod çalıştırmaz: uygulamanın güvenlik kuralı buna izin vermez. Çözülemeyen NaN'dır
const hesapla = (e) => {
  const T = String(e).match(/\d+(?:\.\d*)?|\.\d+|\S/g) || []; let i = 0
  const tek = () => { const t = T[i++]; if (t === '-') return -tek(); if (t === '+') return tek(); if (t === '(') { const v = topla(); return T[i++] === ')' ? v : NaN } return /^\.?\d/.test(t || '') ? +t : NaN }
  const carp = () => { let v = tek(); while (T[i] === '*' || T[i] === '/') v = T[i++] === '*' ? v * tek() : v / tek(); return v }
  const topla = () => { let v = carp(); while (T[i] === '+' || T[i] === '-') v = T[i++] === '+' ? v + carp() : v - carp(); return v }
  const v = topla(); return T.length && i === T.length ? v : NaN
}
if (typeof module !== 'undefined') module.exports = { sayiOku, yazSayi, sayiKisa, sayiBasamak, sayiPayi, sayiGoster, hesapla }
