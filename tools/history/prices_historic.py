"""Precios de la página histórica -> formato del proyecto. h_cmg.py <carpeta csv> <carpeta destino marginal_cost>
Regla: docs/HISTORY_PROTOCOL.md, 'Change to rule 2'."""
import sys,json,gzip,glob,os,pandas as pd,numpy as np
S=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,S)
import hist
from curtailment_cl.ingest import parse,fetch
src,dst=sys.argv[1:3]
cand=json.load(open(S+"/candidates.json"));api=json.load(open(S+"/official_names.json"))
P=[]
for f in sorted(glob.glob(src+"/*.csv")):
    m=os.path.basename(f)[:7];d=pd.read_csv(f,sep=";",encoding="utf-8-sig",usecols=["Barra","fecha","hora","costo_en_dolares"],dtype=str)
    d["usd"]=pd.to_numeric(d.costo_en_dolares.str.replace(".","",regex=False).str.replace(",",".",regex=False),errors="coerce");d["hora"]=d.hora.astype(int)
    d["fecha"]=d.fecha.str[:10];o=~d.fecha.str.startswith(m)
    if o.any():print(m,"fechas de otro mes descartadas",int(o.sum()))
    d=d[~o].dropna(subset=["usd"]);assert d.hora.between(1,25).all()
    n=d.fecha.nunique();D=pd.Period(m).days_in_month
    if n<D:print(m,"días",n,"de",D)
    P.append(d.assign(m=m)[["m","Barra","fecha","hora","usd"]])
P=pd.concat(P);dup=P.duplicated(["Barra","fecha","hora"],keep=False)
print("filas",len(P),"nombres",P.Barra.nunique(),"repetidas",int(dup.sum()));P["Barra"]=P.Barra.str.strip()
P=P.groupby(["m","Barra","fecha","hora"]).usd.mean().reset_index()
code={b:parse.BUSBARS.get(b,b) for b in cand};names={}
for b,l in cand.items():
    k=code[b];names.setdefault(k,[]);off=api.get(k,[])
    for x in [n for n in off if n!="nan"]+l:
        if x not in names[k]:names[k].append(x)
ok={};rep=[]
SER={x:g.set_index(["fecha","hora"]).usd for x,g in P[P.Barra.isin({x for L in names.values() for x in L})].groupby("Barra")}
for k,L in names.items():
    off=api.get(k,[])
    if not off or off[0]=="nan" or off[0] not in SER:rep.append((k,off[0] if off else "",0,None,None,None,"sin nombre oficial en la página"));continue
    ok[k]=[off[0]];ref=SER[off[0]];rep.append((k,off[0],len(ref),None,None,None,"OFICIAL"))
    for x in L:
        if x==off[0] or x not in SER:continue
        j=pd.concat([SER[x],ref],axis=1,keys=["p","a"]).dropna()
        if len(j)<300:rep.append((k,x,len(j),None,None,None,"sin horas en común"));continue
        e=(j.p-j.a).abs().median();z=[float(((j.p>u)==(j.a>u)).mean()) for u in(1,10)];g=e<=1 and min(z)>=.95
        rep.append((k,x,len(j),round(e,3),round(z[0],4),round(z[1],4),"ACEPTADA" if g else "rechazada"))
        if g:ok[k].append(x)
R=pd.DataFrame(rep,columns=["barra","nombre","horas","dif_mediana","lado_1","lado_10","resultado"])
R.to_csv(src+"/../cmg_validacion.csv",index=False);print(R.resultado.value_counts().to_dict());print(R[~R.resultado.isin(["OFICIAL"])].to_string())
print("barras con nombre aceptado",len(ok),"de",len(names),"; sin ninguno:",sorted(set(names)-set(ok)))
cov=[]
for k,L in ok.items():
    q=P[P.Barra.isin(L)].copy();q["r"]=q.Barra.map({x:i for i,x in enumerate(L)});q=q.sort_values("r").drop_duplicates(["fecha","hora"]).sort_values(["fecha","hora"])
    for m,x in q.groupby("m"):
        x=x[x.hora<=24];cov.append((k,m,len(x)))
        fetch._save(__import__("pathlib").Path(dst)/m/f"{k}.json.gz",gzip.compress(json.dumps([[f,int(h)-1,0,float(v)] for f,h,v in zip(x.fecha,x.hora,x.usd)]).encode()))
C=pd.DataFrame(cov,columns=["k","m","n"]);X=C.pivot(index="k",columns="m",values="n");f=X.notna().sum(axis=1);print("meses por barra <31:",f[f<31].to_dict());print("barras por mes",C.groupby("m").k.nunique().to_dict())
