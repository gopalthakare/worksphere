from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from worksphere_analytics.main import create_app

TOKEN = "test-service-token-that-is-long-enough-123456"


def make_client(tmp_path: Path) -> TestClient:
    return TestClient(create_app(service_token=TOKEN, reports_dir=tmp_path))


def payload():
    return {
        "org_id": "org-1", "project_id": "project-1", "as_of_date": "2026-12-05",
        "tasks": [
            {"task_id": "t-1", "org_id": "org-1", "project_id": "project-1", "title": "Done",
             "status": "done", "priority": "high", "assignee_id": "u-1", "due_date": "2026-12-04",
             "created_at": "2026-12-01T09:00:00Z", "completed_at": "2026-12-03T09:00:00Z"},
            {"task_id": "t-2", "org_id": "org-1", "project_id": "project-1", "title": "Overdue",
             "status": "in_progress", "priority": "urgent", "assignee_id": "u-2", "due_date": "2026-12-01",
             "created_at": "2026-11-30T09:00:00Z", "completed_at": None},
        ],
    }


def test_health_and_ready_endpoints(tmp_path: Path):
    client = make_client(tmp_path)
    assert client.get("/api/v1/health").status_code == 200
    assert client.get("/api/v1/ready").json()["status"] == "ready"


def test_openapi_document_is_available_and_includes_analytics_routes(tmp_path: Path):
    client = make_client(tmp_path)
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    paths = schema["paths"]
    assert "/api/v1/analytics/project-health" in paths
    assert "/api/v1/reports" in paths

    # The service-token header must be represented as an interactive Swagger security scheme.
    schemes = schema["components"]["securitySchemes"]
    service_scheme = next(
        value for value in schemes.values()
        if value.get("in") == "header" and value.get("name") == "X-Service-Token"
    )
    assert service_scheme["type"] == "apiKey"
    assert paths["/api/v1/analytics/summary"]["post"]["security"]

    # OpenAPI now carries a usable body example and the explicit deployment policies.
    assert schema["components"]["schemas"]["AnalyticsRequest"]["example"]["tasks"]
    assert schema["x-api-versioning"]["currentPrefix"] == "/api/v1"
    assert schema["x-rate-limit-policy"]["enforced"] is False

    docs = client.get("/docs")
    assert docs.status_code == 200
    assert "swagger-ui" in docs.text.lower()


def test_ready_fails_when_service_token_is_not_configured(tmp_path: Path):
    client = TestClient(create_app(service_token="", reports_dir=tmp_path))
    assert client.get("/api/v1/ready").status_code == 503
    assert client.post("/api/v1/analytics/summary", json=payload()).status_code == 503


def test_analytics_requires_service_token(tmp_path: Path):
    client = make_client(tmp_path)
    assert client.post("/api/v1/analytics/delivery", json=payload()).status_code == 401
    response = client.post("/api/v1/analytics/delivery", json=payload(), headers={"X-Service-Token": "wrong"})
    assert response.status_code == 401


def test_summary_endpoint_returns_frontend_contract(tmp_path: Path):
    client = make_client(tmp_path)
    response = client.post("/api/v1/analytics/summary", json=payload(), headers={"X-Service-Token": TOKEN})
    assert response.status_code == 200
    body = response.json()
    assert body["completion_rate"] == 50.0
    assert body["overdue_tasks"] == 1
    assert body["average_cycle_time_days"] == 2.0


def test_analytics_rejects_cross_organization_task_data(tmp_path: Path):
    client = make_client(tmp_path)
    body = payload()
    body["tasks"][0]["org_id"] = "some-other-org"
    response = client.post("/api/v1/analytics/summary", json=body, headers={"X-Service-Token": TOKEN})
    assert response.status_code == 422


def test_delivery_workload_project_health_and_cycle_time(tmp_path: Path):
    client = make_client(tmp_path)
    headers = {"X-Service-Token": TOKEN}
    delivery = client.post("/api/v1/analytics/delivery", json=payload(), headers=headers)
    assert delivery.status_code == 200
    assert delivery.json()["overdue_tasks"] == 1
    assert delivery.json()["completion_rate"] == 50.0

    workload = client.post("/api/v1/analytics/workload", json=payload(), headers=headers)
    assert workload.status_code == 200
    assert workload.json()["workload"]["u-2"]["overdue"] == 1

    health = client.post("/api/v1/analytics/project-health", json=payload(), headers=headers)
    assert health.status_code == 200
    assert health.json()["health"] == "at_risk"

    cycle = client.post("/api/v1/analytics/cycle-time", json=payload(), headers=headers)
    assert cycle.status_code == 200
    assert cycle.json()["average_cycle_time_days"] == 2.0


def test_analytics_validates_request_payload(tmp_path: Path):
    client = make_client(tmp_path)
    invalid = {"org_id": "org-1", "tasks": [{"task_id": "x"}]}
    response = client.post("/api/v1/analytics/delivery", json=invalid, headers={"X-Service-Token": TOKEN})
    assert response.status_code == 422


def test_streaming_report_upload_and_artifact_download(tmp_path: Path):
    client = make_client(tmp_path)
    csv_bytes = (
        "task_id,org_id,project_id,title,status,priority,assignee_id,due_date,created_at,completed_at\n"
        "t-1,org-1,p-1,Done,done,high,u-1,2026-12-04,2026-12-01T09:00:00Z,2026-12-03T09:00:00Z\n"
        "t-2,org-1,p-1,Overdue,in_progress,urgent,u-2,2026-12-01,2026-11-30T09:00:00Z,\n"
    ).encode()
    response = client.post("/api/v1/reports?input_format=csv&as_of_date=2026-12-05",
                           files={"file": ("tasks.csv", csv_bytes, "text/csv")},
                           headers={"X-Service-Token": TOKEN})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["valid_records"] == 2
    assert body["summary"]["overdue_tasks"] == 1
    url = body["download_urls"]["overdue_csv"]
    download = client.get(url, headers={"X-Service-Token": TOKEN})
    assert download.status_code == 200
    assert "t-2" in download.text


def test_report_upload_rejects_missing_auth_and_oversized_file(tmp_path: Path):
    client = TestClient(create_app(service_token=TOKEN, reports_dir=tmp_path, max_upload_bytes=10))
    unauth = client.post("/api/v1/reports?input_format=csv", files={"file": ("x.csv", b"abc", "text/csv")})
    assert unauth.status_code == 401
    large = client.post("/api/v1/reports?input_format=csv",
                        files={"file": ("x.csv", b"a" * 50, "text/csv")},
                        headers={"X-Service-Token": TOKEN})
    assert large.status_code == 413
