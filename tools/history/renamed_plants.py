import hist,glob,sys,os
from curtailment_cl.ingest import parse
from curtailment_cl.config import RAW
import numpy as np
from concurrent.futures import ProcessPoolExecutor
if __name__=="__main__":
    F=sorted(glob.glob(str(RAW/"generation_20*.csv")))
    with ProcessPoolExecutor(6) as ex:G=list(ex.map(parse.read_generation,F))
    A={}
    for g in G:
        for n,v in g.items():A.setdefault(n,{}).update(v)
    B={}
    for n in A:B.setdefault(parse.key(n),[]).append(n)
    P=parse.solar_plants();prog=parse.programme_names();O=parse.OVERRIDES["generation_name"];no=[]
    for p in P.itertuples():
        l,c,_=prog.get(p.plant_id,("","",None));fx=O.get(str(p.plant_id))
        s=[fx] if fx else sorted({n for k in (parse.key(p.name),parse.key(l),parse.key(c)) for n in B.get(k,[])})
        if len(s)>1:
            print(p.plant_id,p.name,p.net_capacity_mw)
            for n in s:
                v=A[n];a=np.array([v[d] for d in sorted(v)],float);on=[d for d in sorted(v) if sum(v[d])>0];print("    ",repr(n),"días",len(v),min(v),max(v),"| con energía",len(on),on[:1],on[-1:],"max",round(a.max(),1),"GWh",round(a.sum()/1e3,1))
            x,y=[{d for d in A[n] if sum(A[n][d])>0} for n in s[:2]];print("     días con energía en ambas",len(x&y))
        elif not s or s[0] not in A:no.append(p.name)
    print("series",len(A),"plantas sin serie",len(no),"de",len(P))
