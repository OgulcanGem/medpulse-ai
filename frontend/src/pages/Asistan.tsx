import { useEffect, useRef, useState } from 'react'
import { answer, STARTERS, type Memory, type Reply } from '../assistant'
import { near, type HospCfg } from '../config'
import { SPEC } from '../health'
import { blend, hourOf } from '../hourly'
import { clock, pct } from '../level'
import { askClaude, askServer, getState, hours, setDept, setHosp, useStore } from '../store'
import { Occ, Picker } from '../ui/bits'
interface Msg { me: boolean; text: string; r?: Reply }
/** Sohbet sayfa değişince kaybolmaz, tarayıcı kapanınca silinir; hiçbir yere kaydedilmez. */
let log: Msg[] = []; const mem: Memory = {}
const TAG = /\s*\[?BOLUM:\s*([a-z]*)\]?\s*/g
/** Dil modelinin yanıtındaki [BOLUM:…] işaretini hekim kartına çevirir. */
function parse(t: string): Reply { const k = [...t.matchAll(TAG)].at(-1)?.[1]; if (k && SPEC[k]) mem.spec = k; return { kind: 'info', text: t.replace(TAG, '').replace(/\s*\[[^\]]{0,20}$/, '').trim(), doc: k && SPEC[k] ? k : undefined } }
export default function Asistan() {
  const snap = useStore(s => s.snap)!, ai = useStore(s => s.ai), id = useStore(s => s.hosp), [msgs, setMsgs] = useState(log), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null)
  useEffect(() => { log = msgs; const b = box.current; if (!b) return; const l = b.querySelector<HTMLElement>('.msg:nth-last-child(1 of .bot, .urgent)'); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; b.scrollTo({ top: l && !busy && l.offsetHeight > b.clientHeight - 80 ? l.offsetTop - b.offsetTop - 60 : 1e6, behavior: calm ? 'auto' : 'smooth' }) }, [msgs, busy])
  useEffect(() => { mem.hosp = undefined }, [id])
  async function ask(text: string) {
    text = text.trim().slice(0, 600); if (!text || busy) return
    const hist = [...msgs, { me: true, text }]; setMsgs(hist); setBusy(true)
    let r: Reply | null = null
    try {
      if (ai) {
        mem.talk = undefined; r = await answer(text, mem, true)
        if (r.kind !== 'urgent' && r.kind !== 'data') {
          const talk = hist.slice(-13).map(m => ({ role: m.me ? 'user' as const : 'assistant' as const, content: m.text + (m.r?.sec?.map(s => `\n${s[0]}: ${s[1]}`).join('') ?? '') }))
          const t = ai === 'claude' ? await askClaude(talk, p => setMsgs([...hist, { me: false, text: parse(p).text, r: { kind: 'info', text: '' } }])) : await askServer(talk); r = t ? parse(t) : null
        }
      } else await new Promise(ok => setTimeout(ok, 350))
      r ??= await answer(text, mem)
    } catch { r = { kind: 'none', text: 'Şu an yanıt veremedim, biraz sonra yeniden dene. Acil durumda 112’yi ara.' } }
    setMsgs([...hist, { me: false, text: r.text, r }]); setBusy(false); inp.current?.focus({ preventScroll: true })
  }
  const last = msgs.at(-1)?.r
  return <div className="chatrow">
    <section className="card chat">
      <header><h1>Sağlık asistanı</h1><p className="muted">Şikâyetini anlat, bir hastalığı sor ya da doğru doktoru bul. Genel bilgi verir, tanı koymaz ve ilaç önermez.</p></header>
      <div className="msgs" ref={box} role="log" aria-live="polite" aria-label="Sohbet">
        {!msgs.length && <div className="empty"><p>Örneğin şunları sorabilirsin:</p></div>}
        {msgs.map((m, i) => <div key={i} className={'msg ' + (m.me ? 'me' : m.r?.kind === 'urgent' ? 'urgent' : 'bot') + (m.r?.sec || m.r?.doc ? ' wide' : '')}>
          <p>{m.text}</p>
          {m.r?.sec?.map(([h, t]) => <div key={h} className={'sec' + (/başvur/.test(h) ? ' warn' : '')}><h3>{h}</h3><p>{t}</p></div>)}
          {(m.r?.kind === 'urgent' || m.r?.em) && <a className="btn call" href="tel:112">112’yi ara</a>}
          {m.r?.doc && SPEC[m.r.doc] && <Doctor k={m.r.doc} />}
          {m.r?.link && <a className="link" href={m.r.link[0]}>{m.r.link[1]}</a>}
        </div>)}
        {busy && !(msgs.at(-1)?.me === false) && <p className="msg bot typing" aria-label="Yanıt hazırlanıyor"><i /><i /><i /></p>}
      </div>
      {!busy && (!msgs.length || !!last?.more?.length) && <div className="chips">{(msgs.length ? last!.more! : STARTERS).map(s => <button key={s} className="ghost dark" onClick={() => void ask(s)}>{s}</button>)}</div>}
      <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget, v = String(new FormData(f).get('soru')); f.reset(); void ask(v) }}><label className="sr" htmlFor="soru">Sorun</label><input ref={inp} id="soru" name="soru" maxLength={600} autoComplete="off" placeholder="Şikâyetini ya da sorunu yaz" /><button className="btn" disabled={busy}>Sor</button></form>
      <p className="muted fine">{ai ? 'Yanıtları Claude yapay zekâsı hazırlar, soruların bu yüzden Anthropic’e iletilir. Ad, kimlik numarası gibi kişisel bilgi yazma.' : 'Yanıtlar bu tarayıcıda, canlı veriden ve hazır sağlık bilgilerinden üretilir. Yazdıkların hiçbir yere gönderilmez.'} Acil durumda 112’yi ara.</p>
    </section>
    <aside className="card now"><h2>Yakındaki hastaneler</h2><Picker /><ul>{near(id).map(h => <li key={h.id} className={h.id === id ? 'on' : ''}><span>{h.short}<small className="blk">{h.city}</small></span><Occ v={snap.hospitals[h.id]?.occ ?? 0} /></li>)}</ul></aside>
  </div>
}
/** Yönlendirme kartı: hangi hekim, yakında hangi hastanede, ne zaman sakin, randevu nereden. */
function Doctor({ k }: { k: string }) {
  const S = SPEC[k], d = S.dept, id = useStore(s => s.hosp), snap = useStore(s => s.snap)!, [calm, setCalm] = useState<{ h: string; t: number; v: number } | null>(null)
  const list = d ? near(id, 6).filter(h => snap.hospitals[h.id]?.depts[d]).slice(0, 3) : [], first = list[0]?.id
  useEffect(() => {
    let on = true; if (!d || !first) return
    void hours(first).then(r => { const l = blend(r, getState().snap!.hospitals[first]).slice(1).map(x => ({ t: x.t, v: x.depts[d] })).filter((x): x is { t: number; v: number } => x.v != null && hourOf(x.t) >= 8 && hourOf(x.t) < 17).sort((a, b) => a.v - b.v); if (on && l[0]) setCalm({ h: first, ...l[0] }) }).catch(() => {})
    return () => { on = false }
  }, [first, d])
  const go = (h: HospCfg) => { setHosp(h.id); setDept(d!); location.hash = 'ikiz' }
  return <div className="doc">
    <h3>{S.n}</h3><p>Bakacak hekim: <b>{S.doc}</b></p>
    {list.length > 0 && <ul>{list.map(h => { const x = snap.hospitals[h.id].depts[d!]; return <li key={h.id}><button className="link" onClick={() => go(h)}>{h.short}</button><small>{h.city}{calm?.h === h.id ? `, en sakin saat ${clock(calm.t)} (${pct(calm.v)})` : ''}</small>{x.open ? <Occ v={x.occ} /> : <span className="muted">Kapalı</span>}</li> })}</ul>}
    {!list.length && <p className="muted">{k === 'aile' ? 'Kayıtlı olduğun aile sağlığı merkezine başvurabilirsin.' : `Bu sitede ${S.n.toLocaleLowerCase('tr')} için canlı yoğunluk yok, randevu ekranında bu bölümü seç.`}</p>}
    <p className="acts"><a className="btn" href="https://www.mhrs.gov.tr" target="_blank" rel="noreferrer">MHRS’den randevu al</a><span>ya da 182’yi ara</span></p>
  </div>
}
