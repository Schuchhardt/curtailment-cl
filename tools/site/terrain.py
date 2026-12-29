# Terrain horizon (0..40 km, 72 azimuths) of each plant from Copernicus GLO-30. Curvature with refraction.
import rasterio,numpy as np,pandas as pd,math,os
from concurrent.futures import ThreadPoolExecutor
from collections import OrderedDict
R='work/'; os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',GDAL_HTTP_MAX_RETRY='4',AWS_NO_SIGN_REQUEST='YES',GDAL_CACHEMAX='256')
p=pd.read_parquet(R+'rel/plants.parquet')
dist=np.unique(np.r_[np.arange(300,3000,60),np.arange(3000,12000,150),np.arange(12000,40001,400)]); az=np.arange(0,360,5)
def tile(la,lo): 
    n=f"Copernicus_DSM_COG_10_S{-la:02d}_00_W{-lo:03d}_00_DEM"; return f"https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif"
need={}
P=[]
for q in p.itertuples():
    a=np.radians(az)[:,None]; la=q.lat+dist*np.cos(a)/111320; lo=q.lon+dist*np.sin(a)/(111320*math.cos(math.radians(q.lat)))
    P.append((np.r_[q.lat,la.ravel()],np.r_[q.lon,lo.ravel()]))
LA=np.stack([x[0] for x in P]); LO=np.stack([x[1] for x in P]); K=np.floor(LA).astype(int)*1000+np.floor(LO).astype(int)
Z=np.zeros(LA.shape,'float32'); keys=np.unique(K); print(len(keys),'tiles')
def one(k):
    lo=((k+500)%1000)-500; la=(k-lo)//1000; m=K==k
    try:
        with rasterio.open(tile(la,lo)) as s:
            # overview level 1 (60 m) is enough for hills; the median of cells near the plant is refined below
            z=s.read(1,out_shape=(1800,1800))
        r=np.clip(((la+1-LA[m])*1800).astype(int),0,1799); c=np.clip(((LO[m]-lo)*1800).astype(int),0,1799); Z[m]=z[r,c]; return None
    except Exception as e: return (la,lo,str(e)[:60])
with ThreadPoolExecutor(10) as ex: bad=[x for x in ex.map(one,keys) if x]
print('missing',bad)
z0=Z[:,0]; H=Z[:,1:].reshape(len(p),len(az),len(dist)); drop=dist**2*(1-0.13)/(2*6371000)
h=np.degrees(np.arctan2(H-z0[:,None,None]-2-drop,dist)).max(2).clip(0)
f=pd.DataFrame(h.round(2),index=p.plant_id,columns=[str(x) for x in az]); f.to_parquet(R+'site/horizon.parquet'); 
e=f[[str(x) for x in range(60,125,5)]].max(axis=1); w=f[[str(x) for x in range(240,305,5)]].max(axis=1)
print(pd.DataFrame({'east':e,'west':w}).describe().round(1).to_string()); print((np.maximum(e,w)>5).sum(),(np.maximum(e,w)>10).sum())
