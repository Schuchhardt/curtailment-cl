# Trees (CHM v2, 1 m) and buildings (Overture; 4 m when no height is given) within 200 m outside the outline of each plant.
# Result: share of the plant shaded, by azimuth (72) and solar elevation (0..45 deg).
import sys,os,math,time,numpy as np,pandas as pd,shapely,rasterio
from rasterio.windows import from_bounds
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from concurrent.futures import ThreadPoolExecutor
R='work/'; part,parts=int(sys.argv[1]),int(sys.argv[2])
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES',GDAL_HTTP_MAX_RETRY='4',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif')
p=pd.read_parquet(R+'rel/plants.parquet'); o=pd.read_parquet(R+'site/power.parquet'); o=o[o['class']=='plant']
o['geom']=shapely.from_wkb(o.g.map(bytes)); o=o[o.geom.map(lambda g:g.geom_type.endswith('Polygon'))]
def ok(t):
    d=dict(t) if t is not None else {}; return d.get('plant:source','solar')=='solar' or 'solar' in d.get('plant:source','')
o=o[o.source_tags.map(ok)].reset_index(drop=True)
B=pd.read_parquet(R+'site/bld.parquet').sort_values('x0'); bx=B.x0.values
M=20037508.342789244; RES=2.0; NEAR=200; EL=np.arange(0,46)
def merc(lon,lat): return np.asarray(lon)*M/180,np.log(np.tan(np.pi/4+np.radians(lat)/2))*6378137.0
def qk(lon,lat,z=10):
    n=2**z; x=int((lon+180)/360*n); y=int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n); return ''.join(str(((x>>i)&1)+2*((y>>i)&1)) for i in range(z-1,-1,-1))
def outline(q):
    pt=shapely.Point(q.lon,q.lat); k=math.cos(math.radians(q.lat)); d=np.array([g.distance(pt) for g in o.geom])*111320; j=int(d.argmin()); g=o.geom[j]
    ha=g.area*111320**2*k/1e4; r=ha/q.net_capacity_mw
    if d[j]<=150 and .7<=r<=8: return g,'outline',ha
    s=math.sqrt(max(q.net_capacity_mw,.5)*2.2*1e4)/2/111320; return shapely.box(q.lon-s/k,q.lat-s,q.lon+s/k,q.lat+s),'square',ha
def one(q):
    g,kind,ha=outline(q); k=math.cos(math.radians(q.lat)); G=shapely.transform(g,lambda c:np.c_[merc(c[:,0],c[:,1])]); x0,y0,x1,y1=G.bounds; m=NEAR/k
    x0,y0,x1,y1=x0-m,y0-m,x1+m,y1+m; res=RES/k; big=max(x1-x0,y1-y0)/res
    if big>4000: res*=big/4000
    W,H=int((x1-x0)/res),int((y1-y0)/res); T=from_origin(x0,y1,res,res); Z=np.zeros((H,W),'float32'); miss=0
    c=[(q.lon,q.lat)]+list(zip(*shapely.box(*g.buffer(NEAR/111320/k).bounds).exterior.xy)); 
    for t in {qk(a,b) for a,b in c}:
        try:
            with rasterio.open(f'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/{t}.tif') as s:
                b=s.bounds; a=(max(x0,b.left),max(y0,b.bottom),min(x1,b.right),min(y1,b.top))
                if a[0]>=a[2] or a[1]>=a[3]: continue
                w,h=max(1,round((a[2]-a[0])/res)),max(1,round((a[3]-a[1])/res)); z=s.read(1,window=from_bounds(*a,s.transform),out_shape=(h,w),masked=True).filled(0).astype('float32')
                if (s.nodata is None) and s.dtypes[0]=='uint8': z[z==255]=0
                i,j=int((y1-a[3])/res),int((a[0]-x0)/res); h,w=min(h,H-i),min(w,W-j); Z[i:i+h,j:j+w]=z[:h,:w]
        except Exception as e: miss=1; err=str(e)[:50]
    tree=Z.copy()
    lo,hi=np.searchsorted(bx,g.bounds[0]-.01),np.searchsorted(bx,g.bounds[2]+.004); b=B.iloc[lo:hi]; b=b[(b.y1>g.bounds[1]-.004)&(b.y0<g.bounds[3]+.004)&(b.x1-b.x0<.004)]
    X0,Y0=merc(b.x0.values,b.y0.values); X1,Y1=merc(b.x1.values,b.y1.values); hb=b.height.fillna(4).values; bm=np.zeros_like(Z); nb=0
    for a in range(len(b)):
        i0,i1=int((y1-Y1[a])/res),int((y1-Y0[a])/res)+1; j0,j1=int((X0[a]-x0)/res),int((X1[a]-x0)/res)+1
        if i1>0 and j1>0 and i0<H and j0<W: bm[max(i0,0):i1,max(j0,0):j1]=hb[a]; nb+=1
    out=geometry_mask([G],(H,W),T,all_touched=True)   # True outside the plant
    tree[~out]=0; bm[~out]=0; tree[tree<2.5]=0
    ii,jj=np.nonzero(~out); n=min(300,len(ii)); rng=np.random.default_rng(0); s=rng.choice(len(ii),n,replace=False); si,sj=ii[s],jj[s]
    d=np.arange(2,NEAR/RES+1)*RES*(1 if big<=4000 else big/4000); d=d[d<=NEAR]; A=np.radians(np.arange(0,360,5)); res_m=res*k
    def shade(z):
        r=np.zeros((72,46),'float32')
        for a in range(72):
            I=(si[:,None]-d*np.cos(A[a])/res_m).round().astype(int); J=(sj[:,None]+d*np.sin(A[a])/res_m).round().astype(int); q_=(I>=0)&(I<H)&(J>=0)&(J<W)
            v=np.where(q_,z[I.clip(0,H-1),J.clip(0,W-1)],0); e=np.degrees(np.arctan2(v-1.5,d)).max(1); r[a]=(e[:,None]>EL).mean(0)
        return r
    ts,bs=shade(tree),shade(np.maximum(tree,bm)); ring=out
    return dict(plant_id=q.plant_id,kind=kind,ha=round(ha,1),miss=miss,tree_share=float((tree[ring]>=2.5).mean()),tree_p95=float(np.percentile(tree[ring],95)),buildings=nb),ts,bs
t=time.time(); rows=list(p.itertuples())[part::parts]
with ThreadPoolExecutor(6) as ex: r=list(ex.map(one,rows))
pd.DataFrame([x[0] for x in r]).to_parquet(f'{R}site/near_{part}.parquet'); np.savez_compressed(f'{R}site/near_{part}.npz',id=[x[0]['plant_id'] for x in r],tree=np.stack([x[1] for x in r]),both=np.stack([x[2] for x in r])); print(part,len(r),round(time.time()-t))
