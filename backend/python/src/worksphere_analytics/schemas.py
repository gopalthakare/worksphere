from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AnalyticsTask(BaseModel):
    model_config = ConfigDict(extra="ignore")
    task_id: str = Field(min_length=1, max_length=80)
    org_id: str = Field(min_length=1, max_length=80)
    project_id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    status: Literal["backlog", "todo", "in_progress", "in_review", "done"]
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    assignee_id: str | None = None
    due_date: date | None = None
    created_at: datetime
    completed_at: datetime | None = None


class AnalyticsRequest(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "org_id": "org-1",
            "project_id": "project-1",
            "as_of_date": "2026-12-05",
            "tasks": [
                {
                    "task_id": "task-001",
                    "org_id": "org-1",
                    "project_id": "project-1",
                    "title": "Complete API documentation",
                    "status": "done",
                    "priority": "high",
                    "assignee_id": "user-001",
                    "due_date": "2026-12-04",
                    "created_at": "2026-12-01T09:00:00Z",
                    "completed_at": "2026-12-03T09:00:00Z",
                }
            ],
        }
    })

    org_id: str = Field(min_length=1, max_length=80, description="Organization identifier for this task snapshot.")
    project_id: str | None = Field(default=None, description="Optional project filter. When supplied, every task must belong to this project.")
    as_of_date: date | None = Field(default=None, description="Date used to calculate overdue metrics. Defaults to the service date.")
    tasks: list[AnalyticsTask] = Field(max_length=10000, description="Normalized task snapshots. At most 10,000 tasks per analytics request.")

    @model_validator(mode="after")
    def validate_tenant_scope(self) -> "AnalyticsRequest":
        for task in self.tasks:
            if task.org_id != self.org_id:
                raise ValueError("Every task must belong to the requested organization.")
            if self.project_id and task.project_id != self.project_id:
                raise ValueError("Every task must belong to the requested project.")
        return self
