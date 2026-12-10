from __future__ import annotations

import os
import tempfile
import uuid
from datetime import date
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.openapi.utils import get_openapi
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from starlette.concurrency import run_in_threadpool

from worksphere_processing.metrics import calculate_metrics
from worksphere_processing.models import TaskRecord
from worksphere_processing.streaming import ExportProcessingError, process_task_export
from .schemas import AnalyticsRequest
from .security import make_service_auth_dependency


REPOSITORY_ROOT = Path(__file__).resolve().parents[4]
load_dotenv(REPOSITORY_ROOT / ".env")
_reports_setting = Path(os.getenv("WORKSPHERE_REPORTS_DIR", str(REPOSITORY_ROOT / "var" / "reports")))
DEFAULT_REPORTS_DIR = (_reports_setting if _reports_setting.is_absolute() else REPOSITORY_ROOT / _reports_setting).resolve()
DEFAULT_SERVICE_TOKEN = os.getenv("WORKSPHERE_SERVICE_TOKEN") or os.getenv("ANALYTICS_SERVICE_TOKEN", "")
MAX_UPLOAD_BYTES = int(os.getenv("WORKSPHERE_MAX_UPLOAD_BYTES", str(50 * 1024 * 1024)))


def _task_records(payload: AnalyticsRequest) -> list[TaskRecord]:
    return [TaskRecord.model_validate(task.model_dump()) for task in payload.tasks]


def create_app(*, service_token: str | None = None, reports_dir: Path | None = None,
               max_upload_bytes: int | None = None) -> FastAPI:
    token = DEFAULT_SERVICE_TOKEN if service_token is None else service_token
    report_root = (reports_dir or DEFAULT_REPORTS_DIR).resolve()
    upload_limit = max_upload_bytes or MAX_UPLOAD_BYTES
    require_service = make_service_auth_dependency(token)
    app = FastAPI(
        title="WorkSphere Analytics API",
        version="1.0.0",
        description=(
            "Independent analytics and streaming report service for WorkSphere.\n\n"
            "**Versioning:** All service operations are under `/api/v1`; the OpenAPI document version "
            "is `1.0.0`. Introduce a new path prefix for a breaking API contract.\n\n"
            "**Authentication:** Analytics and report operations require the `X-Service-Token` "
            "service credential. It is used only for backend-to-backend calls and must never be "
            "exposed to browser JavaScript. `GET /api/v1/health` and `GET /api/v1/ready` are public.\n\n"
            "**Validation and errors:** Requests are validated by Pydantic. Invalid payloads return "
            "HTTP 422 with FastAPI's `detail` validation array; missing or invalid service credentials "
            "return 401; unavailable service configuration/storage returns 503; oversized report "
            "uploads return 413. Internal exception traces and secrets are not returned.\n\n"
            "**Limits:** Analytics requests accept at most 10,000 task snapshots. Report uploads default "
            "to 50 MiB (`WORKSPHERE_MAX_UPLOAD_BYTES`). No application-level request-per-minute quota "
            "is currently enforced by this service; configure gateway/edge rate limiting for public "
            "exposure. No rate-limit headers or Retry-After value should be assumed."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        openapi_tags=[
            {"name": "Operations", "description": "Liveness and readiness checks."},
            {"name": "Analytics", "description": "Service-authenticated task analytics calculations."},
            {"name": "Reports", "description": "Streaming CSV/JSONL report generation and protected artifact downloads."},
        ],
        servers=[{"url": "/", "description": "Current analytics service origin."}],
    )
    app.state.reports_dir = report_root

    def custom_openapi():
        if app.openapi_schema:
            return app.openapi_schema
        schema = get_openapi(
            title=app.title,
            version=app.version,
            description=app.description,
            routes=app.routes,
            tags=app.openapi_tags,
            servers=app.servers,
        )
        schema["x-api-versioning"] = {
            "strategy": "URI path prefix",
            "currentVersion": "1.0.0",
            "currentPrefix": "/api/v1",
            "guidance": "Introduce a new versioned path prefix for breaking contract changes.",
        }
        schema["x-rate-limit-policy"] = {
            "enforced": False,
            "description": "No application-level request quota is currently enforced. Configure an API gateway or edge policy for external traffic.",
        }
        app.openapi_schema = schema
        return app.openapi_schema

    app.openapi = custom_openapi

    @app.get(
        "/api/v1/health", tags=["Operations"], summary="Liveness check",
        description="Confirms that the FastAPI process is responding. Does not verify report storage or credentials.",
        responses={200: {"description": "Service process is healthy.", "content": {"application/json": {"example": {"status": "ok", "service": "worksphere-analytics"}}}}},
    )
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "worksphere-analytics"}

    @app.get(
        "/api/v1/ready", tags=["Operations"], summary="Readiness check",
        description="Checks report-directory writability and that a service token of at least 32 characters is configured.",
        responses={
            200: {"description": "Storage and service authentication are ready.", "content": {"application/json": {"example": {"status": "ready", "storage": "writable", "authentication": "configured"}}}},
            503: {"description": "Storage or service authentication is unavailable.", "content": {"application/json": {"example": {"detail": "Service authentication is not configured."}}}},
        },
    )
    async def ready() -> dict[str, str]:
        try:
            report_root.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=report_root, prefix=".ready-", delete=True):
                pass
        except OSError as exc:
            raise HTTPException(status_code=503, detail="Analytics report storage is unavailable.") from exc
        if len(token) < 32:
            raise HTTPException(status_code=503, detail="Service authentication is not configured.")
        return {"status": "ready", "storage": "writable", "authentication": "configured"}

    @app.post("/api/v1/analytics/summary", dependencies=[Depends(require_service)], tags=["Analytics"],
              summary="Calculate organization summary",
              description="Calculates completion, overdue and cycle-time metrics from a validated task snapshot.",
              responses={**{
            401: {"description": "Missing or invalid X-Service-Token.", "content": {"application/json": {"example": {"detail": "Valid service credentials are required."}}}},
            422: {"description": "Request body failed Pydantic validation or organization/project boundary validation.", "content": {"application/json": {"example": {"detail": [{"loc": ["body", "tasks", 0, "status"], "msg": "Input should be 'backlog', 'todo', 'in_progress', 'in_review' or 'done'", "type": "literal_error"}]}}}},
            503: {"description": "Service authentication is not configured.", "content": {"application/json": {"example": {"detail": "Service authentication is not configured."}}}},
        }, 200: {"description": "Calculated summary metrics.", "content": {"application/json": {"example": {"completion_rate": 50.0, "overdue_tasks": 1, "average_cycle_time_days": 2.0, "median_cycle_time_days": 2.0, "total_tasks": 2, "completed_tasks": 1}}}}})
    async def summary(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {
            "completion_rate": metrics.completion_rate,
            "overdue_tasks": metrics.overdue_tasks,
            "average_cycle_time_days": metrics.average_cycle_time_days,
            "median_cycle_time_days": metrics.median_cycle_time_days,
            "total_tasks": metrics.total_tasks,
            "completed_tasks": metrics.completed_tasks,
        }

    @app.post("/api/v1/analytics/project-health", dependencies=[Depends(require_service)], tags=["Analytics"],
              summary="Calculate project health",
              description="Returns the deterministic project-health signal and its supporting task metrics.",
              responses={**{
            401: {"description": "Missing or invalid X-Service-Token.", "content": {"application/json": {"example": {"detail": "Valid service credentials are required."}}}},
            422: {"description": "Request body failed Pydantic validation or organization/project boundary validation.", "content": {"application/json": {"example": {"detail": [{"loc": ["body", "tasks", 0, "status"], "msg": "Input should be 'backlog', 'todo', 'in_progress', 'in_review' or 'done'", "type": "literal_error"}]}}}},
            503: {"description": "Service authentication is not configured.", "content": {"application/json": {"example": {"detail": "Service authentication is not configured."}}}},
        }, 200: {"description": "Project health signal and metrics.", "content": {"application/json": {"example": {"organization_id": "org-1", "project_id": "project-1", "health": "at_risk", "metrics": {"total_tasks": 2, "completed_tasks": 1, "overdue_tasks": 1}}}}}})
    async def project_health(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "project_id": payload.project_id,
                "health": "at_risk" if metrics.overdue_tasks > 0 or metrics.high_priority_open_tasks >= 3 else "healthy",
                "metrics": metrics.to_dict()}

    @app.post("/api/v1/analytics/workload", dependencies=[Depends(require_service)], tags=["Analytics"],
              summary="Calculate assignee workload",
              description="Groups task counts and workload metrics by assignee; unassigned tasks are returned separately.",
              responses={**{
            401: {"description": "Missing or invalid X-Service-Token.", "content": {"application/json": {"example": {"detail": "Valid service credentials are required."}}}},
            422: {"description": "Request body failed Pydantic validation or organization/project boundary validation.", "content": {"application/json": {"example": {"detail": [{"loc": ["body", "tasks", 0, "status"], "msg": "Input should be 'backlog', 'todo', 'in_progress', 'in_review' or 'done'", "type": "literal_error"}]}}}},
            503: {"description": "Service authentication is not configured.", "content": {"application/json": {"example": {"detail": "Service authentication is not configured."}}}},
        }, 200: {"description": "Workload metrics grouped by assignee.", "content": {"application/json": {"example": {"organization_id": "org-1", "workload": {"user-001": {"total": 2, "overdue": 1}}, "unassigned_tasks": 0, "total_tasks": 2}}}}})
    async def workload(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "workload": metrics.assignees,
                "unassigned_tasks": metrics.unassigned_tasks, "total_tasks": metrics.total_tasks}

    @app.post("/api/v1/analytics/cycle-time", dependencies=[Depends(require_service)], tags=["Analytics"],
              summary="Calculate cycle time",
              description="Calculates average and median cycle time for completed tasks with valid timestamps.",
              responses={**{
            401: {"description": "Missing or invalid X-Service-Token.", "content": {"application/json": {"example": {"detail": "Valid service credentials are required."}}}},
            422: {"description": "Request body failed Pydantic validation or organization/project boundary validation.", "content": {"application/json": {"example": {"detail": [{"loc": ["body", "tasks", 0, "status"], "msg": "Input should be 'backlog', 'todo', 'in_progress', 'in_review' or 'done'", "type": "literal_error"}]}}}},
            503: {"description": "Service authentication is not configured.", "content": {"application/json": {"example": {"detail": "Service authentication is not configured."}}}},
        }, 200: {"description": "Cycle-time metrics.", "content": {"application/json": {"example": {"organization_id": "org-1", "project_id": "project-1", "completed_tasks": 1, "average_cycle_time_days": 2.0, "median_cycle_time_days": 2.0}}}}})
    async def cycle_time(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "project_id": payload.project_id,
                "completed_tasks": metrics.completed_tasks,
                "average_cycle_time_days": metrics.average_cycle_time_days,
                "median_cycle_time_days": metrics.median_cycle_time_days}

    @app.post("/api/v1/analytics/delivery", dependencies=[Depends(require_service)], tags=["Analytics"],
              summary="Calculate delivery metrics",
              description="Returns task completion, open work, overdue work and on-time completion rates.",
              responses={**{
            401: {"description": "Missing or invalid X-Service-Token.", "content": {"application/json": {"example": {"detail": "Valid service credentials are required."}}}},
            422: {"description": "Request body failed Pydantic validation or organization/project boundary validation.", "content": {"application/json": {"example": {"detail": [{"loc": ["body", "tasks", 0, "status"], "msg": "Input should be 'backlog', 'todo', 'in_progress', 'in_review' or 'done'", "type": "literal_error"}]}}}},
            503: {"description": "Service authentication is not configured.", "content": {"application/json": {"example": {"detail": "Service authentication is not configured."}}}},
        }, 200: {"description": "Delivery metrics.", "content": {"application/json": {"example": {"organization_id": "org-1", "project_id": "project-1", "total_tasks": 2, "completed_tasks": 1, "open_tasks": 1, "overdue_tasks": 1, "completion_rate": 50.0, "on_time_completion_rate": 100.0}}}}})
    async def delivery(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "project_id": payload.project_id,
                "total_tasks": metrics.total_tasks, "completed_tasks": metrics.completed_tasks,
                "open_tasks": metrics.open_tasks, "overdue_tasks": metrics.overdue_tasks,
                "completion_rate": metrics.completion_rate,
                "on_time_completion_rate": metrics.on_time_completion_rate}

    @app.post("/api/v1/reports", dependencies=[Depends(require_service)], tags=["Reports"],
              summary="Generate a streaming task report",
              description="Uploads CSV or JSONL task data as multipart/form-data. Invalid rows are counted/skipped by default; strict=true fails on invalid task records. The upload is capped by WORKSPHERE_MAX_UPLOAD_BYTES (50 MiB by default).",
              responses={
                  200: {"description": "Report summary and protected artifact URLs.", "content": {"application/json": {"example": {"report_id": "00000000-0000-4000-8000-000000000060", "valid_records": 120, "invalid_records": 2, "summary": {"total_tasks": 120, "completed_tasks": 80}, "download_urls": {"summary": "/api/v1/reports/00000000-0000-4000-8000-000000000060/summary", "assignees_csv": "/api/v1/reports/00000000-0000-4000-8000-000000000060/assignees.csv", "projects_csv": "/api/v1/reports/00000000-0000-4000-8000-000000000060/projects.csv", "overdue_csv": "/api/v1/reports/00000000-0000-4000-8000-000000000060/overdue.csv"}}}}},
                  401: {"description": "Missing or invalid X-Service-Token."},
                  413: {"description": "Upload exceeds the configured byte limit.", "content": {"application/json": {"example": {"detail": "Upload exceeds the configured size limit."}}}},
                  422: {"description": "Unsupported export row or invalid query parameters."},
                  503: {"description": "Service authentication is not configured."},
              })
    async def create_report(
        file: Annotated[UploadFile, File()],
        input_format: Annotated[Literal["csv", "jsonl"], Query()],
        as_of_date: Annotated[date | None, Query()] = None,
        strict: Annotated[bool, Query()] = False,
    ) -> dict[str, object]:
        report_root.mkdir(parents=True, exist_ok=True)
        suffix = ".csv" if input_format == "csv" else ".jsonl"
        temp_path: Path | None = None
        total_bytes = 0
        try:
            with tempfile.NamedTemporaryFile(mode="wb", suffix=suffix, dir=report_root, delete=False) as target:
                temp_path = Path(target.name)
                while chunk := await file.read(1024 * 1024):
                    total_bytes += len(chunk)
                    if total_bytes > upload_limit:
                        raise HTTPException(status_code=413, detail="Upload exceeds the configured size limit.")
                    target.write(chunk)
            def process():
                with temp_path.open("r", encoding="utf-8-sig", newline="") as source:
                    return process_task_export(source, input_format=input_format, output_dir=report_root,
                                                as_of_date=as_of_date, strict=strict)
            result = await run_in_threadpool(process)
            return {**result.to_dict(),
                    "download_urls": {
                        "summary": f"/api/v1/reports/{result.report_id}/summary",
                        "assignees_csv": f"/api/v1/reports/{result.report_id}/assignees.csv",
                        "projects_csv": f"/api/v1/reports/{result.report_id}/projects.csv",
                        "overdue_csv": f"/api/v1/reports/{result.report_id}/overdue.csv",
                    }}
        except ExportProcessingError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        finally:
            await file.close()
            if temp_path and temp_path.exists():
                temp_path.unlink(missing_ok=True)

    @app.get("/api/v1/reports/{report_id}/{artifact}", dependencies=[Depends(require_service)], tags=["Reports"],
             summary="Download a report artifact",
             description="Downloads the generated JSON summary or one of the CSV artifacts. Every download requires the service token.",
             responses={
                 200: {"description": "Report artifact file (JSON or CSV)."},
                 401: {"description": "Missing or invalid X-Service-Token."},
                 404: {"description": "Report ID or artifact does not exist."},
                 422: {"description": "Artifact path must be one of summary, assignees.csv, projects.csv or overdue.csv."},
                 503: {"description": "Service authentication is not configured."},
             })
    async def download_report(report_id: str, artifact: Literal["summary", "assignees.csv", "projects.csv", "overdue.csv"]):
        try:
            safe_id = str(uuid.UUID(report_id))
        except ValueError as exc:
            raise HTTPException(status_code=404, detail="Report not found.") from exc
        file_map = {"summary": ("summary.json", "application/json"),
                    "assignees.csv": ("assignee-metrics.csv", "text/csv"),
                    "projects.csv": ("project-metrics.csv", "text/csv"),
                    "overdue.csv": ("overdue-tasks.csv", "text/csv")}
        filename, media_type = file_map[artifact]
        path = report_root / safe_id / filename
        if not path.is_file() or path.resolve().parent != (report_root / safe_id).resolve():
            raise HTTPException(status_code=404, detail="Report artifact not found.")
        return FileResponse(path, media_type=media_type, filename=filename)

    return app


app = create_app()
