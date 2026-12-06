from __future__ import annotations

from collections import defaultdict
from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timezone
from statistics import median
from typing import Iterable

from .models import TaskRecord


@dataclass
class GroupMetrics:
    total: int = 0
    completed: int = 0
    overdue: int = 0
    high_priority_open: int = 0

    @property
    def completion_rate(self) -> float:
        return round((self.completed / self.total) * 100, 2) if self.total else 0.0


@dataclass
class AnalyticsMetrics:
    as_of_date: str
    total_tasks: int = 0
    completed_tasks: int = 0
    open_tasks: int = 0
    overdue_tasks: int = 0
    unassigned_tasks: int = 0
    high_priority_open_tasks: int = 0
    completion_rate: float = 0.0
    on_time_completion_rate: float = 0.0
    average_cycle_time_days: float | None = None
    median_cycle_time_days: float | None = None
    status_counts: dict[str, int] = field(default_factory=dict)
    priority_counts: dict[str, int] = field(default_factory=dict)
    assignees: dict[str, dict[str, int | float]] = field(default_factory=dict)
    projects: dict[str, dict[str, int | float]] = field(default_factory=dict)

    def to_dict(self) -> dict[str, object]:
        return asdict(self)


def _duration_days(start: datetime, end: datetime) -> float:
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    return max(0.0, (end - start).total_seconds() / 86400)


def calculate_metrics(tasks: Iterable[TaskRecord], *, as_of_date: date | None = None) -> AnalyticsMetrics:
    """Aggregate task snapshots in one pass; memory use grows with group cardinality, not row count."""
    today = as_of_date or date.today()
    result = AnalyticsMetrics(as_of_date=today.isoformat())
    status_counts: dict[str, int] = defaultdict(int)
    priority_counts: dict[str, int] = defaultdict(int)
    assignees: dict[str, GroupMetrics] = defaultdict(GroupMetrics)
    projects: dict[str, GroupMetrics] = defaultdict(GroupMetrics)
    cycle_times: list[float] = []
    completed_eligible = 0
    on_time_completed = 0

    for task in tasks:
        result.total_tasks += 1
        status_counts[task.status] += 1
        priority_counts[task.priority] += 1
        completed = task.status == "done"
        overdue = bool(task.due_date and task.due_date < today and not completed)
        high_open = task.priority in {"high", "urgent"} and not completed

        if completed:
            result.completed_tasks += 1
            if task.completed_at:
                cycle_times.append(_duration_days(task.created_at, task.completed_at))
            if task.due_date:
                completed_eligible += 1
                if task.completed_at and task.completed_at.date() <= task.due_date:
                    on_time_completed += 1
        else:
            result.open_tasks += 1
            if overdue:
                result.overdue_tasks += 1
            if high_open:
                result.high_priority_open_tasks += 1
        if not task.assignee_id:
            result.unassigned_tasks += 1

        for key, groups in ((task.assignee_id or "unassigned", assignees), (task.project_id, projects)):
            group = groups[key]
            group.total += 1
            group.completed += int(completed)
            group.overdue += int(overdue)
            group.high_priority_open += int(high_open)

    result.completion_rate = round((result.completed_tasks / result.total_tasks) * 100, 2) if result.total_tasks else 0.0
    result.on_time_completion_rate = round((on_time_completed / completed_eligible) * 100, 2) if completed_eligible else 0.0
    result.average_cycle_time_days = round(sum(cycle_times) / len(cycle_times), 2) if cycle_times else None
    result.median_cycle_time_days = round(median(cycle_times), 2) if cycle_times else None
    result.status_counts = dict(status_counts)
    result.priority_counts = dict(priority_counts)
    result.assignees = {
        key: {"total": value.total, "completed": value.completed, "overdue": value.overdue,
              "high_priority_open": value.high_priority_open, "completion_rate": value.completion_rate}
        for key, value in sorted(assignees.items())
    }
    result.projects = {
        key: {"total": value.total, "completed": value.completed, "overdue": value.overdue,
              "high_priority_open": value.high_priority_open, "completion_rate": value.completion_rate}
        for key, value in sorted(projects.items())
    }
    return result
