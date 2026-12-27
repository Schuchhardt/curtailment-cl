# docker build -t curtailment-cl .
# docker run --rm curtailment-cl                                      tests on the frozen sample, no network needed
# docker run --rm -v "$PWD/data:/app/data" curtailment-cl curtailment build --from 2026-01 --to 2026-03
# docker run --rm -v "$PWD/data:/app/data" -e SIP_USER_KEY curtailment-cl curtailment fetch ...
# The image has no browser, so `fetch` needs data/raw/generation_YYYY-MM.csv to be there already
# (tools/download_generation.js, on the host).
FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
WORKDIR /app
ENV UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never PATH="/app/.venv/bin:$PATH"
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project
COPY . .
RUN uv sync --frozen
CMD ["pytest", "-q"]
