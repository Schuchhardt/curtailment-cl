"""Download raw inputs into data/raw. Every file is cached: delete it to download it again."""
import calendar
import csv
import gzip
import io
import json
import re
import subprocess
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

from ..config import NOTICE_MONTHS, RAW, ROOT, SOUTH_BUSBAR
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
    "AJahuel110": "A.JAHUEL______110", "AJahuel220": "A.JAHUEL______220", "AMelipilla220": "A.MELIP_______220",
    "ASanta110": "A.SANTA_______110", "ASanta220": "A.SANTA_______220", "Arica066": "ARICA_________066",
    "Batuco110": "BATUCO________110", "Buin110": "BUIN__________110", "CNavia110": "C.NAVIA_______110",
    "Charrua066": "CHARRUA_______066", "Charrua154": "CHARRUA_______154", "Charrua220": "CHARRUA_______220",
    "Chena110": "C.CHENA_______110", "Chillan154": "CHILLAN_______154", "Cholguan066": "CHOLGUAN______066",
    "Cholguan220": "CHOLGUAN______220", "Colbun220": "COLBUN________220", "Condores220": "CONDORES______220",
    "Constitucion066": "CONSTIT.______066", "DonaCarmen220": "DONA_CARMEN___220", "Duqueco220": "DUQUECO_______220",
    "ElPenon110": "E.PENON_______110", "ElSalto110": "EL_SALTO______110", "Florida110": "FLORIDA_______110",
    "Itahue154": "ITAHUE________154", "LPalmas220": "L.PALMAS______220", "LVegas110": "L.VEGAS_______110",
    "LVilos220": "L.VILOS_______220", "LaNegra110": "NEGRA_________110", "Linares154": "LINARES_______154",
    "LoAguirre220": "LO_AGUIRRE____220", "Malloa154": "MALLOA________154", "Mapal154": "MAPAL_________154",
    "Maule154": "MAULE_________154", "Miraflores110": "MIRAFLORES____110", "Mulchen220": "MULCHEN_______220",
    "PAlmonte110": "P.ALMONTE_____110", "PAzucar110": "P.AZUCAR______110", "PCortes154": "P.CORTES1_____154",
    "PPeuco110": "PPEUCO________110", "Paine154": "PAINE_________154", "Parral154": "PARRAL________154",
    "Pichirropulli220": "N.PICHIRROPUL_220", "Polpaico220": "POLPAICO______220", "Quillota110": "QUILLOTA______110",
    "Quillota220": "QUILLOTA______220", "Quintero220": "QUINTERO______220", "Rancagua154": "RANCAGUA______154",
    "Rapel220": "RAPEL_________220", "Renca110": "RENCA_________110", "SCristobal110": "SAN_CRISTOBAL_110",
    "SFcoMost066": "S.F.MOSTAZAL__066", "SJavier066": "S.JAVIER______066", "SVicente154": "S.VICENTE_____154",
    "SantaMarta220": "TAP_STA_MARTA_220", "Talca066": "TALCA1________066", "Tamaya110": "CD.TAMAYA_____110",
    "Teno154": "TENO__________154", "Tilcoco154": "TILCOCO1______154", "Tinguiririca154": "TINGUIRIRICA__154",
    "Torquemada110": "TORQUEMADA____110",
}

# Large busbars without a solar plant of this project: only the siting profiles use them
SITING_ONLY = (
    "ANCOA_________500", "ATACAMA_______220", "CAPRICORNIO___220", "CHARRUA_______500", "DOMEYKO_______220", "EL_SALTO______110",
    "ENCUENTRO_____220", "ESCONDIDA_____220", "KIMAL_________500", "L.CHANGOS_____500", "LO_AGUIRRE____500", "MEJILLONES____220",
    "N.CARDONES____500", "N.MAITENCILLO_500", "N.P.AZUCAR____500", "P.ALMONTE_____220", "P.AZUCAR______220", "P.MONTT_______220",
    "TEMUCO________220",
)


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
                        str(tmp)], check=True, timeout=480)
        keep_month(tmp, month)
        tmp.rename(f)


def keep_month(path, month):
    """The page can add to the selection instead of replacing it, and can answer before the month is complete. Other months are
    dropped, and a month with missing days is refused, because the file is cached."""
    head, *lines = path.read_text(encoding="utf-8-sig").splitlines(keepends=True)
    column = head.rstrip("\r\n").split(";").index("Fecha")
    rows = [x for x in lines if x.split(";")[column].startswith(month)]
    found = {x.split(";")[column][:10] for x in rows}
    missing = [str(d.date()) for d in pd.date_range(f"{month}-01", periods=pd.Period(month).days_in_month) if str(d.date()) not in found]
    if missing:
        path.unlink()
        raise RuntimeError(f"the portal returned {month} without {len(missing)} days, the first {missing[0]}")
    path.write_text(head + "".join(rows), encoding="utf-8")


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


def _month_after(month):
    return str(pd.Period(month) + 1)


def _split(series, months, stamp):
    """{month: series} of a long hourly answer. Each month also keeps the first day of the next one, because local days end
    after midnight UTC. `stamp` turns a time into the text YYYY-MM-DD."""
    for m in months:
        keep = [i for i, t in enumerate(series["time"]) if stamp(t)[:7] == m or stamp(t) == f"{_month_after(m)}-01"]
        yield m, {k: [v[i] for i in keep] for k, v in series.items()}


def _todo(folder, name, months):
    return [m for m in months if not (RAW / folder / m / name).exists()]


class Quota:
    """Keeps the units spent under Open-Meteo's free limits (600 a minute, 5,000 an hour), with a margin."""
    limits = ((60, 480), (3600, 4700))

    def __init__(self):
        self.spent = []

    def wait(self, units):
        while True:
            now = time.time()
            self.spent = [(t, u) for t, u in self.spent if now - t < 3600]
            late = [span for span, top in self.limits if sum(u for t, u in self.spent if now - t < span) + units > top]
            if not late:
                self.spent.append((now, units))
                return
            time.sleep(2)


def irradiance(cells, months):
    """Hourly satellite irradiance (Open-Meteo), hour-ending means, UTC. One request per cell for all its missing months: that costs
    less of the free quota than one request a month: about 0.67 units each."""
    quota = Quota()
    for a, b in cells:
        name = f"{a:.2f}_{b:.2f}.json"
        todo = _todo("irradiance", name, months)
        if not todo:
            continue
        q = {"latitude": f"{a:.2f}", "longitude": f"{b:.2f}", "timezone": "UTC", "models": "satellite_radiation_seamless",
             "start_date": f"{todo[0]}-01", "end_date": f"{_month_after(todo[-1])}-01",
             "hourly": "shortwave_radiation,direct_normal_irradiance,diffuse_radiation"}
        quota.wait(0.67 * len(todo) + 0.5)
        d = json.loads(_get("https://satellite-api.open-meteo.com/v1/archive?" + urllib.parse.urlencode(q)))["hourly"]
        for m, x in _split(d, todo, lambda t: t[:10]):
            _save(RAW / "irradiance" / m / name, json.dumps(x).encode())


def weather(cells, months):
    """Hourly temperature and wind (NASA POWER), UTC, stamped at the START of the hour."""
    def one(c):
        name = f"{c[0]:.2f}_{c[1]:.3f}.json"
        todo = _todo("weather", name, months)
        if todo:
            u = (f"https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=T2M,WS10M&community=RE&latitude={c[0]}"
                 f"&longitude={c[1]}&start={todo[0].replace('-', '')}01&end={_month_after(todo[-1]).replace('-', '')}01&format=JSON&time-standard=UTC")
            d = json.loads(_get(u))["properties"]["parameter"]
            times = sorted(d["T2M"])
            flat = {"time": times, **{k: [v[t] for t in times] for k, v in d.items()}}
            for m, x in _split(flat, todo, lambda t: f"{t[:4]}-{t[4:6]}-{t[6:8]}"):
                _save(RAW / "weather" / m / name, json.dumps({k: dict(zip(x["time"], v)) for k, v in x.items() if k != "time"}).encode())
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(one, cells))


def marginal_cost(months, busbars, client=None):
    """15-minute prices. Up to six missing months of a busbar per request: the service takes about as long for one month."""
    client = client or CenClient()
    jobs = []
    for b in busbars:
        todo = _todo("marginal_cost", f"{b}.json.gz", months)
        jobs += [(b, todo[i:i + 6]) for i in range(0, len(todo), 6)]

    def one(job):
        b, todo = job
        rows = client.marginal_cost(b, f"{todo[0]}-01", str(pd.Period(todo[-1]).end_time.date()))
        for m in todo:
            slim = [(r["fecha"], r["hra"], r["min"], r["cmg_usd_mwh_"]) for r in rows if r["fecha"].startswith(m)]
            if len({r[0] for r in slim}) < pd.Period(m).days_in_month:
                raise RuntimeError(f"{b}: {m} is not fully published yet")
            _save(RAW / "marginal_cost" / m / f"{b}.json.gz", gzip.compress(json.dumps(slim).encode()))
    with ThreadPoolExecutor(3) as pool:
        waiting = [pool.submit(one, j) for j in jobs]
    failed = [e for e in (w.exception() for w in waiting) if e]      # every busbar had its turn: what came is on disk
    if failed:
        raise RuntimeError(f"{len(failed)} of {len(jobs)} price requests failed, the first with: {failed[0]}")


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


ORDER_FIELDS = ("id_instruccion", "fecha", "hora", "central", "configuracion", "despacho", "estado", "estado_operativo", "consigna",
                "instruccion_cmg", "motivo", "zona_desaclope")


def orders(month, client=None):
    """Dispatch instructions to every plant, with their reason. One or two requests a day."""
    y, m = map(int, month.split("-"))
    days = [f"{month}-{d:02d}" for d in range(1, calendar.monthrange(y, m)[1] + 1)]
    todo = [d for d in days if not (RAW / "instructions" / month / f"{d}.csv.gz").exists()]
    if not todo:
        return
    client = client or CenClient()

    def one(day):
        rows = client.rows("instrucciones-operacionales-cmg/v4/findByDate", first=1, size=5000, startDate=day, endDate=day)
        unique = {r["id_instruccion"]: [r.get(k) for k in ORDER_FIELDS] for r in rows}   # paging can repeat rows
        if not unique:
            raise RuntimeError(f"no dispatch instructions for {day}: not published yet?")
        text = io.StringIO()
        w = csv.writer(text)
        w.writerow(ORDER_FIELDS)
        w.writerows(unique.values())
        _save(RAW / "instructions" / month / f"{day}.csv.gz", gzip.compress(text.getvalue().encode()))
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(one, todo))


# Only these fields are kept: the answers also have free text and names of people
NOTICES = {"works": ("solicitudes-trabajo", ("id", "type", "instalacion_nombre", "status", "tipo_solicitud", "fecha_inicio", "fecha_fin", "modified")),
           "limits": ("limitaciones-transmision", ("id", "type", "instalacion_nombre", "id_central", "status", "potencia", "fecha_perturbacion",
                                                    "fecha_retorno_estimada", "fecha_efectiva_retorno", "modified"))}


def notices(month, client=None):
    """Works and limitations declared by the plants, by the month they were created. The limitations are empty since August 2026."""
    for kind, (resource, fields) in NOTICES.items():
        for m in map(str, pd.period_range(end=month, periods=NOTICE_MONTHS, freq="M")):
            f = RAW / "notices" / f"{kind}_{m}.json.gz"
            if f.exists():
                continue
            client = client or CenClient()
            rows = client.rows(f"{resource}/v4/findByDate", first=1, size=5000, startDate=f"{m}-01", endDate=str(pd.Period(m).end_time.date()))
            rows = [{k: r.get(k) for k in fields} for r in rows if r["type"] == "central_generadora"]
            if kind == "works" and not rows:
                raise RuntimeError(f"no work requests for {m}: not published yet?")
            _save(f, gzip.compress(json.dumps(rows, ensure_ascii=False).encode()))


def sky(months):
    """Sun, temperature and wind at every plant."""
    from .parse import irradiance_cell, solar_plants, weather_cell
    plants()
    cat = solar_plants().sort_values("net_capacity_mw", ascending=False)      # the largest plants first
    cells = list(dict.fromkeys(irradiance_cell(a, b) for a, b in zip(cat.lat, cat.lon)))
    weather(sorted({weather_cell(*c) for c in cells}), months)
    irradiance(cells, months)


def prices(months):
    marginal_cost(months, sorted({*BUSBARS.values(), SOUTH_BUSBAR, *SITING_ONLY}))


def everything(month, with_forecast=True):
    generation(month)
    registry(month)
    orders(month)
    notices(month)
    if with_forecast:
        forecast(month)
