import { CFG, HOSP, cityList, dname, near } from './config'
import { clock, level, pct } from './level'
import { at, blend, hourOf } from './hourly'
import { getState, hours } from './store'
import type { HourRow } from './sim/types'

/** Kurallı sağlık asistanı: yanıtlar canlı veriden ve sabit, temkinli bilgi metinlerinden üretilir. Tanı koymaz, ilaç ya da doz önermez. */
export interface Reply { text: string; kind: 'urgent' | 'data' | 'info' | 'none'; more?: string[]; link?: [string, string] }
export interface Memory { hosp?: string; dept?: string }
const GENERIC = new Set(['devlet', 'hastane', 'egitim', 'ozel'])
export const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => 'cgiosuaiu'['çğıöşüâîû'.indexOf(c)]).replace(/[’']/g, ' ').replace(/[^a-z0-9:%. ]+/g, ' ').replace(/\s+/g, ' ').trim()

const CRISIS = /intihar|kendimi oldur|kendime zarar|yasamak istemiyorum|olmek istiyorum|canima kiy/
const URGENT: [RegExp, string][] = [
  [/gog(us|su)\w* .{0,18}(agri|sikis|bask|yan)|kalp krizi/, 'Göğüs ağrısı veya baskısı'],
  [/nefes(im)? (al|dar|yet|kes)|nefes darlig|bogul|morar/, 'Nefes darlığı'],
  [/felc|\binme\b|yuz\w* (kay|egri)|konusa?m(iyor|ada)|konusmasi? boz|kol\w* (tutm|uyus|guc)|ani (gorme|uyusma)/, 'Ani yüz kayması, konuşma bozukluğu veya güç kaybı'],
  [/bayil|bilinc\w* (kapa|kay|yok|yerinde)|bilincsiz|kendinden gec|uyanmiyor|nobet gec|havale|kasil/, 'Bilinç kaybı veya nöbet'],
  [/kanama\w* dur(m|a)|cok kan|siddetli kanama|kan kus|kan kaybed/, 'Durmayan kanama'],
  [/zehirlen|asiri doz|deterjan ic|ilac\w* fazla|camasir suyu/, 'Zehirlenme (112, Zehir Danışma Merkezi’ne de bağlar)'],
  [/(trafik|araba|motor) kaza|kaza (gecir|yap)|yuksekten dus|kafa\w* (carp|travma)|kirik kemik|kemik gorun|elektrik carp/, 'Ciddi yaralanma'],
  [/dil\w* sis|bogaz\w* (sis|kapan)|anafila|alerjik sok/, 'Ağır alerjik tepki'],
  [/hamile\w* .{0,20}(kanam|siddetli)|dogum basla|su\w* geldi/, 'Gebelikte bu belirti'],
]
const WORDS: [string, RegExp][] = [['acil', /\bacil/], ['kardiyoloji', /kardiyo|kalp dokt/], ['dahiliye', /dahiliye|ic hastalik/], ['ortopedi', /ortoped/], ['radyoloji', /radyoloj|rontgen|\bmr\b|tomografi|ultrason/], ['kan', /kan (al|ver|tahl)|tahlil|laboratuvar/], ['eczane', /eczane/], ['ekg', /\bekg\b/], ['goz', /\bgoz/], ['cocuk', /cocuk|pediatri|bebek/], ['noroloji', /norolo/], ['kayit', /hasta kayit|kayit masasi/], ['ameliyathane', /ameliyat/], ['ybu', /yogun bakim/], ['servis', /yatan hasta|yatak servis/]]
const SYMPTOM: [RegExp, string, string][] = [
  [/kirik|kiril/, 'acil', 'Kırık şüphesinde bölgeyi oynatmadan acil servise başvur. Kemik görünüyorsa, his kaybı ya da şiddetli kanama varsa 112’yi ara.'],
  [/carpinti|tansiyon\w* (yuksek|cik|dus)|ritim/, 'kardiyoloji', 'Çarpıntı ve tansiyon şikâyetlerine kardiyoloji ya da dahiliye bakar.'],
  [/bel(im)? agri|diz|eklem|burk|omuz|sirt agri|ayak agri|kas agri/, 'ortopedi', 'Kemik, eklem ve burkulma şikâyetlerine ortopedi bakar.'],
  [/bulanik gor|goz\w* (kiz|agri|yan|sul|bat)|gorme/, 'goz', 'Göz kızarıklığı, ağrısı ve görme şikâyetlerine göz hastalıkları bakar.'],
  [/migren|bas\w* .{0,12}agri|bas\w* .{0,8}don|uyusma|unutkan|titreme/, 'noroloji', 'Uzun süren baş ağrısı, baş dönmesi ve uyuşmaya nöroloji bakar. İlk değerlendirmeyi aile hekimi de yapabilir.'],
  [/(cocug|bebeg|oglum|kizim)\w*/, 'cocuk', 'Çocuklardaki şikâyetlere çocuk sağlığı bölümü bakar.'],
  [/mide|karin|karn[iı]|ishal|kabiz|bulanti|kusma|oksur|grip|nezle|bogaz\w* agri|ates|halsiz|yorgun|seker|diyabet|kilo|tiroid|kansiz/, 'dahiliye', 'Bu şikâyetlere önce dahiliye (iç hastalıkları) ya da aile hekimi bakar.'],
]
const INFO: [RegExp, string][] = [
  [/ates/, 'Bol sıvı al, ince giyin ve dinlen. Üç aylıktan küçük bebekte ateş, üç günden uzun süren ateş, ense sertliği, döküntü veya bilinç bulanıklığı varsa beklemeden sağlık kuruluşuna başvur.'],
  [/grip|nezle|oksur|bogaz\w* agri/, 'Dinlenmek, sıvı almak ve ortamı havalandırmak çoğu üst solunum yolu enfeksiyonunda yeterlidir. Antibiyotik gribe etki etmez. Nefes darlığı, düşmeyen ateş veya bir haftada geçmeyen şikâyet varsa hekime görün.'],
  [/ishal|kusma|bulanti|mide|karin/, 'Azar azar ve sık sıvı al, yağlı ve baharatlı yiyeceklerden uzak dur. Kanlı dışkı, şiddetli karın ağrısı, ağız kuruluğu veya idrar azalması varsa beklemeden başvur.'],
  [/tansiyon/, 'Tansiyonu beş dakika dinlendikten sonra, otururken ve kol kalp hizasındayken ölç. Tek ölçüm tanı koydurmaz, değerleri not edip hekime göster. Çok yüksek değerle birlikte göğüs ağrısı, görme bozukluğu veya şiddetli baş ağrısı olursa 112’yi ara.'],
  [/seker|diyabet/, 'Çok su içme, sık idrara çıkma ve açıklanamayan kilo kaybı şeker hastalığını düşündürebilir. Kesin sonuç için kan tahlili gerekir. Titreme, terleme ve bilinç bulanıklığı düşük şeker belirtisi olabilir ve acildir.'],
  [/migren|bas\w* .{0,12}agri/, 'Karanlık ve sessiz bir yerde dinlenmek, su içmek ve düzenli uyku iyi gelebilir. Hayatındaki en şiddetli ve ani baş ağrısıysa ya da ateş, ense sertliği veya uyuşma eşlik ediyorsa 112’yi ara.'],
  [/burk/, 'Bölgeyi dinlendir, beze sarılı buzu 15-20 dakika uygula, bandajla hafifçe sar ve yukarıda tut. Üzerine basamıyorsan veya şekil bozukluğu varsa film çekilmesi gerekebilir.'],
  [/yanik|yakt|\bel\w* yan|kayn\w* su/, 'Yanık yeri 20 dakika akan serin suyun altında tut. Buz, diş macunu veya yağ sürme, su toplayan yeri patlatma. Yüz, el, eklem veya geniş alan yanıklarında acile başvur.'],
  [/tahlil|kan (ver|al)|aclik/, 'Açlık isteyen kan tahlillerinde genellikle 8-12 saat aç kalınır, su içilebilir. Düzenli ilaç kullanıyorsan ne yapacağını hekimine sor.'],
  [/\bmr\b|emar|tomografi|rontgen/, 'MR’a girmeden önce metal eşyaları çıkar, kalp pili veya metal implantın varsa mutlaka haber ver. Gebelik ihtimali varsa röntgen ve tomografiden önce söyle.'],
  [/burn\w* kan/, 'Dik otur, başını hafifçe öne eğ ve burnunun yumuşak kısmını 10 dakika aralıksız sık. Başını geriye atma. 20 dakikada durmuyorsa, darbe sonrasıysa veya kan sulandırıcı kullanıyorsan acile başvur.'],
  [/alerji|kasinti|dokuntu/, 'Yeni denediğin yiyecek, ilaç veya kozmetiği not et ve kullanmayı bırak. Yüzde, dilde şişme veya nefes darlığı olursa hemen 112’yi ara.'],
  [/uyku|uyuyam/, 'Her gün aynı saatte yatıp kalkmak, akşam kafein almamak ve ekranı erken bırakmak yardımcı olur. Uykusuzluk birkaç haftadan uzun sürerse aile hekimine danış.'],
  [/\bilac|\bdoz|parol|aspirin|ibuprofen|antibiyotik|agri kesici/, 'İlaç adı ve doz öneremem. Kullandığın ilaçlar, alerjilerin ve hastalıklarınla birlikte hekimine veya eczacına danış.'],
]
export const STARTERS = ['Ankara’da şu an en sakin hastane hangisi?', 'Akşam 8’de acil ne kadar yoğun olur?', 'Dahiliye için en sakin saat ne zaman?', 'Belim ağrıyor, hangi bölüme gideyim?', 'Kan tahlilinden önce aç mı kalmalıyım?']

/** Soruda geçen şehir ("Ankara'da", "İstanbul için"). Yalnızca şehri belirten sorularda hastane adı aranmaz. */
function findCity(q: string) { return Object.keys(CFG.cities).find(c => c === 'Ağrı' ? /\bagri ?(da|daki|ili|ilinde)\b/.test(q) : new RegExp('\\b' + norm(c) + '(?: ?(?:d|t)[ae]k?i?| ?(?:in|un|daki|deki))?\\b').test(q)) }
function findHosp(q: string) { const words = q.split(' '); return CFG.hospitals.find(h => { const s = norm(h.short), a = s.split(' ')[0]; return q.includes(s) || q.includes(norm(h.name)) || (a.length > 3 && !cityList().some(c => norm(c) === a) && !GENERIC.has(a) && words.some(w => w.startsWith(a))) })?.id }
/** Sorudaki saat: 0-23, göreli süre için dakika, yoksa null. */
export function findHour(q: string): { hour?: number; plus?: number } | null {
  let m = q.match(/(\d{1,2}|bir|iki|uc|dort|bes|alti|yarim) saat (sonra|icinde)/); if (m) { const n = ({ bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yarim: .5 } as Record<string, number>)[m[1]] ?? +m[1]; return { plus: n * 60 } }
  m = q.match(/(\d{1,3}) ?(dk|dakika) sonra/); if (m) return { plus: +m[1] }
  const late = /ogleden sonra|aksam|ikindi/.test(q), night = /gece/.test(q)
  m = q.match(/\b([01]?\d|2[0-3])[:.][0-5]\d\b/) ?? q.match(/saat ([01]?\d|2[0-3])(?: ?(?:d|t)[ea])?\b/) ?? q.match(/(?:sabah|aksam|gece|ogleden sonra|ikindi|ogle) ([01]?\d|2[0-3])\b/) ?? q.match(/\b([01]?\d|2[0-3]) (?:de|da|te|ta|gibi|icin)\b/)
  if (m) { let h = +m[1]; if (h < 12 && (late || (night && h >= 8))) h += 12; else if (h === 12 && night) h = 0; else if (h > 0 && h < 7 && !night && !/sabah|:/.test(q)) h += 12; return { hour: h % 24 } }
  if (/ogleden sonra/.test(q)) return { hour: 15 }; if (/sabah/.test(q)) return { hour: 9 }; if (/ogle/.test(q)) return { hour: 12 }; if (/aksam/.test(q)) return { hour: 20 }; if (/gece/.test(q)) return { hour: 0 }
  return null
}
const pick = (rows: HourRow[], w: { hour?: number; plus?: number }) => w.plus !== undefined ? rows.reduce((a, b) => (Math.abs(b.t - rows[0].t - w.plus! * 6e4) < Math.abs(a.t - rows[0].t - w.plus! * 6e4) ? b : a)) : rows.find((r, i) => i > 0 && hourOf(r.t) === w.hour) ?? rows[0]
const low = (v: number) => level(v).name.toLocaleLowerCase('tr')
const ED = 'Acil bir durum varsa saati bekleme, 112’yi ara ya da en yakın acile git.'

/** Yalnızca acil belirti denetimi: sunucudaki yapay zekâ açıkken de her soruda önce bu çalışır. */
export function urgent(text: string): Reply | null {
  const q = norm(text)
  if (CRISIS.test(q)) return { kind: 'urgent', text: 'Bunu yazdığın için iyi ettin. Yalnız değilsin ve şu an yardım alabilirsin. Kendine zarar verme tehlikesi varsa hemen 112’yi ara ya da en yakın acil servise git. Güvendiğin birine haber ver ve yanında kalmasını iste.' }
  for (const [r, n] of URGENT) { const m = q.match(r); if (m && !/^\W*(yok|degil|olmadi)/.test(q.slice(m.index! + m[0].length).replace(/^\w*\s*/, ''))) return { kind: 'urgent', text: `${n} acil bir durum olabilir. Hemen 112’yi ara. Araba kullanma, yalnız kalma ve hastanelerin doluluğuna bakarak bekleme: acil servis hastaları tıbbi önceliğe göre alır.` } }
  return null
}
export async function answer(text: string, mem: Memory): Promise<Reply> {
  const u = urgent(text); if (u) return u
  const q = norm(text), st = getState(), snap = st.snap!, named = findHosp(q), city = named ? HOSP[named].city : findCity(q), inCity = city && !named ? CFG.hospitals.filter(h => h.city === city) : [], id = named ?? inCity[0]?.id ?? (mem.hosp && HOSP[mem.hosp] ? mem.hosp : st.hosp), h = snap.hospitals[id], H = HOSP[id]
  const direct = WORDS.find(([, r]) => r.test(q))?.[0], sym = SYMPTOM.find(([r]) => r.test(q)), info = INFO.find(([r]) => r.test(q))?.[1], w = findHour(q)
  const dense = /yogun|dolu|bos|sakin|kalabalik|tenha|bekle|sira|kac (kisi|hasta|dakika|dk)|ne kadar sur|durum/.test(q), best = /en (sakin|bos|az|uygun|iyi|rahat|tenha)|ne zaman|kacta|hangi saat|saat kac/.test(q), which = /hangi(si)? .{0,12}hastane|hastane\w* hangi|hastaneler|nere(ye|de)|en yakin/.test(q)
  if (named || inCity.length) mem.hosp = id; if (direct) mem.dept = direct; const dept = direct ?? (dense || w || best ? mem.dept : undefined)
  if (/randevu/.test(q) && !best && !w) return { kind: 'info', text: 'Randevuyu Merkezi Hekim Randevu Sistemi’nden alabilirsin: mhrs.gov.tr, MHRS mobil uygulaması ya da 182. Bu site randevu vermez, yalnızca yoğunluğu gösterir.', more: ['Dahiliye için en sakin saat ne zaman?'] }
  if (/^(merhaba|selam|gunaydin|iyi (gunler|aksamlar))\b/.test(q) && q.length < 30) return { kind: 'info', text: 'Merhaba. Hastanelerin şu anki ve ilerideki yoğunluğunu, hangi bölüme gidebileceğini ve genel sağlık bilgisini sorabilirsin.', more: STARTERS.slice(0, 3) }
  if (/^(tesekkur|sag ?ol|eyvallah)/.test(q)) return { kind: 'info', text: 'Rica ederim, geçmiş olsun.' }
  const has = (x: string) => !dept || !!snap.hospitals[x].depts[dept], val = (r: HourRow) => at(r, dept ?? 'genel'), lbl = dept ? dname(dept).toLocaleLowerCase('tr').replace('ekg', 'EKG') : 'hastane geneli'
  if (dept && !has(id) && !which && (dense || w || best)) { const o = near(id, 8).filter(x => has(x.id)).map(x => x.short); return { kind: 'data', text: `${H.name} içinde ${lbl} bölümü yok. Yakında bu bölümün olduğu hastaneler: ${o.slice(0, 4).join(', ')}.`, more: [`En sakin ${lbl} hangi hastanede?`] } }
  if (city && !named && !inCity.length) return { kind: 'data', text: `${city} için kayıtlı hastane yok. Sistemdeki şehirler: ${cityList().join(', ')}. Yönetim, Hastaneler sayfasından yenisini ekleyebilir. Acil durumda 112’yi ara.` }
  // hastaneler arası karşılaştırma: anılan şehir, Türkiye geneli ya da seçili hastanenin yakını
  const pool = inCity.length ? inCity : /turkiye|butun hastane|tum hastane/.test(q) ? CFG.hospitals : near(id), where = inCity.length ? city! : pool === CFG.hospitals ? 'Türkiye' : 'yakındaki hastaneler'
  if (inCity.length > 1 && !which && dense && !w && !best && !sym) { const l = pool.filter(x => has(x.id)).map(x => { const s = snap.hospitals[x.id]; return `${x.short} ${pct(dept ? s.depts[dept].occ : s.occ)}` }); return { kind: 'data', text: `${city}, ${lbl}, şu an: ${l.join(', ')}.${dept === 'acil' ? ' ' + ED : ''}`, more: [`${city} için en sakin hastane hangisi?`], link: ['#harita', 'Haritada gör'] } }
  if (which && (dense || best || /hastane/.test(q)) && !(sym && !dense)) {
    const list: { n: string; v: number }[] = []; let label = 'Şu an'
    for (const x of pool.filter(x => has(x.id))) { const s = snap.hospitals[x.id]; if (w) { const r = pick(blend(await hours(x.id), s), w), v = val(r); label = `Saat ${clock(r.t)} için tahminde`; if (v !== null) list.push({ n: x.short, v }) } else if (!dept || s.depts[dept].open) list.push({ n: x.short, v: dept ? s.depts[dept].occ : s.occ }) }
    if (!list.length) return { kind: 'data', text: `${label} ${lbl} ${where} için kapalı görünüyor. Acil durumda 112’yi ara.` }
    list.sort((a, b) => a.v - b.v); return { kind: 'data', text: `${label} ${lbl} açısından ${where === 'yakındaki hastaneler' ? 'yakındaki' : where + ' genelinde'} en sakin hastane ${list[0].n}: ${pct(list[0].v)}, ${low(list[0].v)}. ${list.length > 1 ? `Diğerleri: ${list.slice(1, 6).map(x => `${x.n} ${pct(x.v)}`).join(', ')}.` : ''}${dept === 'acil' ? ' ' + ED : ''}`, link: ['#harita', 'Haritada gör'] }
  }
  // en sakin saat
  if (best && !w && (dense || dept)) {
    if (dept === 'acil') return { kind: 'data', text: `${H.short} acil servisi şu an ${pct(h.edOcc)}, ${low(h.edOcc)}. Acil servis için uygun saat aranmaz. ${ED} Acil olmayan şikâyetlerde aile hekimi veya poliklinik daha uygundur.`, more: ['Belim ağrıyor, hangi bölüme gideyim?'] }
    const l = blend(await hours(id), h).slice(1).map(r => ({ t: r.t, v: val(r) })).filter((x): x is { t: number; v: number } => x.v !== null && hourOf(x.t) >= 8 && hourOf(x.t) < 17).sort((a, b) => a.v - b.v)
    if (l.length) return { kind: 'data', text: `${H.name}, ${lbl}: gündüz saatlerinde en sakin zaman ${clock(l[0].t)} civarı, tahmini ${pct(l[0].v)}. En yoğun zaman ${clock(l.at(-1)!.t)} civarı, tahmini ${pct(l.at(-1)!.v)}. Randevun varsa randevu saatine uy, şikâyetin ağırlaşırsa bekleme.`, link: ['#saatler', 'Saat saat gör'] }
  }
  // belirli saat
  if (w && (dense || dept || named || !info)) {
    const r = pick(blend(await hours(id), h), w), v = val(r)
    if (v === null) return { kind: 'data', text: `${H.name} içinde ${lbl} saat ${clock(r.t)} için kapalı görünüyor. Acil durumda acil servis her saat açık.`, more: [`${dname(dept!)} için en sakin saat ne zaman?`] }
    return { kind: 'data', text: `${H.name}, ${lbl}: saat ${clock(r.t)} için tahmini doluluk ${pct(v)}, ${low(v)}. Şu an ${pct(dept ? h.depts[dept].occ : h.occ)}.${dept === 'acil' ? ' ' + ED : ''}`, link: ['#saatler', 'Saat saat gör'], more: [`Saat ${clock(r.t)} için en sakin hastane hangisi?`] }
  }
  // anlık durum
  if (dept && dense || direct && !sym && !info || (named || inCity.length) && !sym && !info) {
    if (dept) { const d = h.depts[dept], later = val(pick(blend(await hours(id), h), { plus: 60 })) ?? d.occ60; return { kind: 'data', text: d.open ? `${H.name}, ${lbl}: şu an ${pct(d.occ)} dolu, ${low(d.occ)}. ${d.waiting} kişi bekliyor${d.avgWait >= 1 ? `, tahmini bekleme ${Math.round(d.avgWait)} dakika` : ''}. ${dept === 'acil' ? 'Acil hastalar tıbbi önceliğe göre alınır. ' + ED : `Bir saat sonra ${pct(later)} bekleniyor.`}` : `${H.name} içinde ${lbl} şu an kapalı. Acil durumda acil servis her saat açık.`, more: dept === 'acil' ? ['Acili en sakin hastane hangisi?'] : [`${dname(dept)} için en sakin saat ne zaman?`], link: ['#ikiz', 'Dijital ikizde gör'] } }
    return { kind: 'data', text: `${H.name}: genel doluluk ${pct(h.occ)}, ${low(h.occ)}. Acil servis ${pct(h.edOcc)}, ${low(h.edOcc)}. Acil doluluğu bir saat sonra ${pct(h.forecast.find(f => f.h === 60)?.v ?? h.edOcc)} bekleniyor.`, more: ['Akşam 8’de ne kadar yoğun olur?'], link: ['#saatler', 'Saat saat gör'] }
  }
  // şikâyet ve genel bilgi
  if (sym || info) {
    let s = info ?? ''; const d = sym?.[1]
    if (sym && d) { mem.dept = d; s = `${sym[2]} ${s}`.trim(); const x = h.depts[d]; if (x) s += ` ${H.short} ${dname(d).toLocaleLowerCase('tr')} şu an ${x.open ? `${pct(x.occ)} dolu` : 'kapalı'}.` }
    return { kind: 'info', text: s + ' Bu genel bilgidir, tanı yerine geçmez.', more: d ? [`${dname(d)} için en sakin saat ne zaman?`, 'Nasıl randevu alırım?'] : ['Nasıl randevu alırım?'] }
  }
  if (dense) return { kind: 'data', text: `${H.name}: genel doluluk ${pct(h.occ)}, ${low(h.occ)}. Acil servis ${pct(h.edOcc)}, ${low(h.edOcc)}.`, more: STARTERS.slice(0, 2), link: ['#saatler', 'Saat saat gör'] }
  return { kind: 'none', text: 'Bunu anlayamadım. Hastane yoğunluğu, belirli bir saatin tahmini, hangi bölüme gidileceği ve genel sağlık konularında yardımcı olabilirim.', more: STARTERS.slice(0, 4) }
}
