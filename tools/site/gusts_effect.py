import pandas as pd,numpy as np
R='work/site/'
h=pd.read_parquet(R+'base.parquet'); u=pd.read_parquet(R+'u.parquet',columns=['plant_id','date','hour','time_utc','el'])
G=pd.read_parquet(R+'gust.parquet'); 
t=pd.read_parquet('work/rel/curtailment-cl-v1.0.parquet',columns=['plant_id','date','hour','time_utc','dni'])
h=h.merge(t,on=['plant_id','date','hour']); h['time_utc']=h.time_utc.astype('datetime64[ns]'); h=h.merge(G,on=['plant_id','time_utc']); h.to_parquet(R+'hg.parquet')
B=[0,5,8,10,11.1,12.5,13.9,16,40]; h['g']=pd.cut(h.gust,B)
z=h[(h.status=='unrestricted')&h.dev&~h.halfB&(h.month<='2026-03')&(h.zenith<80)]
def resp(x):
    k=['plant_id','month','hour']; r=x[x.gust<8].groupby(k).agg(r=('y','mean'),s=('y','size')); r=r[r.s>=2]; x=x.join(r.r,on=k,how='inner'); return x.assign(d=x.y-x.r)
def boot(x,n=300):
    a=x.groupby(['date']).d.agg(['sum','size']).values; rg=np.random.default_rng(0); i=rg.integers(0,len(a),(n,len(a))); v=a[i,0].sum(1)/a[i,1].sum(1); return np.quantile(v,[.05,.95]).round(1)
for nm,s in(('all',z),('clear dni>600',z[z.dni>600]),('low sun, zenith 55-80, dni>400',z[(z.zenith>55)&(z.dni>400)])):
    for m in('tracker','fixed'):
        d=resp(s[s['mount']==m]); print(nm,m)
        for g,x in d.groupby('g',observed=True): print('  ',g,round(x.d.mean(),2),boot(x) if x.date.nunique()>3 else '','n',len(x),'plants',x.plant_id.nunique(),'days',x.date.nunique())
print(z.groupby('zone').gust.quantile([.5,.9,.99,1]).unstack().round(1))
q=h[(h.status=='zero_price')&~h.in_registry.eq(False)&h.comparable&(h.registry_mwh.fillna(0)<=0)]; e=(q.available_mwh-q.injected_mwh)/1e3
print('zero price gap by gust',e.groupby(q.g,observed=True).agg(['size','sum']).round(1).T.to_string())
print(q.groupby('zone').gust.apply(lambda s:pd.Series({'>11.1':(s>11.1).mean(),'>13.9':(s>13.9).mean()})).unstack().round(3))
