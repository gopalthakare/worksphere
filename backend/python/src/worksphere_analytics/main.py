from __future__ import annotations

import os
import tempfile
import uuid
from datetime import date
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile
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
    app = FastAPI(title="WorkSphere Analytics API", version="1.0.0",
                  description="Independent analytics and streaming report service for WorkSphere.")
    app.state.reports_dir = report_root

    @app.get("/api/v1/health", tags=["Operations"])
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "worksphere-analytics"}

    @app.get("/api/v1/ready", tags=["Operations"])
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

    @app.post("/api/v1/analytics/summary", dependencies=[Depends(require_service)], tags=["Analytics"])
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

    @app.post("/api/v1/analytics/project-health", dependencies=[Depends(require_service)], tags=["Analytics"])
    async def project_health(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "project_id": payload.project_id,
                "health": "at_risk" if metrics.overdue_tasks > 0 or metrics.high_priority_open_tasks >= 3 else "healthy",
                "metrics": metrics.to_dict()}

    @app.post("/api/v1/analytics/workload", dependencies=[Depends(require_service)], tags=["Analytics"])
    async def workload(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "workload": metrics.assignees,
                "unassigned_tasks": metrics.unassigned_tasks, "total_tasks": metrics.total_tasks}

    @app.post("/api/v1/analytics/cycle-time", dependencies=[Depends(require_service)], tags=["Analytics"])
    async def cycle_time(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "project_id": payload.project_id,
                "completed_tasks": metrics.completed_tasks,
                "average_cycle_time_days": metrics.average_cycle_time_days,
                "median_cycle_time_days": metrics.median_cycle_time_days}

    @app.post("/api/v1/analytics/delivery", dependencies=[Depends(require_service)], tags=["Analytics"])
    async def delivery(payload: AnalyticsRequest) -> dict[str, object]:
        metrics = calculate_metrics(_task_records(payload), as_of_date=payload.as_of_date)
        return {"organization_id": payload.org_id, "project_id": payload.project_id,
                "total_tasks": metrics.total_tasks, "completed_tasks": metrics.completed_tasks,
                "open_tasks": metrics.open_tasks, "overdue_tasks": metrics.overdue_tasks,
                "completion_rate": metrics.completion_rate,
                "on_time_completion_rate": metrics.on_time_completion_rate}

    @app.post("/api/v1/reports", dependencies=[Depends(require_service)], tags=["Reports"])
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

    @app.get("/api/v1/reports/{report_id}/{artifact}", dependencies=[Depends(require_service)], tags=["Reports"])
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
