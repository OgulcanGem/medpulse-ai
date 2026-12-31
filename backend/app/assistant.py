"""Sağlık asistanı (isteğe bağlı). ANTHROPIC_API_KEY tanımlıysa soruları Claude yanıtlar; yoksa site kendi kurallı asistanını kullanır."""
import logging, os, time
from collections import defaultdict, deque
import anthropic
from .engine import DEP
MODEL='claude-opus-5-6'; LIMIT=int(os.getenv('MEDPULSE_AI_HOURLY','30')); HITS=defaultdict(deque); client=None; log=logging.getLogger('medpulse')
SYSTEM="""Sen MedPulse AI sitesinin sağlık asistanısın. Hastane ziyaretçilerine Türkçe, sıcak ve sade yanıt ver (en çok 180 kelime, düz metin, Markdown yok, kısa paragraflar).
Hastalıklar hakkında bilgi ver: ne olduğu, belirtileri, nedenleri, evde ne yapılabileceği, ne zaman hekime gidileceği. Şikâyet anlatılırsa eksik bilgiyi en çok iki kısa soruyla sor, sonra olası nedenleri "görülebilir" diye anlat.
Tanı koyma, ilaç adı ya da doz önerme. Göğüs ağrısı, nefes darlığı, bilinç kaybı, yüzde kayma, konuşma bozukluğu, ağır kanama ya da kendine zarar verme düşüncesinde ilk cümlede 112'yi aramasını söyle. Doluluğa bakarak başvuruyu ertelemeyi hiçbir zaman önerme.
Doluluk sorularını yalnızca verilen canlı veriyle yanıtla, sayıların simülasyon olduğunu söyle. Doktor adı uydurma. Sağlık ve hastane dışındaki konularda bu konulara dönmesini nazikçe iste.
Bir hekim dalına yönlendiriyorsan yanıtın en sonuna ayrı satırda yalnızca [BOLUM:anahtar] yaz. Anahtarlar: aile, dahiliye, kardiyoloji, noroloji, ortopedi, goz, cocuk, gogus, kbb, cildiye, uroloji, kadin, psikiyatri, ftr, gastro, endokrin, romatoloji, enfeksiyon, cerrahi, dis."""
def ready(): return bool(os.getenv('ANTHROPIC_API_KEY'))
def allow(ip):
    q=HITS[ip]; now=time.time()
    while q and q[0]<now-3600: q.popleft()
    if len(q)>=LIMIT: return False
    q.append(now); return True
def context(snap,hosp,sel):
    p=lambda x:f'%{round(x*100)}'; out=[]
    for k,h in snap['hospitals'].items():
        fc=', '.join(f"{f['h']} dk sonra {p(f['v'])}" for f in h['forecast']); out.append(f"{hosp[k]['name']} ({hosp[k]['city']}, {hosp[k]['district']}){' [seçili]' if k==sel else ''}: genel {p(h['occ'])}, acil {p(h['edOcc'])}; acil tahmini {fc}; bölümler: "+', '.join(f"{DEP[q]['name']} "+(f"{p(d['occ'])}, {d['waiting']} bekleyen" if d['open'] else 'kapalı') for q,d in h['depts'].items()))
    return 'Canlı veri (simülasyon), saat '+time.strftime('%H:%M',time.gmtime(snap['t']/1000+10800))+':\n'+'\n'.join(out)
async def answer(messages,snap,hosp,sel):
    global client
    client=client or anthropic.AsyncAnthropic(timeout=60)
    try:
        r=await client.beta.messages.create(model=MODEL,max_tokens=4000,output_config={'effort':'low'},betas=['server-side-fallback-2026-07-01'],fallbacks='default',
            system=[{'type':'text','text':SYSTEM},{'type':'text','text':context(snap,hosp,sel)}],messages=messages)
    except anthropic.APIStatusError as e: log.warning('Asistan API hatası: %s %s',e.status_code,e.message); return None
    except anthropic.APIConnectionError as e: log.warning('Asistan bağlantı hatası: %s',e); return None
    return None if r.stop_reason=='refusal' else ''.join(b.text for b in r.content if b.type=='text').strip() or None
