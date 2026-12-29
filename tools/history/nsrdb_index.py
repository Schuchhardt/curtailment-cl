"""Ubicación de los bloques leyendo el árbol B (v1) del archivo; lecturas con reintento. Uso: ns_index.py DIR"""
import struct,sys,time,json,fsspec,h5py,urllib.request,numpy as np
from concurrent.futures import ThreadPoolExecutor
U="https://nrel-pds-nsrdb.s3.amazonaws.com/GOES/full_disc/v4.0.0/nsrdb_full_disc_irradiance_%d.h5"
def rng(u,a,n,tries=10):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u,headers={"Range":f"bytes={a}-{a+n-1}"}),timeout=60) as r:
                b=r.read()
                if len(b)==n:return b
        except Exception:
            if k==tries-1:raise
        time.sleep(min(30,2**k))
    raise IOError("lectura corta")
def node(u,a):
    b=rng(u,a,24+65*40);assert b[:4]==b"TREE" and b[4]==1,(a,b[:8]);n=struct.unpack_from("<H",b,6)[0]
    if 24+n*40+32>len(b):b=rng(u,a,24+n*40+32)
    K=[struct.unpack_from("<IIQQQ",b,24+i*40) for i in range(n+1)];C=[struct.unpack_from("<Q",b,24+i*40+32)[0] for i in range(n)];return b[5],K,C
def index(u,h,v,want,ex):
    a=h.id.links.get_info(v.encode()).u;b=rng(u,a,4096);p=-1
    while True:
        p=b.index(b"\x03\x02\x03",p+1)
        if struct.unpack_from("<III",b,p+11)==(2000,500,2):break
    todo={struct.unpack_from("<Q",b,p+3)[0]:sorted(want)};out={}
    while todo:
        nx={}
        for (lv,K,C),(ad,W) in zip(ex.map(lambda x:node(u,x),todo),todo.items()):
            ks=[(k[2],k[3]) for k in K]
            import bisect
            for w in W:
                i=bisect.bisect_right(ks,w,hi=len(C))-1
                if lv:nx.setdefault(C[i],[]).append(w)
                else:
                    assert ks[i]==w and K[i][1]==0,(w,ks[i]);out[w]=(C[i],K[i][0])
        todo=nx
    return out
if __name__=="__main__":
    T=time.time();u=U%2025;h=h5py.File(fsspec.filesystem("http").open(u,block_size=2**16,cache_type="blockcache"),"r")
    with ThreadPoolExecutor(16) as ex:
        ix=index(u,h,"ghi",[(t*2000,c*500) for t in range(6,27) for c in(9000,9001,12000)],ex)
    print(len(ix),"bloques en",round(time.time()-T,1),"s",list(ix.items())[:2],flush=True)
    a,n=ix[(12000,4500000)];x=np.frombuffer(rng(u,a,n),"<u2").reshape(2000,500)
    y=h["ghi"][12000:14000,4500000:4500500];print("igual a la lectura normal:",(x==y).all(),x.max(),round(time.time()-T,1))
