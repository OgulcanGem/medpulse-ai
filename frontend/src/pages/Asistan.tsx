import { useEffect, useRef, useState } from 'react'
import { answer, STARTERS, type Memory, type Reply } from '../assistant'
import { near } from '../config'
import { askServer, useStore } from '../store'
import { Occ, Picker } from '../ui/bits'
interface Msg { me: boolean; text: string; r?: Reply }
/** Sohbet sayfa değişince kaybolmaz, tarayıcı kapanınca silinir; hiçbir yere kaydedilmez. */
let log: Msg[] = []; const mem: Memory = {}
export default function Asistan() {
  const snap = useStore(s => s.snap)!, ai = useStore(s => s.ai), id = useStore(s => s.hosp), [msgs, setMsgs] = useState(log), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null)
  useEffect(() => { log = msgs; box.current?.scrollTo({ top: 1e6, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [msgs, busy])
  useEffect(() => { mem.hosp = undefined }, [id])
  async function ask(text: string) {
    text = text.trim().slice(0, 600); if (!text || busy) return
    const hist = [...msgs, { me: true, text }]; setMsgs(hist); setBusy(true)
    let r: Reply
    try {
      r = await answer(text, mem)
      if (ai && r.kind !== 'urgent' && r.kind !== 'data') { const t = await askServer(hist.slice(-11).map(m => ({ role: m.me ? 'user' as const : 'assistant' as const, content: m.text }))); if (t) r = { kind: 'info', text: t, more: r.kind === 'none' ? undefined : r.more } }
      else await new Promise(ok => setTimeout(ok, 350))
    } catch { r = { kind: 'none', text: 'Şu an yanıt veremedim, biraz sonra yeniden dene. Acil durumda 112’yi ara.' } }
    setMsgs(m => [...m, { me: false, text: r.text, r }]); setBusy(false); inp.current?.focus({ preventScroll: true })
  }
  const last = msgs.at(-1)?.r
  return <div className="chatrow">
    <section className="card chat">
      <header><h1>Sağlık asistanı</h1><p className="muted">Canlı yoğunluğu, saatlik tahmini ve hangi bölüme gidebileceğini sor. Tanı koymaz, ilaç önermez.</p></header>
      <div className="msgs" ref={box} role="log" aria-live="polite" aria-label="Sohbet">
        {!msgs.length && <div className="empty"><p>Örneğin şunları sorabilirsin:</p></div>}
        {msgs.map((m, i) => <div key={i} className={'msg ' + (m.me ? 'me' : m.r?.kind === 'urgent' ? 'urgent' : 'bot')}><p>{m.text}</p>{m.r?.kind === 'urgent' && <a className="btn call" href="tel:112">112’yi ara</a>}{m.r?.link && <a className="link" href={m.r.link[0]}>{m.r.link[1]}</a>}</div>)}
        {busy && <p className="msg bot typing" aria-label="Yanıt hazırlanıyor"><i /><i /><i /></p>}
      </div>
      {!busy && (!msgs.length || !!last?.more?.length) && <div className="chips">{(msgs.length ? last!.more! : STARTERS).map(s => <button key={s} className="ghost dark" onClick={() => void ask(s)}>{s}</button>)}</div>}
      <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget, v = String(new FormData(f).get('soru')); f.reset(); void ask(v) }}><label className="sr" htmlFor="soru">Sorun</label><input ref={inp} id="soru" name="soru" maxLength={600} autoComplete="off" placeholder="Sorunu yaz" /><button className="btn" disabled={busy}>Sor</button></form>
      <p className="muted fine">{ai ? 'Yanıtları sunucudaki Claude yapay zekâsı hazırlar, soruların bu yüzden Anthropic’e iletilir. Ad, kimlik numarası gibi kişisel bilgi yazma.' : 'Yanıtlar bu tarayıcıda, canlı veriden ve hazır sağlık bilgilerinden üretilir. Yazdıkların hiçbir yere gönderilmez.'} Acil durumda 112’yi ara.</p>
    </section>
    <aside className="card now"><h2>Yakındaki hastaneler</h2><Picker /><ul>{near(id).map(h => <li key={h.id} className={h.id === id ? 'on' : ''}><span>{h.short}<small className="blk">{h.city}</small></span><Occ v={snap.hospitals[h.id]?.occ ?? 0} /></li>)}</ul></aside>
  </div>
}
