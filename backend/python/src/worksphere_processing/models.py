from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

TaskStatus = Literal["backlog", "todo", "in_progress", "in_review", "done"]
TaskPriority = Literal["low", "medium", "high", "urgent"]


class TaskRecord(BaseModel):
    """Normalized one-row-per-task snapshot consumed by the streaming processor."""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)

    task_id: str = Field(min_length=1, max_length=80)
    org_id: str = Field(min_length=1, max_length=80)
    project_id: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=1, max_length=200)
    status: TaskStatus
    priority: TaskPriority = "medium"
    assignee_id: str | None = Field(default=None, max_length=80)
    due_date: date | None = None
    created_at: datetime
    completed_at: datetime | None = None

    @field_validator("created_at", "completed_at", mode="before")
    @classmethod
    def parse_datetime(cls, value: object) -> object:
        if value in (None, ""):
            return None if value == "" else value
        if isinstance(value, str):
            normalized = value.replace("Z", "+00:00")
            parsed = datetime.fromisoformat(normalized)
            if parsed.tzinfo is None:
                return parsed.replace(tzinfo=timezone.utc)
            return parsed
        return value

    @field_validator("due_date", mode="before")
    @classmethod
    def parse_date(cls, value: object) -> object:
        if value in (None, ""):
            return None
        return value

    @model_validator(mode="after")
    def validate_completion(self) -> "TaskRecord":
        if self.status == "done" and self.completed_at is None:
            # Older exports may not have completed_at. Preserve the row while
            # keeping cycle-time unavailable rather than guessing from updated_at.
            return self
        if self.completed_at and self.completed_at < self.created_at:
            raise ValueError("completed_at cannot be earlier than created_at")
        return self
