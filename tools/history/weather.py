import hist
from curtailment_cl.ingest import fetch,parse
c=parse.solar_plants();W=sorted({parse.weather_cell(*parse.irradiance_cell(a,b)) for a,b in zip(c.lat,c.lon)})
for y in("2022","2023","2024","2025"):
    fetch.weather(W,[m for m in hist.MONTHS if m[:4]==y]);print("clima",y,len(W),flush=True)
