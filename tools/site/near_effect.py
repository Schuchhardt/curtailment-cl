import pandas as pd,numpy as np,pvlib
R='work/'
N=pd.concat([pd.read_parquet(f'{R}site/near_{i}.parquet') for i in range(4)]).set_index('plant_id'); z=[np.load(f'{R}site/near_{i}.npz') for i in range(4)]
ids=np.concatenate([a['id'] for a in z]); T=np.concatenate([a['tree'] for a in z]); B=np.concatenate([a['both'] for a in z]); pos={i:k for k,i in enumerate(ids)}
p=pd.read_parquet(R+'rel/plants.parquet').set_index('plant_id')
print(N.groupby('kind').size().to_dict(),'miss',N.miss.sum()); print(N.join(p.zone).groupby('zone')[['tree_share','buildings']].describe().round(2).T.to_string())
E_=lambda A,lo:A[:,[*range(12,25)] if lo else [*range(48,61)]][:,:,8].mean(1)
print('share shaded at 8 deg: east',np.quantile(E_(T,1),[.5,.75,.9,.97,1]).round(3),'west',np.quantile(E_(T,0),[.5,.75,.9,.97,1]).round(3),'with bld',np.quantile(E_(B,1),[.5,.75,.9,.97,1]).round(3))
u=pd.read_parquet(R+'site/u.parquet'); out=[]
for i,x in u.groupby('plant_id'):
    mid=(x.time_utc.values[:,None]-np.timedelta64(60,'m')+np.timedelta64(5,'m')+np.arange(6)*np.timedelta64(10,'m')).ravel()
    s=pvlib.solarposition.get_solarposition(pd.DatetimeIndex(mid).tz_localize('UTC'),p.lat[i],p.lon[i],method='nrel_numpy')
    a=(s.azimuth.values/5).round().astype(int)%72; e=np.clip(s.apparent_elevation.values,0,45).astype(int); up=s.apparent_elevation.values>0
    out.append(x.assign(tree=(T[pos[i]][a,e]*up).reshape(-1,6).mean(1),both=(B[pos[i]][a,e]*up).reshape(-1,6).mean(1)))
u=pd.concat(out).join(N[['kind','tree_share']],on='plant_id'); u.to_parquet(R+'site/u2.parquet')
f=u[(u.hid==0)]; f=f.assign(e=pd.cut(f.el,[0,5,10,15,20,30,90]))
for c in('tree','both'):
    for k in('outline','square'):
        g=f[f.kind==k]; print(c,k); print(g.groupby(['pm','e',pd.cut(g[c],[-1,.001,.03,.08,.15,1])],observed=True).agg(n=('y','size'),bias=('y','mean'),mae=('y',lambda s:s.abs().mean()),plants=('plant_id','nunique')).round(2).unstack(1)[['bias','n','plants']].stack(0,future_stack=True).to_string())
