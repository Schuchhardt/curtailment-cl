import hist,sys;pass
from nsrdb_index import *
from curtailment_cl.ingest import parse,fetch
import pandas as pd
S=sys.argv[1];Y=int(sys.argv[2]);u=U%Y;T=time.time();c=parse.solar_plants();D=f"{S}/hs{Y}";__import__("os").makedirs(D,exist_ok=True)
C=sorted({parse.irradiance_cell(a,b) for a,b in zip(c.lat,c.lon)})
for k in range(8):
    try:h=h5py.File(fsspec.filesystem("http").open(u,block_size=2**16,cache_type="blockcache"),"r");break
    except Exception as e:time.sleep(10)
nt=h["ghi"].shape[0];last=27 if Y<2025 else 7;print(Y,h["ghi"].shape,h["ghi"].chunks,h["ghi"].dtype,h["time_index"][0],h["time_index"][nt-1],flush=True)
with ThreadPoolExecutor(12) as ex:
    o=np.load(S+"/coords.npy")
    w=np.flatnonzero((o[:,0]>-45)&(o[:,0]<-17)&(o[:,1]>-76)&(o[:,1]<-66));x=o[w];J={}
    for a,b in C:
        q=(x[:,0]-a)**2+((x[:,1]-b)*np.cos(np.radians(a)))**2;J[a,b]=int(w[q.argmin()]);assert q.min()**.5<.03,(a,b)
    for j in list(J.values())[::25]:
        r=h["meta"][j];assert abs(float(r["latitude"])-o[j,0])<1e-3 and abs(float(r["longitude"])-o[j,1])<1e-3,(Y,j,r,o[j])
    print(Y,"misma grilla en",len(list(J.values())[::25]),"puntos",round(time.time()-T),"s",flush=True)
    cc=sorted({j//500 for j in J.values()});cols={k:sorted({j%500 for j in J.values() if j//500==k}) for k in cc};jobs=[]
    for v in("ghi","dni","dhi"):
        for q,(a,n) in index(u,h,v,[(t*2000,k*500) for t in range(last) for k in cc],ex).items():assert n==2000000;jobs.append((v,*q,a,n))
    print(Y,len(jobs),"bloques",round(time.time()-T),"s",flush=True)
    def get(z):
        v,t,k,a,n=z;f=f"{D}/{v}_{t}_{k}.npy"
        if not __import__("os").path.exists(f):
            r=np.frombuffer(rng(u,a,n),"<u2").reshape(2000,500)[:,cols[k//500]];np.save(f+".t.npy",r);__import__("os").replace(f+".t.npy",f)
    for i,_ in enumerate(ex.map(get,jobs)):
        if i%1500==0:print(Y,i,round(time.time()-T),"s",flush=True)
np.savez(f"{S}/hs{Y}.npz",cells=np.array(C),nt=nt,**{f"{v}_{i}":np.concatenate([np.load(f"{D}/{v}_{t*2000}_{j//500*500}.npy")[:,cols[j//500].index(j%500)] for t in range(last)])[:nt] for v in("ghi","dni","dhi") for i,j in enumerate(J.values())})
print(Y,"listo",round(time.time()-T),"s",flush=True)
