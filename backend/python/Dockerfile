FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app/backend/python

RUN groupadd --system --gid 10001 worksphere \
    && useradd --system --uid 10001 --gid worksphere --home-dir /nonexistent --shell /usr/sbin/nologin worksphere

COPY backend/python/pyproject.toml backend/python/README.md ./
COPY backend/python/src ./src
RUN python -m pip install --upgrade pip \
    && python -m pip install . \
    && mkdir -p /app/var/reports \
    && chown -R worksphere:worksphere /app

USER worksphere
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=3)" || exit 1

CMD ["uvicorn", "worksphere_analytics.main:app", "--host", "0.0.0.0", "--port", "8000"]
