# Task 05/06 verification evidence

## Python automated tests

Command:

```bash
cd backend/python
PYTHONPATH=src pytest --cov=worksphere_processing --cov=worksphere_analytics --cov-report=term-missing -q
```

Result in the build environment:

- **17 tests passed, 0 failures**.
- **92% aggregate statement coverage** across the processing and analytics packages.
- Main FastAPI module: 94% coverage.
- Processing streaming module: 92% coverage.
- Service-token middleware: 100% coverage.

Tests cover successful calculations, overdue and on-time rules, invalid CSV/JSONL rows, strict mode, empty exports, CLI behavior, service-token rejection, payload validation, cross-organization rejection, health/readiness, OpenAPI exposure, analytics route results, report upload/download and upload-size enforcement.

## Streaming benchmark

Command:

```bash
python scripts/benchmark_streaming.py --rows 100000
```

Measured in the build environment (Python 3.13.5):

- Records read: 100,000
- Valid records: 100,000
- Invalid records: 0
- Elapsed time: approximately 6.05 seconds
- Throughput: approximately 16,528 rows/second
- Peak Python `tracemalloc` memory: approximately 2.29 MiB

This memory figure covers Python allocations observed by `tracemalloc`; it excludes operating-system page cache and native allocations outside `tracemalloc`. It is a local benchmark, not a Windows performance guarantee.

## TypeScript and package verification

- Parsed 131 TypeScript/TSX files with the TypeScript compiler parser: 0 syntax errors.
- ZIP integrity check: passed after packaging.
- Node dependency changes: none; the existing npm lockfile does not need to be regenerated for Task 05/06.
- Full Node/Next TypeScript checks and production builds were not run in the build environment because `npm ci` timed out while attempting to access the package registry. Run the existing `api:typecheck`, `api:test`, `api:build`, `typecheck` and `build` commands on Windows.

## Database verification still required locally

Apply migration 004 in pgAdmin and run `backend/database/docs/verify_task05_06.sql`. The migration has not been executed against the user's Windows database by this build environment.
