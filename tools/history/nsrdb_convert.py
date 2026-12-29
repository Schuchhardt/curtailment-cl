"""Series NSRDB -> formato del proyecto (medias horarias que terminan en la hora)."""
import hist,sys,json,numpy as np,pandas as pd,os
from curtailment_cl.ingest import fetch
S=sys.argv[1];Z=[np.load(f"{S}/hs{y}.npz") for y in(2022,2023,2024,2025)];C=Z[0]["cells"];K=dict(zip(("ghi","dni","dhi"),("shortwave_radiation","direct_normal_irradiance","diffuse_radiation")))
t=pd.date_range("2022-01-01",periods=sum(int(z["nt"]) if i<3 else 14000 for i,z in enumerate(Z)),freq="10min")
D={v:np.column_stack([np.concatenate([z[f"{v}_{i}"][:14000] if j==3 else z[f"{v}_{i}"] for j,z in enumerate(Z)]) for i in range(len(C))]).astype("f4") for v in K}
assert all((z["cells"]==C).all() for z in Z) and len(t)==len(D["ghi"])
print(len(t),t[-1],"vacíos",{v:int((D[v]>=1500).sum()) for v in D},"ceros a mediodía",round(float((D["ghi"][(t.hour==16)]==0).mean()),5))
q={}
for v,x in D.items():
    s=(x[6::6]*.5+x[:-6:6][:len(x[6::6])]*.5+sum(x[k::6][:len(x[6::6])] for k in range(1,6)))/6;q[v]=s
h=t[6::6]
for m in hist.MONTHS:
    a=pd.Timestamp(m+"-01");k=(h>=a)&(h<a+pd.DateOffset(months=1)+pd.Timedelta(days=1));T=[x.strftime("%Y-%m-%dT%H:%M") for x in h[k]]
    for i,(la,lo) in enumerate(C):
        fetch._save(hist.c.RAW/"irradiance"/m/f"{la:.2f}_{lo:.2f}.json",json.dumps({"time":T,**{K[v]:[round(float(y),1) for y in q[v][k,i]] for v in K}}).encode())
print("escrito",len(C),"celdas")
