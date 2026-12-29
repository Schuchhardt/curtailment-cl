import pandas as pd,numpy as np,pvlib
R='work/site/'
u=pd.read_parquet(R+'u2.parquet'); p=pd.read_parquet(R+'../rel/plants.parquet').set_index('plant_id'); H=pd.read_parquet(R+'horizon.parquet')
# clearness against the project's own clear sky
cs=[]
for i,x in u.groupby('plant_id'):
    l=pvlib.location.Location(p.lat[i],p.lon[i],altitude=max(pvlib.location.lookup_altitude(p.lat[i],p.lon[i]),0)); cs.append(pd.Series(l.get_clearsky((pd.DatetimeIndex(x.time_utc)-pd.Timedelta(minutes=30)).tz_localize('UTC')).ghi.values,x.index))
u['k']=(u.ghi/pd.concat(cs).clip(lower=10)).clip(0,1.3); u['a']=u.y.abs()
def sh(c,b,l): 
    g=u.groupby(pd.cut(u[c],b,labels=l),observed=True).agg(hours=('a','size'),abs=('a','sum'),mae=('a','mean'),bias=('y','mean')); g['hours']/=len(u); g['abs']/=u.a.sum(); return g.round(3)
print(sh('k',[-1,.4,.7,.85,2],['<40','40-70','70-85','>85'])); print(sh('el',[-90,10,20,35,90],['<10','10-20','20-35','>35']))
hid=(u.hid>0); print('hidden hours share',hid.mean().round(3),'of abs error',(u.a[hid].sum()/u.a.sum()).round(3)); tr=(u.tree>.05)
print('tree>5% share',tr.mean().round(3),(u.a[tr].sum()/u.a.sum()).round(3))
m=u.groupby('plant_id').a.mean(); N=pd.concat([pd.read_parquet(f'{R}near_{i}.parquet') for i in range(4)]).set_index('plant_id'); q=pd.DataFrame({'mae':m,'tree':N.tree_share,'bld':N.buildings,'hz':H.max(axis=1),'cloud':1-u.groupby('plant_id').k.mean()}).dropna(); print('spearman with plant MAE',q.corr('spearman').mae.round(2).to_dict(),len(q))
q=q.join(p.zone); print({z:x.drop(columns='zone').corr('spearman').mae.round(2).to_dict() for z,x in q.groupby('zone') if len(x)>20})
s=u.groupby('plant_id').y.agg(['mean']); v=u.y-u.plant_id.map(s['mean']); print('MAE after removing each plant mean bias',v.abs().mean().round(2),'from',u.a.mean().round(2))
