"""Client for the Coordinador's API services. Keys come from the environment, never from the code."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

HOSTS = {
    "sip": ("https://sipub.api.coordinador.cl", "SIP_USER_KEY"),
    "medidas": ("https://medidas.api.coordinador.cl", "PRTME_USER_KEY"),
}


class CenError(RuntimeError):
    """Request failed. The message never contains the key."""


class CenClient:
    """GET with retries. The gateway answers 429 without Retry-After, so each wait is longer than the one before, up to five times."""

    def __init__(self, service="sip", key=None, wait=12.0, attempts=8, timeout=100, opener=urllib.request.urlopen):
        self.base, variable = HOSTS[service]
        self.key = key or os.environ.get(variable)
        if not self.key:
            raise CenError(f"{variable} is not set (see .env.example)")
        self.wait, self.attempts, self.timeout, self.opener = wait, attempts, timeout, opener

    def get(self, path, **params):
        url = f"{self.base}/{path.lstrip('/')}?" + urllib.parse.urlencode({"user_key": self.key, **params})
        status = "no answer"
        for attempt in range(self.attempts):
            try:
                with self.opener(url, timeout=self.timeout) as r:
                    return json.loads(r.read())
            except urllib.error.HTTPError as e:
                status = f"HTTP {e.code}"
                if e.code not in (429, 500, 502, 503, 504):
                    break
            except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
                status = type(e).__name__
            if attempt + 1 < self.attempts:
                time.sleep(self.wait * min(attempt + 1, 5))
        raise CenError(f"GET {path} failed: {status}")

    def pages(self, path, limit=5000, first=0, last=None, **params):
        """Marginal costs, whose pages start at ZERO: page=1 silently skips the first one. For other resources use rows()."""
        page = first
        while True:
            d = self.get(path, page=page, limit=limit, **params)
            yield from d["data"]
            page += 1
            if page >= d.get("totalPages", 1) or (last is not None and page > last):
                return

    def legacy(self, resource, **params):
        """v2 resources: 100 rows per page at most, offset paging."""
        offset = 0
        while True:
            d = self.get(f"api/v2/recursos/{resource}/", limit=100, offset=offset, **params)
            yield from d["results"]
            offset += len(d["results"])
            if not d["results"] or offset >= d["count"]:
                return

    def marginal_cost(self, busbar, start, end):
        """15-minute real marginal cost of one busbar. busbar is the 17-character code, e.g. CARDONES______220."""
        return list(self.pages("costo-marginal-real/v4/findByDate", limit=20000, startDate=start, endDate=end, bar_transf=busbar))

    def day_ahead(self, day):
        """Day-ahead programme for one day, all plants, 05:00 to 22:59.
        Rows come sorted by hour, about 1,750 per hour, and plant filters are ignored by the service."""
        path = "generacion-programada-pcp/v4/findByDate"
        rows = self.pages(path, startDate=day, endDate=day, first=3, last=8)
        return [r for r in rows if r["fecha_hora"].startswith(day)]

    def rows(self, path, paging="page", first=0, size_param="limit", size=None, max_rows=None, **params):
        """Rows of any catalogued resource (catalogue.json), whichever envelope it uses.

        paging: "page" (v3/v4 and the Infotecnica services), "offset" (v2) or "none".
        first: number the service gives to its first page. It is 0 for marginal costs and 1 for the other SIP
        resources, where page 0 fails with 502 or repeats page 1. Pass page=N to start later."""
        page, sent = int(params.pop("page", first)), 0
        if size and size_param:
            params[size_param] = size
        while True:
            where = {"page": {"page": page}, "offset": {"offset": sent}, "none": {}}[paging]
            d = self.get(path, **params, **where)
            keys = ("data", "content", "results", "result")
            found = d if isinstance(d, list) else next((d[k] for k in keys if isinstance(d.get(k), list)), [d])
            yield from found if max_rows is None else found[:max_rows - sent]
            sent += len(found)
            page += 1
            if not found or isinstance(d, list) or paging == "none" or (max_rows is not None and sent >= max_rows):
                return
            if sent >= d["count"] if paging == "offset" else page >= d.get("totalPages", 1) + first:
                return


HOSTS |= {
    "operacion": ("https://operacion.api.coordinador.cl", "OPERACION_USER_KEY"),
    "planificacion": ("https://planificacion.api.coordinador.cl", "PLANIFICACION_USER_KEY"),
}
