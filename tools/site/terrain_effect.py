import pandas as pd,numpy as np,pvlib
R='work/'
h=pd.read_parquet(R+'site/base.parquet'); p=pd.read_parquet(R+'rel/plants.parquet').set_index('plant_id'); H=pd.read_parquet(R+'site/horizon.parquet')
u=h[(h.status=='unrestricted')&h.dev&~h.halfB&(h.month<='2026-03')].copy()
t=pd.read_parquet(R+'rel/curtailment-cl-v1.0.parquet',columns=['plant_id','date','hour','time_utc']); u=u.merge(t,on=['plant_id','date','hour'])
out=[]
for i,x in u.groupby('plant_id'):
    # share of the hour's six ten-minute steps with the sun up but below the terrain
    mid=(x.time_utc.values[:,None]-np.timedelta64(60,'m')+np.timedelta64(5,'m')+np.arange(6)*np.timedelta64(10,'m')).ravel()
    s=pvlib.solarposition.get_solarposition(pd.DatetimeIndex(mid).tz_localize('UTC'),p.lat[i],p.lon[i],method='nrel_numpy')
    hz=np.interp(s.azimuth,np.arange(0,361,5),np.r_[H.loc[i].values,H.loc[i].values[0]]); el=s.apparent_elevation.values
    out.append(x.assign(hid=((el>0)&(el<hz)).reshape(-1,6).mean(1),el=el.reshape(-1,6).mean(1),above=(el-hz).reshape(-1,6).mean(1),pm=s.azimuth.values.reshape(-1,6)[:,3]>180))
u=pd.concat(out); u.to_parquet(R+'site/u.parquet')
u['b']=pd.cut(u.hid,[-1,0,.2,.5,.99,1],labels=['0','<20%','20-50%','50-99%','all'])
u['e']=pd.cut(u.el,[-1,5,10,15,20,30,90])
print(u.groupby(['pm','e','b'],observed=True).agg(n=('y','size'),bias=('y','mean'),mae=('y',lambda s:s.abs().mean()),est=('available_mwh','mean'),plants=('plant_id','nunique')).round(2).to_string())
print('hours hid',(u.hid>0).mean().round(4),len(u))
