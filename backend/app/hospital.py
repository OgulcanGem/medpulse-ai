"""Yönetim formundan hastane kurar. Kurallar frontend/src/sim/hospital.ts ile aynıdır."""
import math, re
TPL={'universite':'firat','sehir':'fethisekin','ilce':'kovancilar'}
ORDER=['firat','fethisekin','karakocan','palu','kovancilar']
rnd=lambda x:math.floor(x+.5); clip=lambda x,a,b:min(b,max(a,x))
def clean(f,cfg):
    """Tarayıcıdan gelen formu doğrular; hatalıysa ValueError verir."""
    t=lambda k,n:re.sub(r'[<>]','',str(f[k])).strip()[:n]
    o=dict(id=str(f['id']),name=t('name',70),city=t('city',30),district=t('district',40),plan=str(f['plan']),lat=float(f['lat']),lon=float(f['lon']),capacity=float(f['capacity']),occ=float(f['occ']),depts=[str(d) for d in list(f['depts'])[:20]])
    if not re.fullmatch(r'[a-z0-9-]{1,30}',o['id']) or not o['name'] or o['plan'] not in cfg['plans'] or o['city'] not in cfg['cities'] or not all(map(math.isfinite,(o['lat'],o['lon'],o['capacity'],o['occ']))) or not(35.5<o['lat']<42.5 and 25.5<o['lon']<45): raise ValueError('Geçersiz hastane formu')
    return o
def build(f,cfg):
    base=[h for h in cfg['hospitals'] if not h.get('custom')]; by={h['id']:h for h in base}; tpl=by[TPL[f['plan']]]; plan=cfg['plans'][f['plan']]
    cap=clip(rnd(f['capacity']),40,3000); occ=clip(f['occ'],.1,1.1); k=cap/(tpl['active']/tpl['occ']); r=occ/tpl['occ']; depts={}
    for d in dict.fromkeys(['acil',*f['depts']]):
        if d not in plan['rooms']: continue
        src=tpl if d in tpl['depts'] else next(by[i] for i in ORDER if d in by[i]['depts']); kk=k if src is tpl else cap/(src['active']/src['occ']); v=src['depts'][d]; bed=d in('servis','ybu')
        depts[d]=dict(waiting=0 if bed else max(2 if d=='acil' else 0,rnd(v['waiting']*kk*r)),inService=max(2 if d=='acil' else 1,rnd(v['inService']*kk*(r if bed else 1))),occ=clip(v['occ']*r,.08,1.15))
    a=depts['acil']; n=a['waiting']+a['inService']; tri=min(a['waiting'],rnd(n*.1)); red=min(a['inService'],rnd(n*.05)); yel=rnd(n*.28); e=tpl['ed']; up=lambda x,m:max(m,rnd(x*k)); bt=up(e['bedsTotal'],2)
    ed=dict(doctors=up(e['doctors'],1),nurses=up(e['nurses'],2),triage=tri,red=red,yellow=yel,green=n-tri-red-yel,beds=min(bt,rnd((yel+red)*.7)),bedsTotal=bt,in1h=up(e['in1h']*r,2),out1h=up(e['out1h']*r,2))
    short=re.sub(r'\s+(Devlet |Şehir |Üniversite(si)? |Eğitim ve Araştırma )?Hastanesi$','',f['name'],flags=re.I) or f['name']
    return dict(id=f['id'],name=f['name'],short=short,city=f['city'],district=f['district'],type=plan['name'],lat=f['lat'],lon=f['lon'],plan=f['plan'],custom=True,active=sum(d['waiting']+d['inService'] for d in depts.values()),occ=occ,depts=depts,ed=ed)
