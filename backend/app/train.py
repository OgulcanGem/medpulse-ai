"""Acil servis yoğunluk tahmini: sentetik geçmiş üretir, XGBoost eğitir, modeli tarayıcının da okuyabildiği JSON'a yazar.
Kullanım: python -m app.train   (backend/ içinden)"""
import json, pathlib, numpy as np, xgboost as xgb
from . import hospital
ROOT=pathlib.Path(__file__).resolve().parents[2]
CFG=json.loads((ROOT/'shared/config.json').read_text('utf8'))
HOR=[30,60,120,180]; STEP=5
FEATURES=['occ','occ_30','occ_60','in1h','out1h','hour_sin','hour_cos','hour2_sin','hour2_cos','dow','holiday','temp','rain','flu','doctors','appointments','service_min','small']
def profile(p,h):
    i=np.floor(h).astype(int)%24; f=h%1; p=np.asarray(p); return p[i]*(1-f)+p[(i+1)%24]*f
def shift(r): return np.clip(r**.9,.45,1.45)   # vardiya: personel, beklenen yüke göre ölçeklenir
def surge(o): return 1+np.clip((o-.85)*1.5,0,.7)    # doluluk artınca hızlı bakı alanı açılır
def history(days=720,seed=11):
    """5 hastane × gün: simülasyon motoruyla aynı kuyruk dinamiği, 5 dakikalık adımlar."""
    r=np.random.default_rng(seed); hs=[h for h in CFG['hospitals'] if h['id'] in hospital.ORDER]; n=len(hs)*24; T=days*1440//STEP; warm=288
    hi=np.arange(n)%len(hs); d=[h['depts']['acil'] for h in hs]
    cap=np.array([(x['waiting']+x['inService'])/x['occ'] for x in d])[hi]; srv=np.array([x['inService'] for x in d])[hi]; lam=np.array([h['ed']['in1h'] for h in hs])[hi]
    small=np.array([h['ed']['in1h']<20 for h in hs])[hi]*1.; ms0=CFG['departments']['acil']['service']; start=CFG['startHour']; norm=profile(CFG['edProfile'],np.array([start]))[0]
    N=np.array([x['waiting']+x['inService'] for x in d])[hi].astype(float); X=[];Occ=[]
    ndays=days//24+2; day0=np.repeat(np.arange(24),len(hs))*(days//24)
    dt=days//24*1440//STEP; occ=np.zeros((dt,n)); ain=np.zeros((dt,n)); aout=np.zeros((dt,n)); meta=np.zeros((dt,n,9))
    dayw={}
    def dayvars(D):
        if D not in dayw:
            season=np.cos(2*np.pi*((D+day0)-20)/365); dow=(D+day0)%7
            dayw[D]=(12-13*season+r.normal(0,4,n),(r.random(n)<.22+.12*season)*1.,np.clip(.5+.5*season+r.normal(0,.12,n),0,1),dow,(r.random(n)<.05)*1.,r.integers(-2,3,n))
        return dayw[D]
    docs=np.array([h['ed']['doctors'] for h in hs])[hi]
    for t in range(dt):
        m=t*STEP; hour=np.full(n,(m/60)%24); temp,rain,flu,dow,hol,dd=dayvars(m//1440)
        a=lam*profile(CFG['edProfile'],hour)/norm*(1+.22*(flu-.5)+.08*rain+.14*(dow>=5)+.2*hol)
        inn=r.poisson(a*STEP/60); o=N/cap; doc=docs+dd*(docs>4)
        eff=ms0*(docs/doc)**.5; busy=np.minimum(N,srv*shift(profile(CFG['edProfile'],hour)/norm)*surge(o)); out=r.binomial(busy.astype(int),1-np.exp(-STEP/eff))
        N=np.maximum(0,N+inn-out); occ[t]=N/cap; ain[t]=inn; aout[t]=out
        app=lam*4*profile(CFG['opProfile'],hour)*(dow<5)
        meta[t]=np.stack([hour,dow,hol,temp,rain,flu,doc,app,eff],1)
    ls=lambda a,t:a[t-12:t].sum(0)
    X=[];Y=[];day=[]
    for t in range(12,dt-HOR[-1]//STEP,3):
        h,dow,hol,temp,rain,flu,doc,app,eff=meta[t].T; w=2*np.pi*h/24
        X.append(np.stack([occ[t],occ[t-6],occ[t-12],ls(ain,t+1)/cap,ls(aout,t+1)/cap,np.sin(w),np.cos(w),np.sin(2*w),np.cos(2*w),dow,hol,temp,rain,flu,doc/docs,app/cap,eff,small],1))
        Y.append(np.stack([occ[t+k//STEP]-occ[t] for k in HOR],1)); day.append(np.full(n,t/dt))
    return np.concatenate(X),np.concatenate(Y),np.concatenate(day)
def main():
    X,Y,s=history(); tr=s<.8; te=s>.83; out={'features':FEATURES,'horizons':HOR,'models':[],'rows':int(len(X)),'test_rows':int(te.sum()),'metrics':[]}
    for i,h in enumerate(HOR):
        b=xgb.train(dict(max_depth=5,eta=.09,subsample=.8,colsample_bytree=.8,min_child_weight=20,nthread=2,base_score=0.0,seed=1),xgb.DMatrix(X[tr],Y[tr,i]),90)
        p=b.predict(xgb.DMatrix(X[te])); y=Y[te,i]; big=X[te][:,-1]==0
        mae=float(np.abs(p-y)[big].mean()*100); nv=float(np.abs(y)[big].mean()*100); out['metrics'].append({'h':h,'mae':round(mae,1),'naive':round(nv,1),'p90':round(float(np.quantile(np.abs(p-y)[big],.8))*100,1)})
        trees=[]
        for js in b.get_dump(dump_format='json'):
            def f(q): return round(q['leaf'],6) if 'leaf' in q else [int(q['split'][1:]),float(np.float32(q['split_condition'])),*[f(c) for c in sorted(q['children'],key=lambda c:c['nodeid']!=q['yes'])]]
            trees.append(f(json.loads(js)))
        out['models'].append(trees)
        b.save_model(ROOT/f'shared/xgb_{h}.json')
        ev=lambda t,x:t if not isinstance(t,list) else ev(t[2] if x[t[0]]<t[1] else t[3],x)
        for x,pp in list(zip(X[te].astype(np.float32),p))[:200:20]: assert abs(sum(ev(t,x) for t in trees)-pp)<2e-3,(sum(ev(t,x) for t in trees),pp)
        sc=b.get_score(importance_type='total_gain'); g=np.array([sc.get(f'f{k}',0) for k in range(len(FEATURES))]); g=g/g.sum(); out.setdefault('importance',[]).append([round(float(v),4) for v in g])
    print(out['rows'],out['metrics'])
    hr=(np.arctan2(X[:,5],X[:,6])/2/np.pi*24)%24; b0=X[:,-1]==0; print('saatlik ort. doluluk',[round(float(X[b0&(hr.round().astype(int)%24==k),0].mean()),2) for k in range(24)],'maks',X[:,0].max())
    (ROOT/'shared/model.json').write_text(json.dumps(out,separators=(',',':')))
if __name__=='__main__': main()
