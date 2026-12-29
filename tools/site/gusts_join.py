import pandas as pd,numpy as np,glob
R='work/'
p=pd.read_parquet(R+'rel/plants.parquet'); f=sorted(glob.glob(R+'site/g/*.npy')); X=[np.load(x) for x in f]
t=np.concatenate([(pd.Timestamp(int(x[-7:-4])*504*3600,unit='s')+pd.to_timedelta(np.arange(504),unit='h')).values for x in f]); X=np.concatenate(X,1)
G=pd.DataFrame({'plant_id':np.repeat(p.plant_id.values,len(t)),'time_utc':np.tile(t,len(p)),'gust':X.ravel()}); G['time_utc']=G.time_utc.astype('datetime64[ns]'); G.to_parquet(R+'site/gust.parquet'); print(len(f),'nan',np.isnan(X).mean())
