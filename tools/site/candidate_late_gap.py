# Re-estimates plants with each candidate, calibration included. args: part parts set(dev|test) variants...
import sys,time,warnings,zlib,math; sys.path.insert(0,'.'); warnings.filterwarnings('ignore')
import numpy as np,pandas as pd,pyarrow.parquet as pq
from curtailment_cl.config import *
from curtailment_cl.model import physics as P
R='work/'; part,parts,which=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; V=sys.argv[4].split(',')
p=pd.read_parquet(R+'rel/plants.parquet'); p['dev']=[zlib.crc32(f'{math.floor(2*a)}:{math.floor(2*b)}'.encode())%2==0 for a,b in zip(p.lat,p.lon)]
halfB=~p.in_registry&(p.plant_id%2==1)
p=p[p.dev&~halfB] if which=='dev' else p[p.in_registry&p.comparable] if which=='gap' else p[~p.dev] if which=='test' else p
p=p.sort_values('plant_id')[part::parts]
HZ=pd.read_parquet(R+'site/horizon.parquet'); z=[np.load(f'{R}site/near_{i}.npz') for i in range(4)]
ids=np.concatenate([a['id'] for a in z]); BO=dict(zip(ids,np.concatenate([a['both'] for a in z])))
c=['plant_id','time_utc','date','status','injected_mwh','available_mwh','registry_mwh','price_usd_mwh','ghi','dni','dhi','T2M','WS10M']
h=pd.read_parquet(R+'rel/curtailment-cl-v1.0.parquet',columns=c,filters=[('plant_id','in',p.plant_id.tolist())])
if which=='dev': h=h[h.date.astype(str)<'2026-04']
def shade(sun,i,v):
    el=sun.apparent_zenith.rsub(90).values; az=sun.azimuth.values; s=np.zeros(len(el))
    if 'H' in v: s=np.maximum(s,el<np.interp(az,np.arange(0,361,5),np.r_[HZ.loc[i].values,HZ.loc[i].values[0]]))
    if False: s=np.maximum(s,BO[i][(az/5).round().astype(int)%72,np.clip(el,0,45).astype(int)])
    return s
def units(d,lat,lon,i,v):
    w,sun=P.fine_weather(d,lat,lon)
    if v!='base':
        s=shade(sun,i,v); cz=np.cos(np.radians(sun.apparent_zenith.values)).clip(0); w['ghi']=np.maximum(w.ghi-w.dni*cz*s,np.where(s>0,w.dhi,0)); w['dni']=w.dni*(1-s)
    out={}
    for m,sh in SHAPES.items():
        for x in sh:
            u=np.nan_to_num(P.specific_power(w,sun,m,*x).values)
            for t in SHIFTS: out[m,x,t]=np.roll(u,-t//10).reshape(-1,STEPS).astype('float32')
    return out
t0=time.time(); res=[]
for q in p.itertuples():
    d=h[h.plant_id==q.plant_id].copy(); d['date']=d.date.astype(str); d=d.set_index('time_utc').sort_index()
    if d.empty: continue
    sky=P.under_cloud(d.fillna({'T2M':15,'WS10M':3}).fillna({'ghi':0,'dni':0,'dhi':0}),q.lat,q.lon)
    working=d.groupby('date').injected_mwh.transform('sum')>0; known=d[['ghi','dni','dhi','T2M','WS10M']].notna().all(axis=1)
    free=(known&(d.status.astype(str)!='reduced')&(d.ghi>DAY_GHI)&working&(d.registry_mwh.fillna(0)<=0)&(d.price_usd_mwh>PRICE_FREE)).values; month=d.date.str[:7].values
    w,sun=P.fine_weather(sky,q.lat,q.lon); s=shade(sun,q.plant_id,'H'); cz=np.cos(np.radians(sun.apparent_zenith.values)).clip(0); w['ghi']=np.maximum(w.ghi-w.dni*cz*s,np.where(s>0,w.dhi,0)); w['dni']=w.dni*(1-s); touched=np.zeros(len(d),bool); memo={}
    o=d[['plant_id','status','injected_mwh']].assign(month=month,rel=d.available_mwh); kept=False
    for v in ["base"]:
        U=units(sky,q.lat,q.lon,q.plant_id,v); tr={n:u[free] for n,u in U.items()}; a=np.full(len(d),np.nan); L=a.copy(); done={}; g=d.injected_mwh.values; des={}
        def late(n,k,te,cap):
            if n not in memo: memo[n]=(np.roll(np.nan_to_num(P.specific_power(w,sun,n[0],*n[1]).values),-n[2]//10).reshape(-1,STEPS), (np.roll(s,-n[2]//10).reshape(-1,STEPS)>0).any(1))
            u,hid=memo[n]; L[te]=np.where(hid[te],cap*P.output(u[te],k),a[te])
        for m in sorted(set(month)):
            te=month==m; cap=d.injected_mwh[~te].quantile(.999)
            if not cap>0 or (free&~te).sum()<MIN_TRAIN_HOURS: continue
            if cap not in done: done={cap:P.Calibration(tr,g[free],month[free],cap)}
            n,k=done[cap].fit(m); a[te]=cap*P.output(U[n][te],k); late(n,k,te,cap)
        o[v]=np.where(known,a,np.nan).astype('float32'); L=np.where(known,L,np.nan); kept=True; o['L']=L.astype('float32')
    res.append(o[~o.status.astype(str).isin(['night'])].reset_index())
pd.concat(res).to_parquet(f'{R}site/l_{which}_{sys.argv[4].replace(",","-")}_{part}.parquet'); print(part,len(res),round(time.time()-t0),flush=True)
