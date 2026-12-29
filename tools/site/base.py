import pandas as pd,numpy as np,zlib,math
R='work/'
c=['plant_id','date','hour','status','injected_mwh','available_mwh','ghi','WS10M','T2M','zenith','price_usd_mwh','registry_mwh','limited_share']
h=pd.read_parquet(R+'rel/curtailment-cl-v1.0.parquet',columns=c)
h=h[h.status.isin(['unrestricted','zero_price','low_price','registry'])&h.available_mwh.notna()]
p=pd.read_parquet(R+'rel/plants.parquet')
p['dev']=[zlib.crc32(f'{math.floor(2*a)}:{math.floor(2*b)}'.encode())%2==0 for a,b in zip(p.lat,p.lon)]
p['halfB']=~p.in_registry&(p.plant_id%2==1)
h=h.merge(p[['plant_id','observed_capacity_mw','mount','zone','in_registry','comparable','dev','halfB']],on='plant_id')
h['month']=h.date.astype(str).str[:7]
h['y']=(h.available_mwh-h.injected_mwh)/h.observed_capacity_mw*100   # estimate minus real, % of capacity
h.to_parquet(R+'site/base.parquet')
print(p.groupby(['zone','mount','dev']).size().unstack())
print('dev split sizes',p.dev.sum(),p[p.dev&~p.halfB].shape[0])
