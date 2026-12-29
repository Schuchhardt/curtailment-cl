import hist,sys,re
from curtailment_cl.ingest import fetch,parse
from curtailment_cl.config import RAW
S=sys.argv[1];best={}
for y in(2022,2023,2024):
    for u in open(f"{S}/reg{y}.txt").read().split():
        n=u.split("/")[-1];m=next(i for i,x in enumerate(fetch.MONTH_ES,1) if f"_{x}-" in n);v=int((re.search(r"(?:_v|publicar[_-])(\d)",n) or [0,0])[1])
        k=f"{y}-{m:02d}";best[k]=max(best.get(k,(-1,"")),(v,u))
for k,(v,u) in sorted(best.items()):
    f=hist.c.RAW/f"registry_{k}.xlsx"
    if not f.exists():fetch._save(f,fetch._get(u))
for k in("2025-01","2025-02","2025-03"):fetch.registry(k)
for k in hist.MONTHS:
    try:r=parse.read_registry(hist.c.RAW/f"registry_{k}.xlsx");D={d for x in r.values() for d in x};print(k,"v",best.get(k,("web",))[0],len(r),"plantas",len(D),"días, ajenos",len([d for d in D if d[:7]!=k]),round(sum(sum(map(sum,x.values())) for x in r.values())/1e3,1),"GWh",flush=True)
    except Exception as e:print(k,"ERROR",repr(e)[:200],flush=True)
