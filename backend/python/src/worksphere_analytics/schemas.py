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
    org_id: str = Field(min_length=1, max_length=80)
    project_id: str | None = None
    as_of_date: date | None = None
    tasks: list[AnalyticsTask] = Field(max_length=10000)

    @model_validator(mode="after")
    def validate_tenant_scope(self) -> "AnalyticsRequest":
        for task in self.tasks:
            if task.org_id != self.org_id:
                raise ValueError("Every task must belong to the requested organization.")
            if self.project_id and task.project_id != self.project_id:
                raise ValueError("Every task must belong to the requested project.")
        return self
