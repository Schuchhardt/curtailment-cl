# Clear-sky energy of a year that hills, and trees and buildings, take from each plant (its own mount): one day in ten, ten-minute steps
import sys; sys.path.insert(0,'.')
import numpy as np,pandas as pd,pvlib,warnings; warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
from curtailment_cl.model import physics as P
R='work/'
p=pd.read_parquet(R+'rel/plants.parquet'); H=pd.read_parquet(R+'site/horizon.parquet'); z=[np.load(f'{R}site/near_{i}.npz') for i in range(4)]
B=dict(zip(np.concatenate([a['id'] for a in z]),np.concatenate([a['both'] for a in z])))
ix=pd.DatetimeIndex(np.concatenate([pd.date_range(d+pd.Timedelta(hours=8),periods=102,freq='10min').values for d in pd.date_range('2026-01-05','2026-12-31',freq='10D')]))
def one(q):
    from types import SimpleNamespace; q=SimpleNamespace(**q)
    utc=ix.tz_localize('UTC'); l=pvlib.location.Location(q.lat,q.lon,altitude=1200); s=pvlib.solarposition.get_solarposition(utc,q.lat,q.lon,1200).set_index(ix)[['apparent_zenith','azimuth']]
    c=l.get_clearsky(utc,model='ineichen',linke_turbidity=2.5).set_index(ix); w=pd.DataFrame({'ghi':c.ghi,'dni':c.dni,'dhi':c.dhi,'T2M':18.,'WS10M':3.}); el=90-s.apparent_zenith.values; az=s.azimuth.values; h=H.loc[q.plant_id].values
    shape=(.35,55) if q.mount=='tracker' else (20,)
    def e(x):
        v=w.copy(); v['ghi']=np.maximum(v.ghi-v.dni*np.cos(np.radians(s.apparent_zenith.values)).clip(0)*x,v.dhi); v['dni']=v.dni*(1-x); return np.nan_to_num(P.specific_power(v,s,q.mount,*shape).values).sum()
    a=e(np.zeros(len(el))); return q.plant_id,100*(1-e((el<np.interp(az,np.arange(0,361,5),np.r_[h,h[0]])).astype(float))/a),100*(1-e(B[q.plant_id][(az/5).round().astype(int)%72,np.clip(el,0,45).astype(int)]*(el>0))/a)
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: r=list(ex.map(one,p[['plant_id','lat','lon','mount']].to_dict('records'),chunksize=20))
    f=pd.DataFrame(r,columns=['plant_id','hills','near']).set_index('plant_id'); f.to_parquet(R+'site/loss.parquet'); print(f.describe().round(2).T.to_string()); print((f>1).sum(),(f>3).sum()); print(f.join(p.set_index('plant_id')[['name','zone']]).sort_values('hills').tail(6)); print(f.join(p.set_index('plant_id')[['name','zone']]).sort_values('near').tail(6)); print(f.join(p.set_index('plant_id').zone).groupby('zone').median().round(2))
