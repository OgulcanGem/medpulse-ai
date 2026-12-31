"""SimPy ile hasta bazlı hastane simülasyonu. Her hasta bir süreçtir: giriş → (triyaj) → bekleme → işlem → sonraki bölüm / çıkış.
Kurallar frontend/src/sim/engine.ts ile aynıdır; çıktı biçimi frontend/src/sim/types.ts içindeki Snapshot'tır."""
import datetime as dt, json, math, pathlib, random
from collections import Counter, deque
import simpy, numpy as np, xgboost as xgb
from . import hospital
ROOT=pathlib.Path(__file__).resolve().parents[2]
CFG=json.loads((ROOT/'shared/config.json').read_text('utf8')); DEP=CFG['departments']; ROUTE=CFG['routing']; HOSP={h['id']:h for h in CFG['hospitals']}
MODEL=json.loads((ROOT/'shared/model.json').read_text('utf8')); BOOST=[]
for _h in MODEL['horizons']:
    _b=xgb.Booster(); _b.load_model(ROOT/f'shared/xgb_{_h}.json'); _b.set_param({'nthread':1}); BOOST.append(_b)
def set_custom(l):
    """Sonradan eklenen hastaneleri listeye işler; hazır beş hastaneye dokunmaz."""
    CFG['hospitals']=[h for h in CFG['hospitals'] if not h.get('custom')]+l; HOSP.clear(); HOSP.update({h['id']:h for h in CFG['hospitals']})
def customs(): return [h for h in CFG['hospitals'] if h.get('custom')]
BED={'servis','ybu'}; PRI={'red':0,'yellow':1,'green':2}; START=CFG['startHour']
clip=lambda x,a,b:min(b,max(a,x))
def prof(p,h): i=int(h)%24; f=h%1; return p[i]*(1-f)+p[(i+1)%24]*f

class Patient:
    __slots__=('tri','go','t')
    def __init__(s,tri=None): s.tri=tri; s.go=None; s.t=0
class Dept:
    def __init__(s,k,v,ed):
        s.k=k; s.cap=(v['waiting']+v['inService'])/v['occ']; s.servers=round(s.cap) if k in BED else v['inService']
        s.per=s.servers/ed['doctors'] if k=='acil' else {'servis':12,'ybu':3}.get(k,1)
        s.waiting=[]; s.busy=[]; s.ext=0.; s.service=DEP[k]['service']; s.slow=1.; s.slow_until=0
    @property
    def n(s): return len(s.waiting)+len(s.busy)
    @property
    def occ(s): return s.n/s.cap

class Hospital:
    def __init__(s,world,cfg,state=None):
        s.w=world; s.env=world.env; s.r=world.r; s.cfg=cfg; s.id=cfg['id']; e=cfg['ed']; s.cap=cfg['active']/cfg['occ']; s.transit=[]; s.boost=None
        s.doctors,s.nurses,s.beds=e['doctors'],e['nurses'],e['bedsTotal']; s.d={k:Dept(k,v,e) for k,v in cfg['depts'].items()}
        thr={k:v['inService']/DEP[k]['service']*60 for k,v in cfg['depts'].items()}; thr['acil']=e['in1h']*.97
        for k,d in s.d.items(): d.ext=e['in1h'] if k=='acil' else max(0,thr[k]*.98-sum(thr[q]*ROUTE.get(q,{}).get(k,0) for q in s.d))
        now=s.env.now; past=lambda n:deque(sorted(now-s.r.random()*59 for _ in range(int(n))))
        s.flows=deque(); s.ed_in,s.ed_out=past(e['in1h']),past(e['out1h']); s.hist=deque(maxlen=73)
        if state: s._restore(state)
        else:
            for k,v in cfg['depts'].items():
                w,b=v['waiting'],v['inService']; tw,tb=[None]*w,[None]*b
                if k=='acil':
                    ny=min(e['yellow'],round((b-e['red'])*.64)); tb=['red']*e['red']+['yellow']*ny; tb+=['green']*(b-len(tb)); tw=['yellow']*(e['yellow']-ny); tw+=['green']*(w-e['triage']-len(tw))+[None]*e['triage']
                s._seed(k,tw,tb)
            fl=[]; sc=cfg['active']/1240; fix={(a,b):n for a,b,n in CFG['seedFlows']} if s.id=='firat' else {}
            for q in s.d:
                for to,p in ROUTE.get(q,{}).items():
                    if to in s.d: fl+=[(t,q,to) for t in past(fix.get((q,to),round(thr[q]*p)))]
            fl+=[(t,s.r.choice(['eczane','acil','servis','goz']),'cikis') for t in past(round(CFG['seedExits']*sc))]; s.flows.extend(sorted(fl))
            o=cfg['depts']['acil']['occ']; h=now/60
            for m in range(180,-1,-5):
                q=m/180; j=(s.r.random()-.5) if m else 0; s.hist.append((now-m,o*((prof(CFG['edProfile'],h-m/60+24)/prof(CFG['edProfile'],h))**.45+j*.05),cfg['occ']*(1-q*.09+j*.012)))
        for k in s.d: s.env.process(s._arrivals(k))
        s.env.process(s._clock())
    def _seed(s,k,tw,tb):
        for t in tb: s.d[k].busy.append(p:=Patient(t)); s.env.process(s._serve(k,p))
        for t in tw: p=Patient(t); p.t=s.env.now; s.env.process(s._visit(k,p))
    def state(s):
        return dict(d={k:dict(w=[p.tri for p in d.waiting],b=[p.tri for p in d.busy],servers=d.servers,cap=d.cap,ext=d.ext,service=d.service,slow=d.slow,slow_until=d.slow_until) for k,d in s.d.items()},transit=[(x['from'],x['to'],x['at'],x['tri']) for x in s.transit],hist=list(s.hist),boost=s.boost,doctors=s.doctors)
    def _restore(s,st):
        s.boost=st['boost']; s.doctors=st['doctors']; s.hist.extend(st['hist'])
        for k,v in st['d'].items():
            d=s.d[k]
            for a in('servers','cap','ext','service','slow','slow_until'): setattr(d,a,v[a])
            s._seed(k,v['w'],v['b'])
        for f,to,at,tri in st['transit']: s.env.process(s._walk(f,to,max(.01,at-s.env.now),Patient(tri)))
    # --- süreçler ---
    def active(s,k):
        d=s.d[k]; h=s.w.hour
        if k in BED: return d.servers
        if k=='acil': return d.servers*clip((prof(CFG['edProfile'],h)/prof(CFG['edProfile'],START))**.9,.75,1.45)*(1+clip((d.occ-.85)*1.5,0,.7))
        if DEP[k]['always']: return max(1,d.servers*(1 if 7.5<h<18 else .6))
        return d.servers if 7.9<h<21 else 0
    def rate(s,k):
        d=s.d[k]; h=s.w.hour; r=d.ext
        if k=='acil': r*=prof(CFG['edProfile'],h)/prof(CFG['edProfile'],START)
        elif k not in BED: r*=prof(CFG['opProfile'],h)/prof(CFG['opProfile'],START)*(.55 if d.occ>1 else 1)
        return r*(s.boost['f'].get(k,1) if s.boost and s.boost['until']>s.env.now else 1)
    def _arrivals(s,k):
        while True:
            r=s.rate(k)
            if r<.05: yield s.env.timeout(5); continue
            g=s.r.expovariate(r/60)
            if g>10: yield s.env.timeout(10); continue      # oran değişirse yeniden örnekle
            yield s.env.timeout(g); s.env.process(s._visit(k,Patient()))
    def _visit(s,k,p):
        d=s.d[k]; p.t=s.env.now; p.go=s.env.event(); d.waiting.append(p)
        if k=='acil':
            if p.t>s.w.t0: s.ed_in.append(s.env.now)
            if p.tri is None:
                yield s.env.timeout(2+s.r.expovariate(1/(CFG['triage']['triageMinutes']-2))); r=s.r.random(); m=CFG['triage']['mix']; p.tri='red' if r<m['red'] else 'yellow' if r<m['red']+m['yellow'] else 'green'
        s.dispatch(k); yield p.go
    def dispatch(s,k):
        d=s.d[k]; n=s.active(k); q=[p for p in d.waiting if p.tri] if k=='acil' else list(d.waiting)
        if k=='acil': q.sort(key=lambda p:(PRI[p.tri],p.t))      # tıbbi öncelik
        for p in q:
            if len(d.busy)>=n and p.tri!='red': break             # kırmızı alan hastası hiçbir zaman beklemez
            d.waiting.remove(p); d.busy.append(p); p.go.succeed(); s.env.process(s._serve(k,p))
    def _serve(s,k,p):
        d=s.d[k]; m=CFG['triage']['service'][p.tri or 'green']*d.service/DEP['acil']['service'] if k=='acil' else d.service
        yield s.env.timeout(s.r.expovariate(1/(m*(d.slow if d.slow_until>s.env.now else 1))))
        d.busy.remove(p); r=s.r.random(); to='cikis'
        for q,pr in ROUTE.get(k,{}).items():
            if r<pr: to=q if q in s.d and s.active(q)>0 else 'cikis'; break
            r-=pr
        s.flows.append((s.env.now,k,to))
        if k=='acil': s.ed_out.append(s.env.now)
        s.dispatch(k)
        if to!='cikis': yield from s._walk(k,to,s.r.uniform(*CFG['walkMinutes']),Patient())
    def _walk(s,f,to,m,p):
        x={'from':f,'to':to,'at':s.env.now+m,'tri':p.tri}; s.transit.append(x); yield s.env.timeout(m); s.transit.remove(x); s.env.process(s._visit(to,p))
    def _clock(s):
        i=0
        while True:
            yield s.env.timeout(1); i+=1; c=s.env.now-60
            for k in s.d: s.dispatch(k)
            while s.flows and s.flows[0][0]<c: s.flows.popleft()
            for q in(s.ed_in,s.ed_out):
                while q and q[0]<c: q.popleft()
            if i%5==0: s.hist.append((s.env.now,s.d['acil'].occ,s.general))
    @property
    def total(s): return len(s.transit)+sum(d.n for d in s.d.values())
    @property
    def general(s): return s.total/s.cap
    def send(s,to,n,spread,tri=lambda:None):
        if to not in s.d: to='acil'
        for _ in range(n): s.env.process(s._walk('giris',to,.5+s.r.random()*spread,Patient(tri() if to=='acil' else None)))
    def staff(s,k,n):
        if k in s.d:
            s.d[k].servers=max(1,s.d[k].servers+n*s.d[k].per)
            if k=='acil': s.doctors=max(1,s.doctors+n)
            s.dispatch(k)
    # --- ölçümler ---
    def thr(s,k): d=s.d[k]; return max(.01,min(s.active(k),max(1,len(d.busy)) if k in BED else 1e9)/(d.service*(d.slow if d.slow_until>s.env.now else 1))*60)
    def inflow(s,k,m):
        n=s.rate(k)*m/60+sum(x['to']==k and x['at']<=s.env.now+m for x in s.transit)
        for q,d in s.d.items():
            p=ROUTE.get(q,{}).get(k,0)
            if p: n+=p*min(d.n,min(len(d.busy),s.active(q))*m/d.service)
        return n
    def dsnap(s,k):
        d=s.d[k]; t=s.thr(k); a=s.active(k); i60=s.inflow(k,60); bed=k in BED; out=min(d.n+i60,len(d.busy)/d.service*60 if bed else t)
        return dict(waiting=len(d.waiting),inService=len(d.busy),servers=round(d.servers),staff=s.doctors if k=='acil' else max(1,round(d.servers/d.per)),occ=d.occ,waitOcc=0 if bed else len(d.waiting)/max(1,d.cap-d.servers),avgWait=len(d.waiting)/t*60 if d.waiting and a else 0,perHour=t,in15=s.inflow(k,15),cap15=t/4,occ60=max(0 if bed else i60*d.service/60,d.n+i60-out)/d.cap,open=a>0)
    def features(s):
        a=s.d['acil']; h=s.w.hour; w=2*math.pi*h/24; H=s.hist; at=lambda m:H[max(0,len(H)-1-m//5)][1]; W=s.w.weather; e=s.cfg['ed']
        return [a.occ,at(30),at(60),len(s.ed_in)/a.cap,len(s.ed_out)/a.cap,math.sin(w),math.cos(w),math.sin(2*w),math.cos(2*w),W['dow'],int(W['holiday']),W['temp'],int(W['rain']),W['flu'],s.doctors/e['doctors'],e['in1h']*4*prof(CFG['opProfile'],h)*(W['dow']<5)/a.cap,a.service*(e['doctors']/s.doctors)**.5,int(e['in1h']<20)]
    def snap(s):
        a=s.d['acil']; tri=Counter(p.tri for p in a.waiting+a.busy); day=s.w.day0; ms=lambda t:day+t*6e4; x=xgb.DMatrix(np.array([s.features()],dtype=np.float32)); inb=sum(q['to']=='acil' for q in s.transit)/a.cap
        fc=[dict(h=h,v=max(.05,a.occ+float(b.predict(x)[0])+inb*math.exp(-h/180)),e=m['p90']/100) for h,b,m in zip(MODEL['horizons'],BOOST,MODEL['metrics'])]
        cnt=lambda L:[{'from':f,'to':t,'n':n} for (f,t),n in Counter(L).most_common()]; yr=tri['yellow']+tri['red']
        o=dict(id=s.id,active=s.total,capacity=round(s.cap),occ=s.general,edOcc=a.occ,depts={k:s.dsnap(k) for k in s.d},
          ed=dict(active=a.n,triage=tri[None],green=tri['green'],yellow=tri['yellow'],red=tri['red'],beds=min(s.beds,round(yr*.7)),bedsTotal=s.beds,doctors=s.doctors,nurses=s.nurses,in1h=len(s.ed_in),out1h=len(s.ed_out)),
          flows=cnt((f,t) for _,f,t in s.flows if t!='cikis'),exits1h=sum(t=='cikis' for *_,t in s.flows),transit=cnt((q['from'],q['to']) for q in s.transit),forecast=fc,history=[dict(t=t,v=v,g=g) for t,v,g in s.hist],alerts=[])
        o['alerts']=alerts(o,ms(s.env.now)); return o

def alerts(s,t):
    out=[]; pct=lambda x:f'%{round(x*100)}'; add=lambda **k:out.append(k|{'at':t}); nm=lambda k:DEP[k]['name']; need='Ek personel ve hizmet noktası ihtiyacını değerlendiriniz.'
    if s['edOcc']>=1: add(id='ed-full',level='critical',title='Acil servis kapasite üzerinde',text=f"Acil servis alan doluluğu {pct(s['edOcc'])}. {need}",dept='acil')
    else:
        ph,pv=0,s['edOcc']
        for f in s['forecast']:
            if f['v']>=1: m=max(10,round((ph+(f['h']-ph)*(1-pv)/((f['v']-pv) or 1))/10)*10); add(id='ed-risk',level='critical',title='Kapasite aşımı riski',text=f'Önümüzdeki {m} dakika içerisinde acil serviste kapasite aşımı riski öngörülüyor. {need}',dept='acil'); break
            ph,pv=f['h'],f['v']
    for k,d in s['depts'].items():
        if k in('acil','servis','ybu') or not d['open']: continue
        if d['in15']>d['cap15']*1.25 and d['in15']>=6 and d['occ60']>.7: add(id='in-'+k,level='warn',title=f'{nm(k)} bölümüne akış artıyor',text=f"15 dakika içinde yaklaşık {round(d['in15'])} hasta bekleniyor, bölüm bu sürede {round(d['cap15'])} hastaya hizmet verebiliyor.",dept=k)
        elif d['occ']>=.95: add(id='occ-'+k,level='warn',title=f"{nm(k)} doluluğu {pct(d['occ'])}",text=f"{d['waiting']} kişi bekliyor, ortalama bekleme {round(d['avgWait'])} dakika. Ek hizmet noktası açılması değerlendirilebilir.",dept=k)
    e=s['ed']
    if e['beds']>=e['bedsTotal']*.93: add(id='beds',level='warn',title='Müşahede yatakları dolmak üzere',text=f"{e['bedsTotal']} yatağın {e['beds']} tanesi dolu.",dept='acil')
    return out

class World:
    def __init__(s,seed=None,only=None,state=None,t0=None,base=None):
        s.r=random.Random(seed); s.t0=START*60 if t0 is None else t0; s.env=simpy.Environment(initial_time=s.t0); s.speed=20; s.paused=False; s.log=deque(maxlen=12); s.next=s.t0+75
        if base: s.day0,s.weather=base.day0,base.weather
        else:
            d=dt.date.today()
            while d.weekday()>4: d-=dt.timedelta(1)
            c=math.cos(2*math.pi*(d.timetuple().tm_yday-21)/365); s.day0=dt.datetime(d.year,d.month,d.day,tzinfo=dt.timezone(dt.timedelta(hours=3))).timestamp()*1000
            s.weather=dict(temp=round(12-13*c),rain=c>.4,flu=clip(.5+.45*c,0,1),holiday=(d.month,d.day) in{(1,1),(4,23),(5,1),(5,19),(7,15),(8,30),(10,29)},dow=d.weekday())
        s.h={h['id']:Hospital(s,h,state) for h in CFG['hospitals'] if only in(None,h['id'])}; s.fork=bool(only)
    @property
    def hour(s): return s.env.now/60%24
    def advance(s,m):
        s.env.run(until=s.env.now+m)
        if not s.fork and s.env.now>s.next: s.next=s.env.now+s.r.uniform(60,150); s.scenario(s.r.choice(list(s.h)),s.r.choice(['kaza','grip','mr']))
    def note(s,h,t): s.log.appendleft(dict(t=s.day0+s.env.now*6e4,hosp=h,text=t))
    def scenario(s,id,kind):
        h=s.h[id]; now=s.env.now
        if kind=='kaza':
            n=round(24*(.35 if h.cfg['active']<500 else 1)); h.send('acil',n,12,lambda:s.r.choices(['red','yellow','green'],[.25,.52,.23])[0]); s.note(id,f'Zincirleme trafik kazası: acile {n} yaralı geliyor')
        elif kind=='grip': h.boost=dict(until=now+120,f=dict(acil=1.45,cocuk=1.8,dahiliye=1.6,kayit=1.4)); s.note(id,'Grip dalgası: 2 saat boyunca başvurular artıyor')
        elif kind=='mr' and 'radyoloji' in h.d: h.d['radyoloji'].slow=2.2; h.d['radyoloji'].slow_until=now+90; s.note(id,'Radyolojide cihaz arızası: çekimler 90 dakika yavaşladı')
        elif kind=='kan' and 'kan' in h.d:
            d=h.d['kan']; d.service,d.servers,d.cap,d.ext=2.82,4,76/.94,55
            for _ in range(76-d.n): s.env.process(h._visit('kan',Patient()))
            s.env.run(until=now+.01); s.note(id,'Kan alma sabah yoğunluğu: 72 hasta sırada, 4 personel görevde')
    def command(s,c):
        t=c['type']
        if t=='speed': s.speed=clip(float(c['value']),1,120)
        elif t=='pause': s.paused=bool(c['value'])
        elif t=='add':
            n=int(clip(int(c['n']),1,300)); h=s.h[c['hosp']]; a,b,e=round(n*.4),round(n*.3),round(n*.15); h.send('acil',a,10); h.send('kayit',b,10); h.send('dahiliye',e,10); h.send('cocuk',n-a-b-e,10); s.note(c['hosp'],f'{n} yeni hasta hastaneye giriş yapıyor')
        elif t=='hospital':
            h=hospital.build(hospital.clean(c['form'],CFG),CFG); old=HOSP.get(h['id'])
            if (old and not old.get('custom')) or len(customs())>=20: raise ValueError('Hastane eklenemedi')
            set_custom([x for x in customs() if x['id']!=h['id']]+[h]); s.h[h['id']]=Hospital(s,h)
        elif t=='removeHospital':
            if HOSP.get(c['id'],{}).get('custom'): set_custom([x for x in customs() if x['id']!=c['id']]); s.h.pop(c['id'],None); s.log=deque([l for l in s.log if l['hosp']!=c['id']],maxlen=12)
        elif t=='scenario': s.scenario(c['hosp'],c['kind'])
        elif t=='staff': n=int(clip(int(c['delta']),-20,20)); s.h[c['hosp']].staff(c['dept'],n); s.note(c['hosp'],f"{DEP[c['dept']]['name']}: personel {n:+d}")
    def snapshot(s): return dict(t=s.day0+s.env.now*6e4,speed=s.speed,paused=s.paused,weather=s.weather,hospitals={k:h.snap() for k,h in s.h.items()},log=list(s.log),custom=customs())
    def hours(s,hosp,state,t0,runs=3):
        """Kopyayı 24 saat ileri çalıştırır, her tam saatin çevresindeki ortalama doluluğu verir. Ayrı iş parçacığında çalışabilir."""
        rows=[dict(t=0,occ=0.,depts={}) for _ in range(24)]
        for r in range(runs):
            w=World(500+r*91,hosp,state,t0,s); h=w.h[hosp]; w.advance(.001)
            for i,row in enumerate(rows):
                if i: w.advance(60-t0%60 if i==1 else 40)
                n=3 if i else 1; row['t']=s.day0+round(w.env.now)*6e4
                for q in range(n):
                    if q: w.advance(10)
                    row['occ']+=h.general/runs/n
                    for k,d in h.d.items():
                        if q==0 and h.active(k)<=0: row['depts'][k]=None
                        elif not(q and row['depts'][k] is None): row['depts'][k]=(row['depts'].get(k) or 0)+d.occ/runs/n
        return rows
    def what_if(s,hosp,dept,changes,minutes=60,runs=8):
        st=s.h[hosp].state(); N=round(minutes/5); keys=('wait','perHour','occ','waiting'); acc=[dict.fromkeys(keys,0.) for _ in(0,1)]; ser=np.zeros((2,N+1)); oth=[Counter(),Counter()]
        col=lambda h:dict(zip(keys,(lambda q:(q['avgWait'],q['perHour'],q['occ'],q['waiting']))(h.dsnap(dept))))
        for r in range(runs):
            for v in(0,1):
                w=World(1000+r*77,hosp,st,s.env.now,s); h=w.h[hosp]; w.advance(.001)
                if v: [h.staff(k,int(n)) for k,n in changes.items()]
                ser[v,0]+=len(h.d[dept].waiting)/runs
                for i in range(N): w.advance(5); ser[v,i+1]+=len(h.d[dept].waiting)/runs
                for k,x in col(h).items(): acc[v][k]+=x/runs
                for k,d in h.d.items(): oth[v][k]+=d.occ/runs
        return dict(now=col(s.h[hosp]),base=acc[0],sim=acc[1],runs=runs,series=[dict(t=i*5,base=ser[0,i],sim=ser[1,i]) for i in range(N+1)],others=[dict(dept=k,base=oth[0][k],sim=oth[1][k]) for k in oth[0] if k not in BED])
