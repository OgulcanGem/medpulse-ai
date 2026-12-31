"""MedPulse API: /ws canlı veri, /api/* sorgular. Çalıştırma: uvicorn app.main:app"""
import asyncio, contextlib, hmac, json, os, pathlib, secrets
from typing import Literal
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from . import assistant, db
from .engine import World, CFG, MODEL, HOSP, customs, set_custom
PASS=os.getenv('MEDPULSE_ADMIN_PASSWORD','medpulse-demo'); TOKENS=set()
world=World(); last={}; clients={}
def redact(s):
    """Vatandaş görünümü: personel, yatak, hareketlilik ve operasyon verisi sunucudan hiç çıkmaz."""
    o={**s,'log':[],'hospitals':{},'custom':[{k:h[k] for k in('id','name','short','city','district','type','lat','lon','plan','custom')} for h in s['custom']]}
    for k,h in s['hospitals'].items():
        e=h['ed']; o['hospitals'][k]={**h,'flows':[],'transit':[],'exits1h':0,'alerts':[],'depts':{q:{**d,'servers':0,'staff':0,'in15':0,'cap15':0} for q,d in h['depts'].items()},
          'ed':{**dict.fromkeys(e,0),**{q:e[q] for q in('active','triage','green','yellow','red')}}}
    return o
async def loop():
    global last; seen={}; saved=-9
    while True:
        await asyncio.sleep(1)
        if not world.paused: world.advance(world.speed/60)
        last=world.snapshot(); adm,pub=json.dumps(last),json.dumps(redact(last))
        for ws,a in list(clients.items()):
            try: await asyncio.wait_for(ws.send_text(adm if a else pub),2)
            except Exception: clients.pop(ws,None)
        if world.env.now-saved>=5: saved=world.env.now; await asyncio.to_thread(db.save,last,seen)
@contextlib.asynccontextmanager
async def life(app):
    global last,world; db.init(); set_custom(db.hospitals()); world=World(); last=world.snapshot(); t=asyncio.create_task(loop()); yield; t.cancel()
app=FastAPI(title='MedPulse AI',lifespan=life)
# Site başka bir adresten yayınlanıyorsa: MEDPULSE_ORIGINS="https://ornek.com,https://ikinci.com"
ORIGINS=[o.strip().rstrip('/') for o in os.getenv('MEDPULSE_ORIGINS','').split(',') if o.strip()]
if ORIGINS: app.add_middleware(CORSMiddleware,allow_origins=ORIGINS,allow_methods=['GET','POST'],allow_headers=['authorization','content-type'])
def admin(token): return bool(token) and token in TOKENS
def need(auth):
    if not admin((auth or '').removeprefix('Bearer ')): raise HTTPException(401,'Yönetim girişi gerekli')
class Login(BaseModel): password:str
class WhatIf(BaseModel): hosp:str; dept:str; changes:dict[str,int]; minutes:int=Field(60,ge=15,le=180)
@app.get('/api/health')
def health(): return {'ok':True,'app':'medpulse','ai':assistant.ready()}
@app.post('/api/login')
def login(b:Login):
    if not hmac.compare_digest(b.password.encode(),PASS.encode()): raise HTTPException(401,'Şifre hatalı')
    t=secrets.token_urlsafe(24); TOKENS.add(t); return {'token':t}
@app.get('/api/snapshot')
def snapshot(authorization:str|None=Header(None)): return last if admin((authorization or '').removeprefix('Bearer ')) else redact(last)
@app.get('/api/model')
def model(): return {k:MODEL[k] for k in('features','horizons','rows','test_rows','metrics','importance')}
@app.get('/api/history/{hosp}/{dept}')
def history(hosp:str,dept:str,limit:int=Query(200,ge=1,le=2000)): return db.readings(hosp,dept,limit)
@app.post('/api/whatif')
async def whatif(b:WhatIf,authorization:str|None=Header(None)):
    need(authorization); h=world.h.get(b.hosp)
    if not h or b.dept not in h.d or any(k not in h.d or abs(n)>20 for k,n in b.changes.items()): raise HTTPException(422,'Geçersiz bölüm')
    return world.what_if(b.hosp,b.dept,b.changes,b.minutes,runs=4)
HOURS={}
@app.get('/api/hours/{hosp}')
async def hours(hosp:str):
    """Sonraki 24 saat. Sonuç 20 simülasyon dakikası saklanır; aynı anda gelen istekler tek hesabı bekler."""
    if hosp not in world.h: raise HTTPException(404,'Hastane bulunamadı')
    now=world.env.now; c=HOURS.get(hosp)
    if not c or c[0] is not world or now-c[1]>=20 or now//60!=c[1]//60:
        c=HOURS[hosp]=(world,now,asyncio.create_task(asyncio.to_thread(world.hours,hosp,world.h[hosp].state(),now)))
    try: return await asyncio.shield(c[2])
    except Exception: HOURS.pop(hosp,None); raise HTTPException(503,'Saatlik tahmin hesaplanamadı')
class Turn(BaseModel): role:Literal['user','assistant']; content:str=Field(min_length=1,max_length=4000)
class Ask(BaseModel): messages:list[Turn]=Field(min_length=1,max_length=16); hosp:str
@app.post('/api/asistan')
async def ask(b:Ask,req:Request):
    if not assistant.ready(): raise HTTPException(503,'Yapay zekâ anahtarı tanımlı değil')
    if not assistant.allow(req.client.host if req.client else '?'): raise HTTPException(429,'Çok fazla soru soruldu, biraz sonra tekrar deneyin')
    if b.messages[0].role!='user' or b.messages[-1].role!='user': raise HTTPException(422,'Geçersiz konuşma')
    text=await assistant.answer([m.model_dump() for m in b.messages],redact(last),HOSP,b.hosp)
    if not text: raise HTTPException(502,'Asistan yanıt veremedi')
    return {'text':text}
@app.websocket('/ws')
async def ws(sock:WebSocket):
    """İlk ileti {"token": "..."} (yönetim) ya da {} (vatandaş); sonrakiler komuttur."""
    global world
    await sock.accept()
    try:
        tok=(await asyncio.wait_for(sock.receive_json(),10)).get('token'); a=admin(tok)
        if tok and not a: await sock.close(4401); return
        await sock.send_text(json.dumps(last if a else redact(last))); clients[sock]=a
        while True:
            c=await sock.receive_json()
            if not a: continue
            if c.get('type')=='reset': world=World()
            else:
                try:
                    world.command(c)
                    if c.get('type') in('hospital','removeHospital'): await asyncio.to_thread(db.save_hospitals,customs())
                except (KeyError,ValueError,TypeError): pass
    except (WebSocketDisconnect,asyncio.TimeoutError,ValueError): pass
    finally: clients.pop(sock,None)
DIST=pathlib.Path(__file__).resolve().parents[2]/'frontend/dist'
if DIST.exists(): app.mount('/',StaticFiles(directory=DIST,html=True))
