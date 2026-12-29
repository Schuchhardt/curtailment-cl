import hist
from curtailment_cl.ingest import fetch
from concurrent.futures import ThreadPoolExecutor
B=sorted({*fetch.BUSBARS.values(),fetch.SOUTH_BUSBAR})
def one(b):
    try:fetch.marginal_cost(["2024-08","2024-09","2024-10","2024-11","2024-12","2025-01","2025-02","2025-03"],[b])
    except Exception as e:return b,repr(e)[:150]
with ThreadPoolExecutor(3) as ex:R=[x for x in ex.map(one,B) if x]
print("barras",len(B),"con problemas",len(R));[print(*x) for x in R]
