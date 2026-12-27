"""Download raw inputs into data/raw. Every file is cached: delete it to download it again."""
import calendar
import gzip
import json
import re
import subprocess
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from ..config import RAW, REGIONS, ROOT
from .cen import CenClient

MONTH_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre",
            "Noviembre", "Diciembre"]
REGISTRY_PAGE = ("https://www.coordinador.cl/operacion/documentos/reducciones-de-generacion-renovable/"
                 "reducciones-erv-{year}/")
# Busbar as named by the day-ahead programme -> 17-character code of the marginal cost service
BUSBARS = {
    "Cardones110": "CARDONES______110", "Cardones220": "CARDONES______220", "DAlmagro110": "D.ALMAGRO_____110",
    "DAlmagro220": "D.ALMAGRO_____220", "Salar220": "SALAR_________220", "Crucero220": "CRUCERO_______220",
    "Andes220": "ANDES_SNG_____220", "Francisco220": "SAN_FRANCISCO_220", "MariaElena220": "M.ELENA_______220",
    "Esmeralda110": "ESMERALDA_____110", "CPinto220": "C.PINTO_______220", "Maitencillo110": "MAITENCILLO___110",
    "Maitencillo220": "MAITENCILLO___220", "Calama220": "CALAMA________220", "Ohiggins220_BP1": "OHIGGINS______220",
    "Cumbres500": "CUMBRES_______500", "Miraje220": "MIRAJE________220", "DonHector220": "DON_HECTOR____220",
    "Cachiyuyal220": "CACHIYUYAL____220", "Lagunas220": "LAGUNAS_______220", "Capricornio110": "CAPRICORNIO___110",
    "ElCobre220": "ELCOBRE_______220", "Nogales220": "NOGALES_______220", "Angamos220": "ANGAMOS_______220",
    "Bolero033": "BOLERO________220",
}


def _get(url, tries=6):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=100) as r:
                return r.read()
        except Exception:
            if k + 1 == tries:
                raise
            time.sleep(10)


def _save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.rename(path)


def plants():
    """Public plant catalogue (Infotecnica)."""
    f = RAW / "plants.json"
    if not f.exists():
        _save(f, _get("https://api-infotecnica.coordinador.cl/v1/centrales/extended/"))


def generation(month):
    """Real generation, all plants, one month, from the public page. The page only offers years it lists."""
    f = RAW / f"generation_{month}.csv"
    if not f.exists():
        year, m = month.split("-")
        f.parent.mkdir(parents=True, exist_ok=True)
        tmp = f.with_suffix(".tmp")
        subprocess.run(["node", str(ROOT / "tools" / "download_generation.js"), year, MONTH_ES[int(m) - 1][:3].lower(),
                        str(tmp)], check=True, timeout=150)
        keep_year(tmp, year)
        tmp.rename(f)


def keep_year(path, year):
    """The page can add years to the selection instead of replacing them, so other years are dropped here."""
    lines = path.read_text(encoding="utf-8-sig").splitlines(keepends=True)
    rows = [x for x in lines[1:] if x.startswith(year + ";")]
    if not rows:
        path.unlink()
        raise RuntimeError(f"the portal returned no rows for {year}")
    path.write_text(lines[0] + "".join(rows), encoding="utf-8")


def registry(month):
    """Official curtailment registry workbook. File names are irregular, so the link is read from the page."""
    f = RAW / f"registry_{month}.xlsx"
    if not f.exists():
        year, m = month.split("-")
        html = _get(REGISTRY_PAGE.format(year=year)).decode("utf8", "replace")
        links = [x for x in re.findall(r'href="([^"]+\.xlsx)"', html) if f"_{MONTH_ES[int(m) - 1]}-{year[2:]}" in x]
        if not links:
            raise RuntimeError(f"no registry workbook listed for {month}")
        _save(f, _get(links[-1]))


def irradiance(cells, month):
    """Hourly satellite irradiance (Open-Meteo), hour-ending means, UTC. Six cells per request."""
    y, m = map(int, month.split("-"))
    end = f"{y + (m == 12)}-{m % 12 + 1:02d}-01"
    for i in range(0, len(cells), 6):
        chunk = cells[i:i + 6]
        files = [RAW / "irradiance" / month / f"{a:.2f}_{b:.2f}.json" for a, b in chunk]
        if all(f.exists() for f in files):
            continue
        q = {"latitude": ",".join(f"{a:.2f}" for a, _ in chunk), "longitude": ",".join(f"{b:.2f}" for _, b in chunk),
             "timezone": "UTC", "models": "satellite_radiation_seamless", "start_date": f"{month}-01", "end_date": end,
             "hourly": "shortwave_radiation,direct_normal_irradiance,diffuse_radiation"}
        d = json.loads(_get("https://satellite-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(q, safe=",")))
        for f, x in zip(files, d if isinstance(d, list) else [d]):
            _save(f, json.dumps(x["hourly"]).encode())


def weather(cells, month):
    """Hourly temperature and wind (NASA POWER), UTC, stamped at the START of the hour."""
    y, m = map(int, month.split("-"))
    end = f"{y + (m == 12)}{m % 12 + 1:02d}01"

    def one(c):
        f = RAW / "weather" / month / f"{c[0]:.2f}_{c[1]:.3f}.json"
        if not f.exists():
            u = (f"https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=T2M,WS10M&community=RE&latitude={c[0]}"
                 f"&longitude={c[1]}&start={month.replace('-', '')}01&end={end}&format=JSON&time-standard=UTC")
            _save(f, json.dumps(json.loads(_get(u))["properties"]["parameter"]).encode())
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(one, cells))


def marginal_cost(month, busbars, client=None):
    y, m = map(int, month.split("-"))
    todo = [b for b in busbars if not (RAW / "marginal_cost" / month / f"{b}.json.gz").exists()]
    if not todo:
        return
    client = client or CenClient()
    end = f"{month}-{calendar.monthrange(y, m)[1]}"

    def one(b):
        rows = client.marginal_cost(b, f"{month}-01", end)
        if len({r["fecha"] for r in rows}) < calendar.monthrange(y, m)[1]:
            raise RuntimeError(f"{b}: {month} is not fully published yet")
        slim = [(r["fecha"], r["hra"], r["min"], r["cmg_usd_mwh_"]) for r in rows]
        _save(RAW / "marginal_cost" / month / f"{b}.json.gz", gzip.compress(json.dumps(slim).encode()))
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(one, todo))


def forecast(month, client=None):
    """Day-ahead availability of every solar plant. About 7 requests a day."""
    y, m = map(int, month.split("-"))
    for d in range(1, calendar.monthrange(y, m)[1] + 1):
        day = f"{month}-{d:02d}"
        f = RAW / "forecast" / f"{day}.json.gz"
        if f.exists():
            continue
        client = client or CenClient()
        rows = [(r["id_central"], r["llave_gen"], r["configuracion"], r["barra"], r["fecha_hora"],
                 r["capacidad_disponible_mw"], r["gen_programada_mw"])
                for r in client.day_ahead(day) if r["subtipo_tecnologia"] == "Solar"]
        if len({r[4] for r in rows}) < 17:
            raise RuntimeError(f"day-ahead programme of {day} is incomplete")
        _save(f, gzip.compress(json.dumps(rows).encode()))


def everything(month, with_forecast=True):
    from .parse import irradiance_cell, northern_plants, weather_cell
    plants()
    cat = northern_plants(REGIONS)
    cells = sorted({irradiance_cell(a, b) for a, b in zip(cat.lat, cat.lon)})
    generation(month)
    registry(month)
    irradiance(cells, month)
    weather(sorted({weather_cell(*c) for c in cells}), month)
    marginal_cost(month, sorted(set(BUSBARS.values())))
    if with_forecast:
        forecast(month)
