import hist,glob,os,shutil,sys
from pathlib import Path
from curtailment_cl.ingest import fetch
for f in sorted(glob.glob(sys.argv[1]+"/gen/*.csv")):
    m=os.path.basename(f)[:7];o=hist.c.RAW/f"generation_{m}.csv"
    if o.exists():continue
    t=o.with_suffix(".tmp");shutil.copy(f,t)
    try:fetch.keep_month(t,m);t.rename(o)
    except Exception as e:print(m,"ERROR",e)
print("meses",len(list(hist.c.RAW.glob("generation_*.csv"))))
