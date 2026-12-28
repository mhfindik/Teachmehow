// Sesli okunacak yazı: sayı, ölçü, işaret ve kısaltma seslendirene bırakılmadan sözcüğe çevrilir. Yanlış okunan sayı yanlış bilgidir (27 Aralık 2026).
// Mac'in sesi, Claude'un sesi ve ElevenLabs bu metni okur. Sınaması: node oynatici-genel/seslik-sina.js; yanlış okunan her şey oraya örnek olarak eklenir.
// Nasıl çalışır: çevrilen her parça tek bir yer tutucu harfe dönüşür (sayılar E000-EFFF, ötekiler F000-F8FF) ve değerini yanında taşır.
// Sonraki kurallar "5.000 - 1.500" içindeki noktalara takılmaz; ek en sonda, söylenen sözcüğe uydurularak takılır.
const Seslik = (() => {
  // ---- sayı → söz
  const BIR = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], ON = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'], GRUP = ['', 'bin', 'milyon', 'milyar', 'trilyon']
  const uclu = (n) => [n >= 200 ? BIR[Math.floor(n / 100)] : '', n >= 100 ? 'yüz' : '', ON[Math.floor(n / 10) % 10], BIR[n % 10]].filter(Boolean).join(' '), rakam = (s) => [...s].map(c => c === '0' ? 'sıfır' : BIR[+c]).join(' ')
  // baştaki sıfırlar okunur (04 → sıfır dört); 041562 gibi numaralar ve çok uzun sayılar rakam rakam söylenir
  const sayi = (x) => {
    const s = String(x), bas = s.match(/^0*(?=\d)/)[0].length, d = s.slice(bas); if (s.length > 15 || (bas && d.length > 3)) return rakam(s); const P = []
    for (let i = d.length, g = 0; i > 0; i -= 3, g++) { const u = +d.slice(Math.max(0, i - 3), i); if (u) P.unshift(g === 1 && u === 1 ? 'bin' : [uclu(u), GRUP[g]].filter(Boolean).join(' ')) }
    return ['sıfır '.repeat(bas).trim(), P.join(' ') || 'sıfır'].filter(Boolean).join(' ')
  }
  // 1.250 binlik; 6.2.1 ve 5.22 madde numarası; 0.125 ve 12,5 ondalık
  const BINLIK = /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/, kusur = (b) => b.length > 3 ? rakam(b) : sayi(b), oku = (s) => { if (BINLIK.test(s)) s = s.replace(/\./g, ''); if (s.includes(',')) { const [a, b] = s.split(','); return `${sayi(a)} virgül ${kusur(b)}` } const P = s.split('.'); return P.length === 2 && P[0] === '0' ? `sıfır nokta ${kusur(P[1])}` : P.map(sayi).join(' nokta ') }
  const deger = (s) => /^\d+(?:\.\d+){2,}$/.test(s) && !BINLIK.test(s) ? null : parseFloat((BINLIK.test(s) ? s.replace(/\./g, '') : s).replace(',', '.'))

  // ---- ek: yazıdaki ek kısaltmaya göre yazılmıştır, söylenen sözcüğe uydurulur. °C'ta → derecede, 12 V'lik → voltluk, 24:00'e → yirmi dörde
  const sonUnlu = (w) => [...w].reverse().find(c => 'aeıioöuü'.includes(c)) || 'e'
  function uydur(w, ek) {
    if (!ek) return w; const unluyle = /[aeıioöuü]$/.test(w); let e = ek
    if (/^ş?[ae]r$/.test(e)) e = unluyle ? 'şer' : 'er'                                            // 3'er, 2'şer
    else if (/^[ıiuü]?nc[ıiuü]/.test(e)) e = (unluyle ? '' : 'i') + e.replace(/^[ıiuü]/, '')       // 4 üncü, 7 nci
    else if (unluyle) e = /^[ıiuü]n(?![cç])/.test(e) ? 'n' + e : /^[aeıiuü]/.test(e) ? 'y' + e : /^l[ae]$/.test(e) ? 'y' + e : e
    else e = e.replace(/^[yn](?=[aeıioöuü])|^s(?=[ıiuü])|^y(?=[dslm])/, '')                          // 0'sa → sıfırsa
    if (/^[dt]/.test(e)) e = (/[fstkçşhp]$/.test(w) ? 't' : 'd') + e.slice(1)
    let u = /saat$/.test(w) ? 'i' : sonUnlu(w), c = ''
    for (let i = 0; i < e.length; i++) { const x = e[i], ince = 'eiöü'.includes(u), yuvarlak = 'oöuü'.includes(u); if (/^[kg]en(?![a-zçğıöşü])/.test(e.slice(i))) { c += e.slice(i, i + 3); u = 'e'; i += 2 } else if (x === 'k' && e[i + 1] === 'i' && /[dt][ae]$|[ıiuü]n$/.test(c)) { c += 'ki'; u = 'i'; i++ } else if ('ae'.includes(x)) c += u = ince ? 'e' : 'a'; else if ('ıiuü'.includes(x)) c += u = ince ? yuvarlak ? 'ü' : 'i' : yuvarlak ? 'u' : 'ı'; else c += x }
    return (/dört$/.test(w) && /^[aeıioöuü]/.test(c) ? w.slice(0, -1) + 'd' : w) + c
  }
  const sira = (w) => uydur(w, 'inci'), de = (w) => uydur(w, 'de')

  // ---- sözlükler
  const OLCU = {
    mm: 'milimetre', cm: 'santimetre', dm: 'desimetre', m: 'metre', dam: 'dekametre', hm: 'hektometre', km: 'kilometre', 'µm': 'mikrometre', nm: 'nanometre', 'mm²': 'milimetrekare', 'cm²': 'santimetrekare', 'dm²': 'desimetrekare', 'm²': 'metrekare', 'km²': 'kilometrekare', 'mm³': 'milimetreküp', 'cm³': 'santimetreküp', 'dm³': 'desimetreküp', 'm³': 'metreküp',
    mm2: 'milimetrekare', cm2: 'santimetrekare', dm2: 'desimetrekare', m2: 'metrekare', km2: 'kilometrekare', mm3: 'milimetreküp', cm3: 'santimetreküp', dm3: 'desimetreküp', m3: 'metreküp', ha: 'hektar', kg: 'kilogram', g: 'gram', gr: 'gram', mg: 'miligram', 'µg': 'mikrogram', ng: 'nanogram',
    L: 'litre', l: 'litre', lt: 'litre', dL: 'desilitre', dl: 'desilitre', cL: 'santilitre', cl: 'santilitre', mL: 'mililitre', ml: 'mililitre', 'µL': 'mikrolitre', dk: 'dakika', sn: 'saniye', s: 'saniye', ms: 'milisaniye', sa: 'saat', h: 'saat', 's²': 'saniye kare', W: 'vat', kW: 'kilovat', MW: 'megavat', kWh: 'kilovat saat', Wh: 'vat saat',
    V: 'volt', mV: 'milivolt', kV: 'kilovolt', kVA: 'kilovolt amper', A: 'amper', mA: 'miliamper', mAh: 'miliamper saat', Ah: 'amper saat', 'Ω': 'ohm', 'kΩ': 'kiloohm', 'µF': 'mikrofarad', Hz: 'hertz', kHz: 'kilohertz', MHz: 'megahertz', GHz: 'gigahertz', N: 'nevton', kN: 'kilonevton', Nm: 'nevton metre', J: 'jul', kJ: 'kilojul', MJ: 'megajul', K: 'kelvin',
    Pa: 'paskal', hPa: 'hektopaskal', kPa: 'kilopaskal', MPa: 'megapaskal', bar: 'bar', mmHg: 'milimetre cıva', kcal: 'kilokalori', cal: 'kalori', mol: 'mol', mmol: 'milimol', dB: 'desibel', lm: 'lümen', lx: 'lüks', GB: 'gigabayt', MB: 'megabayt', KB: 'kilobayt', TB: 'terabayt', '°C': 'santigrat derece', '°F': 'fahrenhayt derece', '°': 'derece', kr: 'kuruş',
  }, U = Object.keys(OLCU).sort((a, b) => b.length - a.length).join('|')
  const AY = ['', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], PARA = { $: 'dolar', USD: 'dolar', '€': 'avro', EUR: 'avro', '£': 'sterlin', '₺': 'lira', TL: 'lira' }
  // harf harf okunan kısaltmalar. Sözcük gibi okunanlar (ISO, MEB) ve bilinmeyenler seslendirene kalır
  const HARF = { a: 'a', b: 'be', c: 'ce', ç: 'çe', d: 'de', e: 'e', f: 'fe', g: 'ge', h: 'he', ı: 'ı', i: 'i', j: 'je', k: 'ke', l: 'le', m: 'me', n: 'ne', o: 'o', ö: 'ö', p: 'pe', q: 'kü', r: 're', s: 'se', ş: 'şe', t: 'te', u: 'u', ü: 'ü', v: 've', w: 'çift ve', x: 'iks', y: 'ye', z: 'ze' }, HARFLI = new Set(['BM', 'AB', 'TBMM', 'TSE', 'CFE', 'AEK', 'WP', 'EU', 'UN'])
  const harfler = (s) => [...s.replace(/I/g, 'i').toLocaleLowerCase('tr')].filter(c => c !== '.').map(c => HARF[c] || c).join(' ')
  const YUNAN = { α: 'alfa', β: 'beta', γ: 'gama', δ: 'delta', Δ: 'delta', ε: 'epsilon', η: 'eta', θ: 'teta', λ: 'lamda', µ: 'mü', π: 'pi', ρ: 'ro', σ: 'sigma', Σ: 'toplam', '∑': 'toplam', τ: 'to', φ: 'fi', ω: 'omega', Ω: 'omega', '∫': 'integral', '∞': 'sonsuz' }
  const KISA = [['vb', 've benzeri'], ['vs', 've saire'], ['vd', 've diğerleri'], ['örn', 'örneğin'], ['bkz', 'bakınız'], ['yy', 'yüzyıl'], ['md', 'madde'], ['Dr', 'doktor'], ['Prof', 'profesör'], ['Doç', 'doçent'], ['Av', 'avukat'], ['Sn', 'sayın'], ['Hz', 'hazreti'], ['Cad', 'caddesi'], ['Sok', 'sokak'], ['Mah', 'mahallesi']]
  // büyük harfle başlayan sözden önceki sıra: cümle başında ve "ve"den sonra (2. Bölüm, 1. ve 2. Balkan Savaşı), kurum adında (Yargıtay 9. Hukuk Dairesi). Cümle ortasında "yaşı 12. Mehmet'in" iki ayrı cümledir
  const SIRALI = 'Bölüm|Madde|Sınıf|Ünite|Tema|Kısım|Adım|Dünya|Yüzyıl|Soru|Yıl|Gün|Hafta|Ay|Örnek|Etkinlik|Kat|Cilt|Sayfa|Grup|Takım|Alıştırma|Kural|Tur|Cumhurbaşkanı|Hukuk|Ceza|Daire|Meşrutiyet|Balkan|İnönü|Viyana|Kosova|Haçlı|İznik|Noter|Asliye|Sulh|İcra|Ağır|Kolordu|Ordu|Uluslararası|Ulusal|Geleneksel|Derece|Kademe|Aşama|Evre|Fıkra|Bent|Baskı|Basım|Lig|Bölge|Dönem|Kongre', KISI = 'Murat|Mehmet|Mahmut|Mahmud|Selim|Ahmet|Ahmed|Mustafa|Abdülhamit|Abdülhamid|Abdülmecid|Osman|Süleyman|Bayezid|Keykubad|Kılıçarslan|Louis|Henry|Charles|Karl|Friedrich|Wilhelm|Nikola|Petro|Katerina|Elizabeth|Napolyon|Ramses|Justinianus', KURUM = 'Hukuk|Ceza|Daire|Noter|Asliye|Sulh|İcra|Ağır|Kolordu|Ordu|Bölge'
  const KUCUK = '\\s+\\p{Ll}{2}', BUYUK = `\\s+(?!(?:Madde|Bölüm|Kısım|Sayfa|Adım|Soru|Grup|Cilt|Evre|Fıkra|Bent|Derece|Örnek|Kural|Sınıf|Kat)\\s+\\d)(?:${SIRALI}|${KISI})\\p{Ll}{0,6}(?!\\p{L})`, BAS = '(?<=^|[.!?…]["”’)]* |["“(]|(?:ve|veya|ile|,) )'  // "alanı 24. a kenarı"nda a bir addır
  const roma = (s) => { if (!/^(?=.)X{0,3}(?:IX|IV|V?I{0,3})$/.test(s)) return 0; const D = { I: 1, V: 5, X: 10 }; return [...s].reduce((t, c, i) => t + (D[c] < (D[s[i + 1]] || 0) ? -D[c] : D[c]), 0) }
  const N = '\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?(?![\\d.]*\\d)|\\d+,\\d+|\\d+(?:\\.\\d+)*', B = '(?<![\\p{L}\\d.,\\uE000-\\uF8FF])', EK = "(?:['’]([a-zçğıöşü]+))?", SY = '[\\uE000-\\uEFFF]', YT = '[\\uE000-\\uF8FF]'

  // ---- küme yazımı: işaret, yanındaki kümelerle birlikte cümle olur
  const TEK = '(?:\\{[^{}]*\\}|∅|(?<![\\p{L}\\d])\\p{Lu}(?![\\p{L}\\d]))', IFADE = `(?:\\(\\s*${TEK}(?:\\s*[∩∪]\\s*${TEK})*\\s*\\)|${TEK})(?:\\s*[∩∪]\\s*(?:\\(\\s*${TEK}(?:\\s*[∩∪]\\s*${TEK})*\\s*\\)|${TEK}))*`, IYELIK = (ek) => !ek ? '' : ek.replace(/^y(?=[aeıi])/, 'n').replace(/^d(?=[ae])/, 'nd')
  function kume(t) {
    if (!/[∈∉⊂⊆⊄∩∪∅{}]|s\(\p{Lu}|(?<!\p{L})\p{Lu} ?~ ?\p{Lu}(?!\p{L})/u.test(t)) return t; const say = (x) => x.slice(1, -1).split(',').map(y => y.trim()).filter(Boolean), soyle = (x) => x.replace(/\{[^{}]*\}/g, (m) => say(m).join(', ') || 'boş küme').replace(/∅/g, 'boş küme').replace(/\s*∩\s*/g, ' kesişim ').replace(/\s*∪\s*/g, ' birleşim ').replace(/[()]/g, '').trim(), yalin = (x) => /^\{[^{}]*\}$/.test(x) ? say(x).length ? `elemanları ${say(x).join(', ')} olan küme` : 'boş küme' : soyle(x), nin = (x) => /^\{[^{}]*\}$|^∅$/.test(x) ? yalin(x) + 'nin' : soyle(x) + ' kümesinin', re = (s) => new RegExp(s.replace(/E/g, IFADE), 'gu')
    t = t.replace(/([∈∉⊂⊄]) mi(?=[\s,.?])/g, (m, i) => ({ '∈': 'elemanıdır', '∉': 'elemanı değildir', '⊂': 'alt kümesidir', '⊄': 'alt kümesi değildir' })[i] + ' işareti mi').replace(/∅ (?=parantezin|yazılır)/g, 'boş küme işareti ').replace(/∅ kümesi(?:n(\p{Ll}+))?/gu, (m, ek) => uydur('boş küme', ek === 'i' ? 'yi' : ek === 'e' ? 'ye' : ek)).replace(/⊄ yazılır/g, 'alt kümesi değildir işareti yazılır').replace(/A ⊆ B diye de/g, 'altı çizgili alt küme işaretiyle de')
    t = t.replace(re("(?<!\\p{L})s\\(\\s*(E)\\s*\\)(?:['’](\\p{Ll}+))?"), (m, e, ek) => `${nin(e)} eleman sayısı${IYELIK(ek)}`)
    t = t.replace(re('([^\\s=(“"]+) ?([∈∉]) ?(E)'), (m, x, i, e) => `${x}, ${nin(e)} ${i === '∈' ? 'elemanıdır' : 'elemanı değildir'}`).replace(re('(E) ?([⊂⊆⊄]) ?(E)'), (m, a, i, b) => `${yalin(a)}, ${nin(b)} alt kümesi${i === '⊄' ? ' değildir' : 'dir'}`).replace(re('(E) ?~ ?(E)'), (m, a, b) => `${yalin(a)} ile ${yalin(b)} denktir`)
    t = t.replace(/= ?\{\s*\}/g, '= boş küme').replace(/\{\s*\}/g, 'içi boş süslü parantez').replace(/\{([^{},]+)\}/g, 'süslü parantez içinde $1').replace(/\{([^{}]*)\}/g, (m, x) => x.split(',').map(y => y.trim()).join(', ')).replace(/[{}]/g, ' ')
    return t.replace(/∈/g, ' elemanıdır ').replace(/∉/g, ' elemanı değildir ').replace(/∩/g, ' kesişim ').replace(/∪/g, ' birleşim ').replace(/∅/g, ' boş küme ').replace(/⊂|⊆/g, ' alt kümesidir ').replace(/⊄/g, ' alt kümesi değildir ')
  }

  // ---- İngilizce cümledeki sayı İngilizce okunur
  const ING1 = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), ING10 = ' ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), ingSayi = (n) => n < 20 ? ING1[n] : n < 100 ? ING10[Math.floor(n / 10)] + (n % 10 ? '-' + ING1[n % 10] : '') : n < 1000 ? `${ING1[Math.floor(n / 100)]} hundred${n % 100 ? ' ' + ingSayi(n % 100) : ''}` : n < 1e6 ? `${ingSayi(Math.floor(n / 1000))} thousand${n % 1000 ? ' ' + ingSayi(n % 1000) : ''}` : String(n)
  // iki dilde de olan sözler (on, her, can, at, in, is) tek başına kanıt değildir: ya kesin iki söz ya da özne ve fiil aranır
  const KESIN = /(?<!\p{L})(?:the|are|am|was|were|have|you|she|we|they|my|your|our|their|old|years?|and|to|this|that|there|what|how|many|much|does|did|cats?|dogs?|apples?|books?|brothers?|sisters?|months?|days?|o'clock|with|from|for)(?!\p{L})/giu, CIFT = /(?<!\p{L})(?:(?:it|he|she|this|that|there|what) (?:is|was|has)|there are|i (?:am|have|can|like|was)|(?:you|we|they) (?:are|have|can))(?!\p{L})/iu
  const ingilizce = (t) => t.replace(/[“"][^“”"]+[”"]|[^.!?“”"]+[.!?]?/g, (c) => /\d/.test(c) && !/[çğıöşüÇĞİÖŞÜ]/.test(c) && (CIFT.test(c) || new Set((c.match(KESIN) || []).map(x => x.toLowerCase())).size > 1) ? c.replace(/(?<![\d.,\p{L}])\d{1,6}(?![\d.,]*\d|\p{L})/gu, (n) => ingSayi(+n)) : c)

  function yaz(metin) {
    const T = [], koy = (w, v, tur) => { T.push({ w, v, tur }); return String.fromCharCode((tur === 'n' ? 0xE000 : 0xF000) + T.length - 1) }, al = (c) => T[(c.charCodeAt(0) - 0xE000) % 0x1000], sy = (w, v = null) => ({ w, v }), ham = (h) => ({ h })
    let t = String(metin ?? '').replace(/[\uE000-\uF8FF\u200b-\u200d\ufeff]/g, '').replace(/μ/g, 'µ').replace(/(?<=\d)[\u00a0\u2009\u202f](?=\d{3}(?!\d))/g, '.').replace(/[\u00a0\u2009\u202f]/g, ' ')
    // k: çevrilen parça yer tutucuya döner. söz → öteki, sy() → sayı, ham() → düz yazı, null → dokunma
    const k = (re, f) => { t = t.replace(typeof re === 'string' ? new RegExp(re, 'gu') : re, (...m) => { const r = f(...m); return r == null ? m[0] : typeof r === 'string' ? koy(r, null, '') : r.h ?? koy(r.w, r.v, 'n') }) }, d = (re, y) => { t = t.replace(re, y) }
    // satır sonu duraktır
    d(/([^\s.,;:!?…])\s*\n+\s*/g, '$1 ¶ '); d(/\s+/g, ' '); d(/_{2,}/g, ' boşluk '); d(/(?<![\p{L}\d])([cdk]?m|mm)([23])(?![\p{L}\d])/gu, (m, u, s, yer) => u.length > 1 || /\d ?$/.test(t.slice(0, yer)) ? u + (s === '2' ? '²' : '³') : m)
    d(/(?<!\p{L})(?:M\.Ö\.|MÖ)(?= ?(?:\d|[IVX]+\.))/gu, 'milattan önce'); d(/(?<!\p{L})(?:M\.S\.|MS)(?= ?(?:\d|[IVX]+\.))/gu, 'milattan sonra')
    // ---- sıra sayıları: 5. sınıf, 2., 3. ve 4., 7-8. sınıflar, 4 üncü madde. Cümle sonundaki sayı sıra değildir
    k(/(?<![\d.,])(\d{1,4}) (?:[ıiuü]?nc[ıiuü])(?!\p{L})/gu, (m, s) => sy(sira(sayi(s)))); k(/(?<![\p{L}\d.,=]|= ?)([1-9]\d{0,2})\.(?=,)/gu, (m, s) => sy(sira(sayi(s))))
    k(`(?<![\\p{L}\\d.,])([1-9]\\d{0,2})\\.? ?[-–] ?([1-9]\\d{0,2})\\.(?=${KUCUK}|${BUYUK})`, (m, a, b) => sy(`${sayi(a)} ila ${sira(sayi(b))}`)); k(`(?<![\\p{L}\\d.,=]|= ?)([1-9]\\d{0,2})\\.(?=${KUCUK})`, (m, s) => sy(sira(sayi(s)))); k(/(?<![\p{L}\d.,])(\d{4})\.(?= yıl)/gu, (m, s) => sy(sira(sayi(s))))
    k(`${BAS}([1-9]\\d{0,2})\\.(?=${BUYUK})`, (m, s) => sy(sira(sayi(s)))); k(`(?<=\\p{Lu}\\p{L}*['’]\\p{L}+ )([1-9]\\d?)\\.(?=\\s+(?:${KISI})(?:['’]\\p{L}+)? \\p{Ll})`, (m, s) => sy(sira(sayi(s)))); k(`(?<=\\p{Lu}[\\p{L}'’]* )([1-9]\\d{0,2})\\.(?=\\s+(?:(?:${KURUM})\\p{Ll}{0,6}|(?:Bölüm|Madde|Sınıf|Kısm|Kat|Cild|Sayfa|Grub|Dönem|Hafta)\\p{Ll}{1,6})(?!\\p{L}))`, (m, s) => sy(sira(sayi(s)))); d(/ ¶ /g, '. ')
    t = ingilizce(kume(t)); const TUM = t, VAR = (re) => re.test(TUM)
    // boşlukla gruplanmış büyük sayı: 3 241 123. Telefon ve 100 200 300 gibi dizi değil
    d(/(?<![\p{L}\d.,:/-]|[\d.,:/-] )([1-9]\d{0,2})((?: \d{3})+)(?![\d]|[.,:/]\d| \d{1,2}(?!\d))/gu, (m, a, b) => { const P = m.split(' ').map(Number); return a.length === 3 && P.length > 2 && P.every((x, i) => i < 2 || x - P[i - 1] === P[1] - P[0]) ? m : a + b.replace(/ /g, '.') })
    // çarpma işaretinin öteki yazımları: 2x3, 10 cm x 15 cm, 5², a x b, *, ·
    d(/ ?[·∙⋅] ?/g, ' × '); d(/(?<=[\p{L}\d)²³?]) ?\* ?(?=[\p{L}\d(?])/gu, ' × '); d(/(?<=[\d)]) ?[xX] ?(?=[\d(])/g, ' × '); d(new RegExp(`(?<=[\\d)²³?½¼¾]|\\d ?(?:${U})) [xX] (?=[\\d(?√½¼¾]|\\p{L}(?!\\p{L}))`, 'gu'), ' × ')
    for (let n = 0; n < 4; n++) d(/(=[^=.;:!?]*?(?<!\p{L})(?!(?:ise|ve|için|göre|olan|veya|ya|da|de|olsun)(?!\p{L}))\p{L}+) x (?=(?!(?:kaç|değer|bilinmeyen|nedir|bulun|için|ise|ve|sayı)\p{L}*)\p{L})/u, '$1 × ')
    d(/ ?\+ ?(?:…|\.{3}) ?\+ ?/g, ', böyle sürer, + ')
    // bilinmeyenin yeri: 8 + ? = 15, 15 - □ = 8
    { const I = '[=+×÷*<>−–-]', HARFTEN = (yer) => /(?:\p{L}|\+)\+$/u.test(t.slice(0, yer)); d(new RegExp(`(?<=${I} ?)(?:\\?|[□▢☐⬜◻△▲○◯■●]|(?:…|\\.{3})(?= ?=))(?= ?(?:${I}|\\)))`, 'g'), 'kaç'); d(new RegExp(`(?<=^|[\\s("“])(?:\\?|[□▢☐⬜◻△▲○◯■●]) ?(?=${I})`, 'g'), 'kaç '); d(new RegExp(`(?<=${I} ?)\\?`, 'g'), (m, yer) => HARFTEN(yer) ? m : 'kaç?'); d(/(?<== ?)(?:…|\.{3})/g, 'kaç?'); d(new RegExp(`(?<=${I} ?)[□▢☐⬜◻△▲○◯■●]`, 'g'), 'kaç') }

    // ---- kısaltmalar
    d(/(?<!\p{L})T\.C\.(?=\s)/gu, 'Türkiye Cumhuriyeti'); d(/(?<!\p{L})Ltd\. ?Şti\./gu, 'limitet şirketi'); d(/(?<!\p{L})A\.Ş\./gu, 'anonim şirketi'); d(/(?<!\p{L})(?<!\d ?)Hz\.(?! \p{Lu})|(?<=birimi |frekansı )Hz\./gu, 'hertz.')
    if (VAR(/[Kk]anun|[Yy]asa|KHK|Kararname/)) d(/(?<=\d{3,5}) s\.(?= \p{Lu})/gu, ' sayılı'); d(/(?<!\p{L}|\d ?)s\. ?(?=\d)/gu, 'sayfa '); d(/(?<!\p{L}|\d ?)m\. ?(?=\d)/gu, 'madde ')
    for (const [a, b] of KISA) d(new RegExp(`(?<!\\p{L}${/^(?:Hz|Sn)$/.test(a) ? '|\\d ?' : ''})${a}\\.(?!\\p{L})`, a[0] === a[0].toLowerCase() ? 'giu' : 'gu'), (m, yer) => b + (/^(ve |yüzyıl)/.test(b) && /^(?:$| \p{Lu})/u.test(t.slice(yer + m.length)) ? '.' : ''))
    d(/(?<!\p{L})No[.:]? ?(?=\d)/gu, 'numara '); d(/(?<!\p{L})C#/gu, () => koy('si şarp')); d(/(?<!\p{L})C\+\+/gu, () => koy('si artı artı'))
    // ---- yazılım ve matematik işaretleri
    d(/ ?!= ?/g, ' ≠ '); d(/ ?={2,3} ?/g, ' çift eşittir '); d(/ ?<= ?/g, ' ≤ '); d(/ ?>= ?/g, ' ≥ '); d(/ \|\| /g, ' veya '); d(/ && /g, ' ve '); d(/(?<=\p{Lu}|(?<!\p{L})[a-z]) ?\/\/ ?(?=\p{Lu}|[a-z](?!\p{L}))/gu, ' ∥ '); d(/(?<=^|\s)\/\/(?=\s|$)/g, 'iki eğik çizgi'); d(/(^|[\s,(“"])([-−+]) (?=işaret)/g, (m, a, i) => a + (i === '+' ? 'artı ' : 'eksi '))
    k(/(?<![\d.,])(\d+)!(?=\s*(?:[=×+÷−–-]|kaç|değeri))/g, (m, s) => sy(sayi(s) + ' faktöriyel'))
    k(/\|\s*([^|\s](?:[^|]{0,12}[^|\s])?)\s*\|/g, (m, x) => /\d|^[-−]?\p{L}$/u.test(x) ? `${uydur(yaz(x), 'in')} mutlak değeri` : null)
    d(/(?<=\d) \. (?=\d)/g, ' × '); d(/(?<=\d) : (?=\d)/g, ' ÷ ')
    d(/(?<=\d) ?\+ ?(\d+(?:,\d+)?) ?\/ ?[-−] ?(?=\d)/g, ', artı $1, eksi ')  // 20 +0,2/-0,1 mm
    // virgülle dizilen sayılar: 2,3,5,7 ve 6.2.1,6.2.2. (3,5) noktası iki ayrı sayıdır
    d(/(?<![\d.,])\d+(?:,\d+){2,}(?!\d)/g, (m) => m.replace(/,/g, ', ')); d(/(?<=\d\.\d+),(?=\d+\.\d)/g, ', '); if (VAR(/nokta|ikili|koordinat/)) d(/\((-?\d+),(-?\d+)\)/g, '($1, $2)')

    // ---- numaralar ve belgeler
    k(/(?<!\d)(?:\+90 ?)?(0? ?\(?\d{3}\)?)[ -](\d{3})[ -](\d{2})[ -](\d{2})(?!\d)/g, (m, a, b, c, e) => [a.replace(/\D/g, ''), b, c, e].map(sayi).join(', '))
    k(/(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?!\.?\d)/g, (m, s) => s.split('.').every(x => +x < 256) && (!BINLIK.test(s) || VAR(/(?<!\p{L})IP(?!\p{L})|DNS|sunucu|modem|ağ geçidi/u)) ? sy(s.split('.').map(sayi).join(' nokta ')) : null)
    k(/(?<!\d)(\d{1,2})W-(\d\d)(?!\d)/g, (m, a, b) => sy(`${sayi(a)} ve ${sayi(b)}`)); k(/(?<!\d)(\d{3})\/(\d{2}) ?R(\d{2})(?: (\d{2,3})([A-Z]))?(?![\p{L}\d])/gu, (m, a, b, c, y, h) => sy([sayi(a), sayi(b), 're ' + sayi(c), y && `${sayi(y)} ${harfler(h)}`].filter(Boolean).join(', ')))
    k(/(?<![\p{L}\d])((?:TS|EN|ISO|IEC|DIN|ASTM|SAE|CVE|RFC|NFPA)(?:[ /](?:EN|ISO|IEC|TR))*)[ -](\d+(?:-\d+)*)(?::(\d{4}))?(?![\d-])/gu, (m, a, s, y) => ham(`${a} ${koy(s.split('-').map(sayi).join(' tire ') + (y ? ', ' + sayi(y) : ''), null, 'n')}`))
    k(/(?<![\p{L}\d])(?:(\d+) ?([A-Z]) ?)?(I{1,3}) ?[-–] ?(\d{5,}|0\d+)(?!\d)/gu, (m, a, h, r, s) => sy(`${a ? `${sayi(a)} ${harfler(h)} ` : ''}${sayi(roma(r))}, ${s.length > 4 ? rakam(s) : sayi(s)}`)); k(/(?<![\p{L}\d])((?:\p{Lu}\.){2,})(\d*)(?![\p{L}\d])/gu, (m, h, s) => s ? sy(`${harfler(h)} ${sayi(s)}`) : harfler(h))
    k(/(?<![\p{L}\d])\p{Lu}{2,}(?:\/[\p{Lu}\d]+(?:\.\d+)?){2,}/gu, (m) => sy(m.split('/').map(x => x.split('.').map(y => /^\d/.test(y) ? sayi(y) : HARFLI.has(y) ? harfler(y) : y).join(' ')).join(', '))); k(/(?<![\p{L}\d])(\p{Lu})\((\d{4})\) ?(\d+)/gu, (m, h, y, s) => sy(`${harfler(h)}, ${sayi(y)}, ${sayi(s)}`))
    d(/((?<!\p{L})madde \d+(?:\/\p{L})?) ?[-–] ?(?=\()/giu, '$1, '); d(VAR(/madde|bent|bendi|fıkra|kanun|sigortalı|(?<!\p{L})(?:md?\.|TCK|CMK|HMK|TBK)/iu) ? /(?<![\p{L}\d.,])(\d{1,3})[/-](\p{L})(?![\p{L}\d])/gu : /(?<![\p{L}\d.,])(\d{1,3})[/-](\p{Lu})(?![\p{L}\d])/gu, '$1 $2')

    // ---- tarih ve saat
    const tarih = (g, a, y) => +g >= 1 && +g <= 31 && +a >= 1 && +a <= 12 ? sy(`${sayi(+g)} ${AY[+a]} ${sayi(y)}`, +y + a / 12 + g / 400) : null
    for (const on of ['(?<![\\d.,/-])', '(?<![\\d.,/]|\\d-)']) { k(`${on}(\\d{1,2})([./-])(\\d{1,2})\\2(\\d{4})(?!\\d|[./]\\d)`, (m, g, ay_, a, y, yer) => ay_ === '-' && t[yer + m.length] === '-' ? null : tarih(g, a, y)); k(`${on}(\\d{4})-(\\d\\d)-(\\d\\d)(?![\\d-])`, (m, y, a, g) => tarih(g, a, y)) }
    const saatOku = (h, m) => sy(`${h === '00' ? 'sıfır sıfır' : sayi(+h)}${m === '00' ? '' : ` ${m < 10 ? 'sıfır ' : ''}${sayi(+m)}`}`, +h + m / 60), oranOku = (m, a, b) => sy(`${uydur(oku(a), 'e')} ${oku(b)}`)
    k(/(?<![\d.,:])(\d+(?:,\d+)?):(\d{1,3}(?:\.\d{3})+|\d+)(?=['’]?\p{Ll}{0,4} ?(?:oran|ölçe|karış|seyrel|sulandır))/gu, oranOku); k(/(?<=(?:oranı|ölçeği|ölçek) )(\d+(?:,\d+)?):(\d{1,3}(?:\.\d{3})+|\d+)(?![\d:])/g, oranOku)
    k(/(?<![\d:.,])([01]?\d|2[0-4]):([0-5]\d)(?![\d:])/g, (m, h, dk) => saatOku(h, dk))
    { const SAAT = '([01]?\\d|2[0-4])\\.([0-5]\\d)(?![\\d.]*\\d|,\\d)', ZAMAN = VAR(/(?<!\p{L})(?:saat|mesai|ders|toplantı|okul|sabah|akşam|gece|öğle|kalk|yat|uyan|buluş|başla|biter|bitti|kapan|açılı|maç|vardiya|mola|tren|uçak|uçuş|yayın|siren|randevu|nöbet|iftar|sahur|namaz)/iu), CEYREK = (d_) => /^(?:00|15|30|45)$/.test(d_)
      // resmî metinde 12.15–12.19 madde numarasıdır, saat değil
      const BELGE = VAR(/\d+\.\d+\.\d{1,2}(?!\d)|(?<!\p{L})(?:madde|fıkra|paragraf|regülasyon|tüzü|serisi|yönetmeli|standar|kanun)/iu) && !VAR(/(?<!\p{L})saat/iu)
      k(`(?<![\\d.,\\p{L}])(?<!(?:[Mm]adde|[Mm]addenin|[Mm]addesi|Ek|[Bb]ölüm|[Tt]ablo|[Şş]ekil|[Kk]ısım|[Pp]aragraf|[Ss]ürüm|[Ss]ürümü|Python|Java|iOS|Android|Windows|macOS|Node|PHP) )${SAAT}(?=( ?[-–] ?${SAAT})?(['’][dt][ae]n?(?!\\p{L}))?(['’]\\p{Ll}+)?)`, (m, h, dk, aralik, h2, dk2, de_, ek) => (BELGE && dk !== '00' ? false : aralik ? ZAMAN || (h.length === 2 && h2.length === 2 && CEYREK(dk) && CEYREK(dk2)) : de_ ? (ZAMAN && dk % 5 === 0) || h.length === 2 : ek && ZAMAN && dk % 5 === 0) ? saatOku(h, dk) : null); k(`(?<=[Ss]aat |${SY} ?[-–] ?)${SAAT}`, (m, h, dk, yer) => /[Ss]aat $/.test(t.slice(0, yer)) || !(BELGE && dk !== '00') && T.some(x => x.w && /^[^ ]+( [^ ]+)*$/.test(x.w) && x.v !== null && x.v < 25) && (ZAMAN || (h.length === 2 && CEYREK(dk))) ? saatOku(h, dk) : null) }

    // ---- Romen rakamı: Sınıf II, XIX. yüzyıl, I, II ve III. Tek başına V ya da X addır (V kümesi)
    const YER = '(?<=(?:[Ss]ınıf|[Ee]k|[Bb]ölüm|[Kk]ısım|[Tt]ablo|[Tt]ip|[Tt]ür|[Gg]rup|[Cc]ilt|[Ff]az|[Ee]vre|Class|Part|Annex|Type) )'
    const SOL = '(?<![\\p{L}\\d])', R_ = '[IVX]{1,5}', DAMAR = VAR(/damar|yolla|enjeksiyon|serum|infüzyon|(?<!\p{L})m[gLl](?!\p{L})/u)
    k(`${YER}(${R_})(?![\\p{L}\\d-]| ?[-–] ?[IVX])`, (m, r) => roma(r) ? sy(sayi(roma(r))) : null); k(`${SOL}(${R_}) ?[-–] ?(${R_})\\.(?=${KUCUK}|${BUYUK})`, (m, a, b) => roma(a) && roma(b) ? sy(`${sayi(roma(a))} ila ${sira(sayi(roma(b)))}`) : null)
    k(`${SOL}(${R_})\\.(?=${KUCUK}|${BUYUK}|(?: ve|,) [IVX]+\\.)`, (m, r) => roma(r) ? sy(sira(sayi(roma(r)))) : null); k(`(?<=^|[.!?…]["”’)]* |["“(])([IVX]{2,5})\\.(?= \\p{Lu}\\p{Ll})`, (m, r) => roma(r) ? sy(sira(sayi(roma(r)))) : null)
    k(`${SOL}${R_}(?:(?:, | ve | veya | ile | ?[-–] ?)${R_})+(?![\\p{L}\\d])`, (m) => { const R = m.match(/[IVX]+/g); return !R.every(r => roma(r) && !/^X{2,}$/.test(r)) || !R.some(r => r.length > 1) ? null : sy(m.replace(/ ?[-–] ?/g, ' ila ').replace(/[IVX]+/g, (r) => sayi(roma(r)))) })
    k(/(?<![\p{L}\d])([IVX]{2,5})(?![\p{L}\d-])/gu, (m, r) => roma(r) && !/^X{2,}$/.test(r) && !(r === 'IV' && DAMAR) ? sy(sayi(roma(r))) : null)  // XX kromozom, IV (damar yolu) sayı değildir

    // ---- kimya, üs ve harfli adlar
    const UST = '⁰¹²³⁴⁵⁶⁷⁸⁹', ustu = (s) => [...s].map(c => UST.indexOf(c)).join(''), altı = (s) => [...s].map(c => c.charCodeAt(0) - 0x2080).join('')
    k(/(?<![\p{L}\d₀-₉])(\d*)((?:\(?[A-Z][a-z]?[₀-₉]*\)?[₀-₉]*)+)([⁰¹²³⁴-⁹]*[⁺⁻])?(?![\p{L}])/gu, (m, kat, f, y) => /[₀-₉⁺⁻]/.test(m) ? ham(koy([kat && sayi(kat), ...[...f.replace(/[()]/g, '').matchAll(/([A-Z][a-z]?)([₀-₉]*)/g)].map(([, e, s]) => harfler(e) + (s ? ' ' + sayi(altı(s)) : '')), y && [y.length > 1 && sayi(ustu(y.slice(0, -1))), y.endsWith('⁺') ? 'artı' : 'eksi'].filter(Boolean).join(' ')].filter(Boolean).join(' '), null, /[₀-₉⁺⁻]\)?$/.test(m) ? 'n' : '')) : null)
    k(/(?<![\p{L}\d)])([⁰¹²³⁴-⁹]+)(?=[A-Z])/gu, (m, s) => ham(sayi(ustu(s)) + ' ')); k(/[₀-₉]+/g, (m) => ham(' ' + koy(sayi(altı(m)), null, 'n')))
    // 2^8, 10^-3, 3⁴, 10⁻³; tek başına ² kare, ³ küptür
    k(/\^ ?([-−]?)(\d+)/g, (m, e, s) => ham(' ' + koy(`üzeri ${e && 'eksi '}${sayi(s)}`, null, 'n'))); k(/⁻[⁰¹²³⁴-⁹]+|[⁰¹⁴-⁹][⁰¹²³⁴-⁹]*|[²³][⁰¹²³⁴-⁹]+/g, (m) => ham(' ' + koy(`üzeri ${m[0] === '⁻' ? 'eksi ' : ''}${sayi(ustu(m.replace('⁻', '')))}`, null, 'n')))
    d(/ ?([²³])(?=(\p{L})?)/gu, (m, u, h, yer) => /(?:mm|cm|dm|km|m|s)$/.test(t.slice(0, yer)) ? m : ` ${koy(u === '²' ? 'kare' : 'küp', null, 'n')}${h ? ' ' : ''}`)

    // ---- yüzde, kesir, para
    const NN = `(${N})`; k(`‰ ?${NN}`, (m, a) => sy('binde ' + oku(a), deger(a))); k(`${B}${NN} ?‰`, (m, a) => sy('binde ' + oku(a), deger(a))); k(`(?<![\\p{L}\\d])% ?${NN}(?: ?[-–] ?%? ?${NN}(?![\\d.]*\\d))?`, (m, a, b) => sy(`yüzde ${oku(a)}${b ? ' ila ' + oku(b) : ''}`, deger(a))); k(`${B}${NN} ?%(?! ?\\d)`, (m, a) => sy('yüzde ' + oku(a), deger(a)))
    const KESIR = { '½': [1, 2], '¼': [1, 4], '¾': [3, 4], '⅓': [1, 3], '⅔': [2, 3], '⅛': [1, 8] }; k(/(\d+)? ?([½¼¾⅓⅔⅛])(?:['’]([a-zçğıöşü]+))?/g, (m, tam, c, ek) => { const [a, b] = KESIR[c]; return sy(b === 2 ? tam ? uydur(sayi(tam) + ' buçuk', ek) : uydur(ek ? 'yarı' : 'yarım', ek) : uydur(`${tam ? sayi(tam) + ' tam ' : ''}${de(sayi(b))} ${sayi(a)}`, ek), +(tam || 0) + a / b) })
    const uyar = (w, ek) => uydur(w, ek) === w + ek || (/dört$/.test(w) && uydur(w, ek) === w.slice(0, -1) + 'd' + ek), NOT_KESIR = /(?:[Mm]adde(?:si|nin)?|[Ff]ıkra|Kanun['’]un|Kanunun|Ek|[Bb]ölüm|[Ff]az|[Ee]vre|[Nn]umara|[Ss]ayfa|[Tt]ablo) $/
    k(`${B}(?:(\\d{1,3}) )?(\\d{1,4})/(\\d{1,3}(?:\\.\\d{3})+|\\d{1,4})${EK}(?!/?\\d)`, (m, tam, a, b, ek, yer) => {
      const once = t.slice(Math.max(0, yer - 14), yer), sonra = t.slice(yer + m.length, yer + m.length + 14), A = +a, B_ = deger(b), on = tam ? sayi(tam) + ' ' : '', ver = (w) => sy(uydur(w, ek), (+tam || 0) + A / B_)
      if (/^ ?mmHg/.test(sonra) || (VAR(/[Tt]ansiyon|kan basıncı/) && A > B_)) return ver(`${on}${uydur(sayi(a), 'e')} ${oku(b)}`); if (A === 7 && B_ === 24) return ver(on + 'yedi yirmi dört'); if (/^ ?(?:Hz|V|A)(?!\p{L})/u.test(sonra) || new RegExp(`^ (?:${AY.slice(1).join('|')})`).test(sonra)) return ver(`${on}${sayi(a)} ${oku(b)}`)
      const bolu = `${sayi(a)} bölü ${oku(b)}`; if (NOT_KESIR.test(once) || b.length > 2 || a.length > 2 || A >= B_ || !A || VAR(/ölçe[kğ]/)) return tam ? ham(`${tam} ${koy(uydur(bolu, ek), A / B_, 'n')}`) : ver(bolu)
      if (tam && a === '1' && b === '2') return ver(on + 'buçuk'); const kes_ = `${de(sayi(b))} ${sayi(a)}`; return ek && !tam && !uyar(sayi(a), ek) && uyar(sayi(b), ek) ? sy(uydur(bolu, ek), A / B_) : ver(tam ? `${on}tam ${kes_}` : kes_)
    })
    { const tutar = (s, p) => { const [a, b] = s.split(','); return sy(p === 'lira' && b?.length === 2 ? `${oku(a)} lira${+b ? ` ${sayi(+b)} kuruş` : ''}` : `${oku(s)} ${p}`, deger(s)) }; k(`([$€£₺]) ?${NN}(?: (bin|milyon|milyar|trilyon)(?!\\p{L}))?`, (m, p, s, kat) => kat ? sy(`${oku(s)} ${kat} ${PARA[p]}`, deger(s)) : tutar(s, PARA[p])); k(`${B}${NN} ?(₺|TL|\\$|€|£|USD|EUR)(?![\\p{L}\\d])`, (m, s, p) => tutar(s, PARA[p])); d(/(?<=(?:bin|milyon|milyar) )(?:TL|₺)(?!\p{L})/gu, 'lira') }

    // ---- harf ve rakam karışık adlar: M3, 5N1K, CO2, IP65, PM2.5, v2.0
    k(/(?<![\p{L}\d])v(\d+(?:\.\d+)+)(?!\d)/gu, (m, s, yer) => sy((/^ sürüm/.test(t.slice(yer + m.length)) ? '' : 'sürüm ') + oku(s)))
    const FIZIK = VAR(/akım|gerilim|direnç|sigorta|volt|amper|kuvvet|newton|nevton|ağırlık|sürtünme|watt|güç|akü|pil(?!\p{L})|batarya|şebeke|motor|lamba|ampul|devre|elektrik|priz|kablo|trafo|enerji|şarj|adaptör/iu), SIVI = VAR(/litre|(?<!\p{L})su(?!\p{L})|suyu|süt|sıvı|yakıt|depo|şişe|bidon|hac[mi]|yağ|benzin|kova|tank|(?<!\p{L})[dcm][Ll](?!\p{L})/u), AD = VAR(/harf|sözcü|kelime|küme|sınıf|şube|nokta|köşe|blok|vitamin|grup|grubu|kategori|[Şş]ekil/iu)
    // m, s, g, l, h: aynı harf metinde tek başına da geçiyorsa (m kaçtır) ya da harfli terimlerin arasındaysa (9m + 5n) değişkendir, ölçü değil
    const degisken = (u) => VAR(/harf|sözcü|kelime/) || new RegExp(`(?<![\\p{L}\\d'’/.²³]|\\d )${u}(?![\\p{L}\\d²³/'’.])`, 'u').test(TUM) || new RegExp(`\\d${u} ?[-+−=] ?\\d*[a-z](?!\\p{L})|(?<!\\p{L})\\d*[a-z] ?[-+−] ?\\d+${u}(?!\\p{L})`, 'u').test(TUM)
    const birimMi = (u, ondalik, ek, sonra = '') => { if (/^[mghls]$/.test(u)) return !degisken(u) && !/^ [b-df-np-z][²³]?(?!\p{L})/u.test(sonra); if (!/^[ANVWLJK]$/.test(u)) return true; if ((u === 'A' && /^ ?(?:sınıf|şube)/.test(sonra)) || (u === 'L' && /^ ?beden/.test(sonra))) return false; if (ek && u === 'A' && /^[^eiöü]*[aıou]/.test(ek) && !FIZIK) return false; return ondalik ? true : u === 'L' ? !AD || (SIVI && !VAR(/harf|sözcü/)) : 'VW'.includes(u) ? !AD || FIZIK : FIZIK }
    k(/(?<![\p{L}\d])(\d+)([A-Z]) ?(I{1,3})(?![\p{L}\d])/gu, (m, s, h, r) => sy(`${sayi(s)} ${harfler(h)} ${sayi(roma(r))}`)); k(/(?<![\p{L}\d.,])(\d+)([ANVWLJK])(?![\p{L}\d])/gu, (m, s, h) => birimMi(h, false) ? null : ham(`${koy(sayi(s), +s, 'n')} ${koy(harfler(h), null, '')}`))
    const parca = (m) => m.match(/\d+(?:[.,]\d+)?|\D+/g).map(x => /\d/.test(x) ? oku(x) : x.length > 3 ? x : harfler(x)).join(' ')
    k(`(?<![\\p{L}\\d.,])(?!\\d+(?:${U})(?![\\p{L}\\d]))(?=[A-Z\\d]*[A-Z])(?=[A-Z\\d]*\\d)([A-Z]{1,5}\\d+[.,]\\d+|[A-Z\\d]{2,9})(?![\\p{L}\\d])`, (m) => ham(koy(parca(m), null, /\d$/.test(m) ? 'n' : ''))); k(/(?<![\p{L}\d])((?:[A-Z][a-z]?\d*){2,8})(?![\p{L}\d])/gu, (m) => /\d/.test(m) ? ham(koy(m.match(/[A-Z][a-z]?|\d+/g).map(x => /\d/.test(x) ? sayi(x) : harfler(x)).join(' '), null, /\d$/.test(m) ? 'n' : '')) : null)
    k(/(?<![\p{L}\d])(\p{L})(\d+)(?![\p{L}\d]|[.,]\d)/gu, (m, h, s) => sy(`${YUNAN[h] || harfler(h)} ${sayi(s)}`))

    // ---- sayılar ve ölçüler
    k(/(?<![\p{L}\d.,-])(\d{3,})(?:-(\d{1,2}))?:(\d{4})(?![\d:-])/gu, (m, a, b, y) => sy(`${sayi(a)}${b ? ' tire ' + sayi(b) : ''}, ${sayi(y)}`))
    k(/(?<![\d.,:])(\d+(?:,\d+)?):(\d{1,3}(?:\.\d{3})+|\d+)(?![\d:])/g, oranOku); k(/(?<![\p{L}\d.,-])(\d{4,})-(\d{1,2})(?![\d-])/gu, (m, a, b) => /=/.test(t) ? null : +b === a % 100 + 1 && a.length === 4 ? sy(`${sayi(a)}, ${sayi(b)}`) : a.length === 4 && +a < 2100 && +a > 1900 ? null : sy(`${sayi(a)} tire ${sayi(b)}`))
    k(NN, (m, s) => sy(oku(s), deger(s))); d(new RegExp(`(?<=\\p{L})(?=${SY})|(?<=${SY})(?=\\p{L})`, 'gu'), (m, yer) => /\p{L}/u.test(t[yer - 1]) ? ' ' : '')
    { const ek_ = "(?=['’]|[^\\p{L}\\d]|$)", bagla = (c, w) => { const x = al(c); return koy(`${x.w} ${w}`, x.v, 'n') }
      k(`(${SY}) ?°(?=[a-zçğıöşü])`, (m, c) => ham(bagla(c, 'derece') + "'"))
      k(`(${SY}) ?(${U})((?:/(?:${U})(?![\\p{L}\\d]))*)(/(?=\\p{Ll}{3}))?${ek_}`, (m, c, u, bol, soz, yer) => { const ek = t.slice(yer + m.length).match(/^['’]([a-zçğıöşü]+)/)?.[1]; const sonra = t.slice(yer + m.length); if (!bol && !soz && ((u.length === 1 && /^(?:kare|küp|üzeri)/.test(al(c).w)) || !birimMi(u, / virgül /.test(al(c).w), ek, sonra))) return u.length === 1 && /[a-z]/.test(u) ? ham(`${c} ${koy(harfler(u), null, '')}`) : null; if (/^ (?:k[üu]me|eleman)/.test(sonra) && u.length === 1) return null; return ham(bagla(c, [u, ...bol.split('/').slice(1)].map(x => OLCU[x]).join(' bölü ') + (soz ? ' bölü' : '')) + (soz ? ' ' : '')) })
      k(`(?<=\\p{Ll}{2})/(${U})(?![\\p{L}\\d])`, (m, u) => ham(' bölü ' + koy(OLCU[u], null, 'n'))); k(`(?<![\\p{L}\\d'’])((?:${U})(?:/(?:${U}))+)(?![\\p{L}\\d])`, (m) => m.length > 3 || /^(?:m\/s|g\/[Ll]|N\/m|J\/s)$/.test(m) ? sy(m.split('/').map(x => OLCU[x]).join(' bölü ')) : null); k(`(?<![\\p{L}\\d'’])(${U})/(?=\\p{Ll}{3})`, (m, u) => u.length > 1 ? ham(OLCU[u] + ' bölü ') : null)
      k(/(?<![\p{L}\d'’/])(mm²|cm²|m²|km²|mm³|cm³|m³|mm|cm|km|kg|mg|mL|ml|kWh|kW|°C)(?![\p{L}\d/²³])/gu, (m, u) => sy(OLCU[u]))
      if (VAR(/(?<!\p{L})ton|kamyon|yük|ağırlık|kütle|taşıt|(?<!\p{L})N[123](?!\d)/iu) && !degisken('t')) k(`(${SY}) t(?![\\p{L}\\d])`, (m, c) => ham(bagla(c, 'ton'))) }
    // 2ab, 3x: katsayı ile harfler. 5li, 3te gibi kesmesiz ek sözcüğe takılır
    k(`(${SY})([a-zçğıöşü]{1,4})(?!\\p{L})`, (m, c, h) => /^(?:l[ıiuü]k?|s[ıiuü]|[dt][ae]n?|[ıiuü]?nc[ıiuü]|ş?[ae]r|n[ıiuü]n|y[ae])$/.test(h) ? ham(`${c}'${h}`) : ham(`${c} ${/^[abcdkmnpqrstxyz]{1,3}$/.test(h) ? koy(harfler(h), null, '') : h}`))

    // ---- eksi mi, aralık mı: sayılar yer tutucu olduğu için cümle kendi noktasında biter
    { const CZ = '[-–−]', eksiYap = (c) => { const x = al(c); return koy('eksi ' + x.w, x.v === null ? null : -x.v, 'n') }, ISLEM = /[=+×÷<>]/, cumle = (yer) => (t.slice(0, yer).match(/[^.!?;:]*$/) || [''])[0] + (t.slice(yer).match(/^[^.!?;:]*/) || [''])[0]
      d(/\(([+−–-])\)/g, (m, i) => VAR(/çizgi|tire/) ? i === '+' ? '(artı işareti)' : '(kısa çizgi)' : i === '+' ? '(artı)' : '(eksi)'); d(new RegExp(`(^|[\\s("“'‘\\[=×÷+/<>≤≥,;:]|[\\uF000-\\uF8FF])${CZ}(${SY})`, 'gu'), (m, a, c, yer) => /[\uF000-\uF8FF]/.test(a) && !/[=+×÷]/.test(t) ? `${a} ${c}` : /\s/.test(a) && new RegExp(`${SY}$`).test(t.slice(0, yer)) ? `${a}- ${c}` : a + (/[\uF000-\uF8FF]/.test(a) ? ' ' : '') + eksiYap(c))
      d(/(^|[("“\[=×÷+<>,] ?)[-−–] ?(?=\p{L}(?!\p{L}))/gu, (m, a, yer) => ISLEM.test(cumle(yer)) ? a + 'eksi ' : a)  // -x + 3; "-i" hâli ve konuşma çizgisi eksi değildir
      d(new RegExp(`(?<=${SY}|(?<!\\p{L})[a-z])${CZ}(?=[a-z](?!\\p{L}))`, 'gu'), (m, yer) => ISLEM.test(cumle(yer)) ? ' eksi ' : m); d(new RegExp(`(?<=(?<!\\p{L})[a-z]|GMT|UTC)${CZ}(?=${SY})`, 'gu'), ' eksi '); d(new RegExp(`(?<=${YT}|\\p{L}) ${CZ} (?=(?:${YT}|\\p{L}+)['’]?\\p{L}* fark)`, 'gu'), ' eksi ')
      t = t.replace(/[^.!?]+[.!?]*/g, (c) => {
        const HESAP = /[=+×÷√]|(?<!\p{L})kaç(?:tır)?(?: eder| kalır| yapar| ?\?)/u.test(c), SKOR = /(?<!\p{L})(?:maç|skor(?:u|la|da)?(?!\p{L})|berabere|kazandı|yendi|yenildi|galip|mağlup)/iu.test(c), AYLAR = AY.slice(1).join('|')
        c = c.replace(new RegExp(`${SY}(?: ?${CZ} ?${SY})+`, 'g'), (m, yer) => {
          const P = m.match(new RegExp(SY, 'g')), V = P.map(x => al(x).v), bosluklu = new RegExp(` ${CZ} `).test(m), once = c.slice(0, yer), sonra = c.slice(yer + m.length), artan = V[0] !== null && V[1] !== null && V[0] < V[1]
          // tarihler ve "arasında, yaş, gün" gelen sayılar aralıktır: 1 Ocak 2027 - 31 Aralık 2027, MÖ 384 – 322, 2 – 14 gün
          if (P.length === 2 && !/=/.test(c) && (new RegExp(`^ (?:${AYLAR})`).test(sonra) || new RegExp(`(?:${AYLAR}|milattan önce) $`).test(once) || (artan && /^['’]?\p{Ll}{0,5} ?(?:aras|yıl|yaş|gün|ay(?!\p{L})|saat|hafta|dakika|sayfa|derece|kişi|kez|defa)/u.test(sonra)))) return P.join(' ila ')
          if (HESAP && !(P.length === 2 && !bosluklu && artan && !/=/.test(c))) return P.join(' eksi '); if (P.length > 2) return P.join(', ')
          if (SKOR && V.every(v => v !== null && v < 200)) return P.join(' '); if (/^(?:kare|küp|üzeri)/.test(al(P[0]).w)) return P.join(' eksi '); if (bosluklu && V.includes(null) && al(P[0]).w.split(' ')[0] !== al(P[1]).w.split(' ')[0]) return P.join(', '); return V[0] !== null && V[1] !== null && !artan ? P.join(bosluklu ? ' eksi ' : ', ') : P.join(' ila ')
        })
        return c.replace(new RegExp(`(?<=(${YT}|(?<!\\p{L})\\p{L}|\\)|sayısı\\p{L}*|kaç)) ${CZ} (?=(${YT}|kaç|√|\\p{L}(?!\\p{L})|\\(|\\p{L}+ (?:kesişim|birleşim|kümesinin)))`, 'gu'), (m, a, b) => HESAP || new RegExp(SY).test(a + b) ? ' eksi ' : ', ').replace(/ [-–] /g, (m, yer, b) => /=/.test(b.slice(0, yer).match(/[^:;]*$/)[0] + b.slice(yer).match(/^[^:;]*/)[0]) ? ' eksi ' : ', ')
      }) }
    d(new RegExp(`(?<=${SY}) (${SY})`, 'g'), (m, c) => /^(?:üzeri|kare|küp)/.test(al(c).w) ? m : ', ' + c); d(new RegExp(`(?<=\\p{L})-(?=${SY})`, 'gu'), ' '); d(/(^|[\s"“(])-(?=\p{L}(?!\p{L}))/gu, '$1'); d(/ ?— ?/g, ', '); d(/(^|[\s"“(/])-(?=\p{Ll}{2,})/gu, '$1')  // -lar/-ler

    // ---- kalan işaretler
    d(/(\p{Lu}{3}) ~ (\p{Lu}{3})/gu, '$1 ile $2 benzerdir'); d(/~ ?(?=[\uE000-\uEFFF])/g, 'yaklaşık '); d(/≈ ?/g, ' yaklaşık '); d(/± ?/g, ' artı eksi '); d(/√ ?/g, ' karekök '); d(/↕/g, ' yukarı aşağı ok '); d(/↔/g, ' sağa sola ok '); d(/ *[→⇒⇌] */g, ', '); d(/&/g, ' ve '); d(/≅/g, ' eştir '); d(/⊥/g, ' dik '); d(/∥/g, ' paralel '); d(/∠ ?/g, ' açı '); d(/△ ?(?=\p{Lu})/gu, ' üçgen ')
    k(/(?<![\p{L}\d'’])([xyz])(?![\p{L}\d])/gu, (m, h) => HARF[h]); d(/[αβγδΔεηθλµπρσΣ∑τφωΩ∫∞]/g, (c) => ` ${YUNAN[c]} `); d(/ve\/veya/g, 've veya'); d(/(?<![\p{L}\d])(\p{Ll}) ?\/ ?(\p{Ll})(?![\p{L}\d])/gu, '$1 bölü $2')
    k(/(?<![\p{L}\d])(\p{Lu}{2,5})(?![\p{L}\d])/gu, (m, s) => HARFLI.has(s) ? harfler(s) : null); d(new RegExp(`(?<=[\\p{L}\\uF000-\\uF8FF])\\s?/\\s?(?=[\\p{L}\\uF000-\\uF8FF])`, 'gu'), (m, yer) => /[=+×÷]/.test((t.slice(0, yer).match(/[^.!?;]*$/) || [''])[0] + (t.slice(yer).match(/^[^.!?;]*/) || [''])[0]) && !/\p{Lu}{2}$/u.test(t.slice(0, yer)) ? ' bölü ' : ', '); d(/ ?\/ ?/g, ' bölü ')
    d(/\s*×\s*/g, ' çarpı '); d(/\s*÷\s*/g, ' bölü '); d(/\s*=\s*/g, ' eşittir '); d(/\s*\+\s*/g, ' artı '); d(/\s*−\s*/g, ' eksi '); d(/≠/g, ' eşit değildir '); d(/≥/g, ' büyük ya da eşittir '); d(/≤/g, ' küçük ya da eşittir '); d(/>/g, ' büyüktür '); d(/</g, ' küçüktür '); d(/²/g, ' kare '); d(/³/g, ' küp '); d(/[*_|#•^¶□▢☐⬜◻△▲○◯■●©®™]/g, ' ')
    // ek en sonda takılır: harf harf okunan kısaltmada kesme kalır (a be'nin), sayı ve ölçüde sözcüğe uyar
    d(new RegExp(`(${SY})\\s?['’]([a-zçğıöşü]+)`, 'g'), (m, c, ek) => koy(uydur(al(c).w, ek), null, '')); while (/[\uE000-\uF8FF]/.test(t)) d(/[\uE000-\uF8FF]/g, (c) => al(c).w)
    return t.replace(/\s+([.,;:!?)”’…])/g, '$1').replace(/([(“])\s+/g, '$1').replace(/,(?=,)/g, '').replace(/\s+/g, ' ').trim()
  }

  // ---- oynatıcılar için
  const nokta = (s) => { const t = String(s ?? '').trim(); return !t || /[.!?…:]["”’)]*$/.test(t) ? t : t + '.' }
  const kes = (t, n = 1900) => t.length <= n ? t : t.slice(0, Math.max(t.lastIndexOf('. ', n), t.lastIndexOf('? ', n), t.lastIndexOf('! ', n)) + 1) || t.slice(0, n)  // cümle ortasında kesilmez
  // bir adımda "Dinle"nin okuduğu yazı. Uygulama dersi önceden seslendirirken de bunu kullanır: aynı yazı, aynı ses, tek ödeme
  const adim = (a, cocuk) => kes([...(cocuk ? [] : [nokta(a.baslik)]), ...a.metin.map(nokta), a.soru].filter(Boolean).map(yaz).join(' '))
  // çevrilmeden kalan işaretler: seslendiren bunları ya atlar ya uydurur
  const kalan = (t) => [...new Set(yaz(t).match(/[^a-zA-ZçğıöşüâîûÇĞİÖŞÜÂÎÛéè\s.,;:!?'’"“”()[\]\-–…]/g) || [])]
  return { yaz, adim, nokta, kes, kalan, sayi, oku, uydur, sira }
})()
if (typeof module !== 'undefined') module.exports = Seslik
