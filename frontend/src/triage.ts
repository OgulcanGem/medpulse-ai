import { COND, FLAG, SPEC, SYM, TOPIC, type Cond } from './health'
import type { Memory, Reply } from './assistant'

/** Belirti görüşmesi: önce tehlike sorusu, sonra süre ve ayırt edici belirtiler; sonunda olası nedenler ve bakacak hekim. Tanı koymaz. */
export interface Talk { yes: string[]; no: string[]; days?: string; child?: boolean; preg?: boolean; flag?: boolean; asked: number; q?: { t: 'flag' | 'days' | 'sym'; k?: string } }
const NEG = /^\w*\s*(yok|degil|olmuyor|olmadi|gecti|hissetmiyorum|yasamiyorum)\b/
export function symptoms(q: string) {
  const yes: string[] = [], no: string[] = []
  for (const [k, [, re]] of Object.entries(SYM)) { const m = q.match(re); if (m) (NEG.test(q.slice(m.index! + m[0].length)) ? no : yes).push(k) }
  return { yes, no }
}
export const condOf = (q: string) => COND.map(c => ({ c, l: q.match(c.re)?.[0].length ?? 0 })).filter(x => x.l).sort((a, b) => b.l - a.l)[0]?.c
export const specOf = (q: string) => Object.keys(SPEC).find(k => SPEC[k].re.test(q))
function rank(t: Talk) {
  const l = COND.filter(c => c.sy).map(c => {
    const sy = c.sy.split(' '), w = (i: number) => (i < 2 ? 2 : 1), hit = sy.filter(s => t.yes.includes(s)), v = sy.reduce((a, s, i) => a + (t.yes.includes(s) ? w(i) : t.no.includes(s) ? -.7 * w(i) : 0), 0)
    return { c, hit, v: sy.slice(0, 2).some(s => t.yes.includes(s)) ? v / Math.sqrt(sy.reduce((a, _, i) => a + w(i), 1)) * (1 + .25 * (hit.length - 1)) : 0 }
  }).filter(x => x.v > 0).sort((a, b) => +(b.hit.length > 1) - +(a.hit.length > 1) || b.v - a.v)
  return l.filter(x => (x.v >= l[0].v * .5 || (l[0].hit.length < 2 && x.v >= l[0].v * .3)) && (l[0].hit.length < 2 || x.hit.length > 1)).slice(0, 3)
}
const lower = (s: string) => s[0].toLocaleLowerCase('tr') + s.slice(1)
const listed = (k: string[]) => k.map(s => SYM[s][0]).join(', ')
export function sections(c: Cond, topic?: keyof Cond): Reply {
  const secs = (topic ? TOPIC.filter(t => t[0] === topic) : TOPIC).filter(t => c[t[0]]).map(t => [t[2], String(c[t[0]])] as [string, string])
  if (topic && topic !== 'when') secs.push(['Ne zaman başvurmalı', c.when])
  if (topic && !c[topic]) return { kind: 'info', text: `${c.n} için bu konuda hazır bilgim yok, hekimine sorman en doğrusu.`, sec: [['Ne zaman başvurmalı', c.when]], doc: c.spec }
  const left = TOPIC.filter(t => t[0] !== topic && c[t[0]] && t[0] !== 'when' && !(t[0] === 'bul' && /^Hayır/.test(c.bul!))).slice(0, 3)
  return { kind: 'info', text: topic ? c.n : c.is.startsWith(c.n.split(' ')[0]) ? c.is : `${c.n}: ${c.is}`, sec: secs.slice(0, topic ? 2 : 6), doc: c.spec, em: c.em, more: topic ? left.map(t => ({ sx: 'Belirtileri neler?', bul: 'Bulaşıcı mı?', why: 'Nedenleri neler?', dx: 'Tanı nasıl konur?', care: 'Ne yapabilirim?' } as Record<string, string>)[t[0]]).filter(Boolean) : ['Bende de bu belirtiler var', 'Nasıl randevu alırım?'] }
}
function conclude(t: Talk, mem: Memory): Reply {
  const r = rank(t), top = r[0], spec = t.child ? 'cocuk' : t.preg ? 'kadin' : top && (top.hit.length > 1 || r.length === 1) ? top.c.spec : SYM[t.yes[0]][2]; mem.talk = undefined; mem.spec = spec; mem.cond = top?.c.n
  const sec: [string, string][] = []
  if (r.length) sec.push(['Bu şikâyetler nelerde görülür', r.map(x => `• ${x.c.n}: ${x.hit.length > 1 ? 'uyan belirtiler ' + listed(x.hit) : lower(x.c.sx.split('.')[0])}.`).join('\n')], ['Şimdilik ne yapabilirsin', top.c.care], ['Beklemeden başvur', (t.child && t.yes.includes('ates') ? 'Üç aylıktan küçük bebekte 38 derece ve üstü ateş varsa hemen. ' : '') + top.c.when])
  const now = t.yes.includes('sagalt') && t.yes.some(k => ['bulanti', 'kusma', 'ates'].includes(k))
  const slow = now ? 'Bu belirtiler birlikteyken poliklinik randevusu bekleme, bugün acil servise git.' : t.days === 'uzun' ? 'Bir haftayı geçtiği için muayeneyi erteleme.' : t.days === 'yeni' ? 'Yeni başladığı için yakından izle, kötüleşirse bekleme.' : ''
  return { kind: 'info', text: `Anlattıkların: ${listed(t.yes)}. ${slow} ${t.child ? 'Çocuklarda değerlendirmeyi çocuk hekimi yapar.' : t.preg ? 'Gebelikte her yeni şikâyeti önce kadın doğum hekimine danış.' : ''} Bu bir tanı değildir, kesin sonucu muayene ve tahlil verir.`.replace(/\s+/g, ' '), sec, doc: spec, more: r.slice(0, 2).map(x => `${x.c.n} hakkında bilgi ver`) }
}
function ask(t: Talk, mem: Memory): Reply {
  mem.talk = t; const pre = t.asked ? '' : `Geçmiş olsun. Not aldım: ${listed(t.yes)}. Doğru hekime yönlendirmek için birkaç kısa soru soracağım. `
  const f = FLAG.find(([k]) => k.some(s => t.yes.includes(s)))
  if (!t.flag && t.preg) { t.flag = true; t.q = { t: 'flag' }; t.asked++; return { kind: 'ask', text: pre + 'Kanama, su gelmesi, şiddetli ağrı, görme bozukluğu ya da bebeğin hareketlerinde azalma var mı?', more: ['Evet', 'Hayır'] } }
  if (!t.flag && f) { t.flag = true; t.q = { t: 'flag', k: f[0][0] }; t.asked++; return { kind: 'ask', text: pre + f[1], more: ['Evet', 'Hayır'] } }
  if (!t.days) { t.q = { t: 'days' }; t.days = '?'; t.asked++; return { kind: 'ask', text: pre + 'Ne zamandır sürüyor?', more: ['Bugün başladı', '2-3 gündür', 'Bir haftadan uzun'] } }
  if (t.asked < 4) {
    const w: Record<string, number> = {}; for (const x of rank(t)) x.c.sy.split(' ').forEach((s, i) => { if (!t.yes.includes(s) && !t.no.includes(s)) w[s] = (w[s] ?? 0) + x.v * (i < 2 ? 2 : 1) })
    const k = Object.keys(w).sort((a, b) => w[b] - w[a])[0]; if (k) { t.q = { t: 'sym', k }; t.asked++; return { kind: 'ask', text: t.child ? `Çocuğunda şu da var mı: ${SYM[k][0]}?` : SYM[k][3], more: ['Evet', 'Hayır', 'Sonucu göster'] } }
  }
  return conclude(t, mem)
}
const YES = /^(evet|e+vet|var\b|oluyor|aynen|biraz|sanirim|bazen|hi hi|he\b|olur\b)/, NO = /^(hayir|yok|olmuyor|degil|hic|yoo?\b)/
export const CRISIS_TEXT = 'Bunu yazdığın için iyi ettin. Yalnız değilsin ve şu an yardım alabilirsin. Kendine zarar verme tehlikesi varsa hemen 112’yi ara ya da en yakın acil servise git. Güvendiğin birine haber ver ve yanında kalmasını iste.'
/** Sağlık sorusuysa yanıtı, değilse null döner. data: soru hastane yoğunluğuyla ilgili. */
export function health(q: string, mem: Memory, data: boolean): Reply | null {
  const t = mem.talk, s = symptoms(q), cond = condOf(q), topic = TOPIC.find(x => x[1].test(q))?.[0], about = /nedir|ne demek|hakkinda|bilgi|anlat|acikla/.test(q)
  if (t?.q) {
    const a = t.q, done = /sonuc|gec\b|bilmiyorum|emin degil/.test(q), y = YES.test(q), n = NO.test(q), d = /bugun|dun|yeni|saat(tir|lerdir)/.test(q) ? 'yeni' : /hafta|\bay(dir|lardir)|yil|uzun|surekli/.test(q) ? 'uzun' : /gun|\d/.test(q) ? 'orta' : ''
    if (!about && !(cond && topic) && !data && (done || y || n || d || s.yes.length || s.no.length)) {
      t.q = undefined; if (d) t.days = d
      if (a.t === 'flag' && y) { mem.talk = undefined; return a.k === 'mutsuz' ? { kind: 'urgent', text: CRISIS_TEXT } : { kind: 'urgent', text: 'Bu belirtiler acil değerlendirme gerektirir. Hemen 112’yi ara ya da birinin seni en yakın acil servise götürmesini iste. Araba kullanma ve doluluğa bakarak bekleme: acil servis hastaları tıbbi önceliğe göre alır.' } }
      if (a.t === 'sym' && a.k) { if (y) t.yes.push(a.k); else if (n) t.no.push(a.k) }
      for (const k of s.yes) if (!t.yes.includes(k)) t.yes.push(k); for (const k of s.no) if (!t.no.includes(k)) t.no.push(k)
      return done && a.t !== 'flag' && /sonuc|gec\b/.test(q) ? conclude(t, mem) : ask(t, mem)
    }
    mem.talk = undefined
  }
  if (data) return null
  const child = /(cocug|bebeg|oglum|kizim|torun)/.test(q), preg = /hamileyim|gebeyim/.test(q), spec = specOf(q), go = /dokt|hekim|uzman|bolum|poliklinig|poliklinik|yonlendir|kime|nereye gid|randevu/.test(q)
  if (topic === 'when' && !cond && !s.yes.length && !mem.cond && !spec) return { kind: 'ask', text: 'Bu, şikâyetine göre değişir. Göğüs ağrısı, nefes darlığı, bilinç bulanıklığı, ani güç kaybı ya da durmayan kanama varsa hemen 112’yi ara. Diğer durumlar için şikâyetini ve ne zamandır sürdüğünü yaz.', more: ['Üç gündür başım ağrıyor', 'Çocuğumun ateşi var'] }
  if (/bende de|ayni belirti/.test(q) && mem.cond) { const c = COND.find(x => x.n === mem.cond), k = c?.sy.split(' ')[0]; if (c?.em) return { kind: 'urgent', text: `${c.n} belirtileri yaşıyorsan bekleme. ${c.when}` }; if (k) return ask({ yes: [k], no: [], asked: 0 }, mem) }
  if (cond && (about || topic || s.yes.length < 2) && !(preg && s.yes.length)) { mem.cond = cond.n; mem.spec = cond.spec; mem.dept = SPEC[cond.spec].dept ?? mem.dept; return sections(cond, about ? undefined : topic) }
  if (topic && !s.yes.length && !spec && mem.cond) { const c = COND.find(x => x.n === mem.cond); if (c) return sections(c, topic) }
  if (s.yes.length) { const talk: Talk = { ...s, asked: 0, child, preg }; if (/hafta|aydir|aylardir|yildir/.test(q)) talk.days = 'uzun'; else if (/bugun|dunden|yeni basla/.test(q)) talk.days = 'yeni'; else if (/gundur/.test(q)) talk.days = 'orta'; return ask(talk, mem) }
  if (/randevu/.test(q) && !spec) return { kind: 'info', text: 'Randevuyu Merkezi Hekim Randevu Sistemi’nden alırsın: mhrs.gov.tr, MHRS mobil uygulaması ya da 182. Bu site randevu vermez, doğru bölümü ve sakin saati gösterir.', doc: mem.spec, more: mem.spec ? undefined : ['Hangi doktora gitmeliyim?'] }
  if (spec) { mem.spec = spec; mem.dept = SPEC[spec].dept ?? mem.dept; return { kind: 'info', text: `${SPEC[spec].n}: ${SPEC[spec].doc} ${SPEC[spec].looks}.`, doc: spec, more: ['Nasıl randevu alırım?'] } }
  if (go) return mem.spec ? { kind: 'info', text: `Konuştuklarımıza göre bakacak hekim: ${SPEC[mem.spec].doc}.`, doc: mem.spec } : { kind: 'ask', text: 'Seni doğru hekime yönlendireyim. Şikâyetini kendi cümlenle yaz, örneğin “iki gündür başım ağrıyor ve midem bulanıyor”.', more: ['Başım ağrıyor ve midem bulanıyor', 'Belim ağrıyor, bacağıma vuruyor', 'Çarpıntım oluyor', 'Çocuğumun ateşi var'] }
  return null
}
