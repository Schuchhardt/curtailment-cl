import io
import json
import traceback
import urllib.error
from urllib.parse import parse_qs, urlsplit

import pytest

from curtailment_cl.ingest.cen import CenClient, CenError

KEY = "made-up-for-tests"


def client(answer, **k):
    """Client whose requests are answered by `answer(params)`: an HTTP status or an object."""
    seen = []

    def opener(url, timeout):
        q = {k: v[0] for k, v in parse_qs(urlsplit(url).query).items()}
        assert q.pop("user_key") == KEY
        seen.append(q)
        a = answer(q)
        if isinstance(a, int):
            raise urllib.error.HTTPError(url, a, f"refused {url}", {}, None)
        return io.BytesIO(json.dumps(a).encode())
    return CenClient(key=KEY, wait=0, opener=opener, **k), seen


def test_retries_after_429():
    answers = iter([429, 429, {"ok": 1}])
    c, seen = client(lambda q: next(answers))
    assert c.get("x") == {"ok": 1} and len(seen) == 3


@pytest.mark.parametrize("status, requests", [(429, 3), (403, 1)])
def test_error_never_contains_the_key(status, requests):
    c, seen = client(lambda q: status, attempts=3)
    with pytest.raises(CenError) as e:
        c.get("some/path", day="2026-01-01")
    assert len(seen) == requests and str(status) in str(e.value)
    assert KEY not in "".join(traceback.format_exception(e.value))


def test_missing_key(monkeypatch):
    monkeypatch.delenv("SIP_USER_KEY", raising=False)
    with pytest.raises(CenError, match="SIP_USER_KEY"):
        CenClient()


def test_pages_start_at_zero():
    rows = list(range(12))
    c, seen = client(lambda q: {"data": rows[int(q["page"]) * 5:][:5], "totalPages": 3})
    assert list(c.pages("p", limit=5)) == rows
    assert [q["page"] for q in seen] == ["0", "1", "2"]
    assert list(c.pages("p", limit=5, first=1, last=1)) == rows[5:10]


def test_legacy_offset_paging():
    rows = list(range(250))
    c, seen = client(lambda q: {"results": rows[int(q["offset"]):][:100], "count": 250})
    assert list(c.legacy("r")) == rows
    assert [q["offset"] for q in seen] == ["0", "100", "200"]
