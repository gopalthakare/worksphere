from __future__ import annotations

import csv
import json
import os
import tempfile
import uuid
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import IO, Iterator, Literal

from pydantic import ValidationError

from .metrics import AnalyticsMetrics
from .models import TaskRecord

InputFormat = Literal["csv", "jsonl"]


class ExportProcessingError(ValueError):
    pass


@dataclass
class ProcessingResult:
    report_id: str
    summary: AnalyticsMetrics
    records_read: int
    valid_records: int
    invalid_records: int
    validation_errors: list[dict[str, object]]
    output_dir: Path

    def to_dict(self) -> dict[str, object]:
        return {
            "report_id": self.report_id,
            "records_read": self.records_read,
            "valid_records": self.valid_records,
            "invalid_records": self.invalid_records,
            "validation_errors": self.validation_errors,
            "summary": self.summary.to_dict(),
            "files": ["summary.json", "assignee-metrics.csv", "project-metrics.csv", "overdue-tasks.csv"],
        }


def _iter_dict_rows(source: IO[str], input_format: InputFormat) -> Iterator[tuple[int, dict[str, object]]]:
    if input_format == "csv":
        reader = csv.DictReader(source)
        if not reader.fieldnames:
            raise ExportProcessingError("CSV export must include a header row.")
        for line_number, row in enumerate(reader, start=2):
            yield line_number, dict(row)
        return
    if input_format == "jsonl":
        for line_number, raw_line in enumerate(source, start=1):
            if not raw_line.strip():
                continue
            try:
                value = json.loads(raw_line)
            except json.JSONDecodeError as exc:
                raise ExportProcessingError(f"Invalid JSONL syntax on line {line_number}.") from exc
            if not isinstance(value, dict):
                raise ExportProcessingError(f"JSONL line {line_number} must contain a JSON object.")
            yield line_number, value
        return
    raise ExportProcessingError("input_format must be csv or jsonl.")


def _write_group_csv(path: Path, groups: dict[str, dict[str, int | float]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["group_id", "total", "completed", "overdue", "high_priority_open", "completion_rate"])
        for group_id, metrics in groups.items():
            writer.writerow([group_id, metrics["total"], metrics["completed"], metrics["overdue"],
                             metrics["high_priority_open"], metrics["completion_rate"]])


def process_task_export(
    source: IO[str],
    *,
    input_format: InputFormat,
    output_dir: Path,
    as_of_date: date | None = None,
    strict: bool = False,
    error_limit: int = 25,
) -> ProcessingResult:
    """Stream a CSV/JSONL task snapshot; do not read the full export into memory."""
    report_id = str(uuid.uuid4())
    output_dir.mkdir(parents=True, exist_ok=True)
    temp_dir = Path(tempfile.mkdtemp(prefix=f".worksphere-{report_id}-", dir=output_dir))
    try:
        records_read = valid_records = invalid_records = 0
        validation_errors: list[dict[str, object]] = []

        # Keep only aggregate state; do not retain individual task rows.
        from .metrics import GroupMetrics
        from collections import defaultdict
        from datetime import datetime, timezone

        status_counts: dict[str, int] = defaultdict(int)
        priority_counts: dict[str, int] = defaultdict(int)
        assignees: dict[str, GroupMetrics] = defaultdict(GroupMetrics)
        projects: dict[str, GroupMetrics] = defaultdict(GroupMetrics)
        cycle_time_sum = 0.0
        cycle_time_count = 0
        # Fixed-size day histogram keeps median calculation bounded for very large exports.
        cycle_time_histogram = [0] * (36500 * 4 + 1)
        total = completed = overdue_count = unassigned = high_priority_open = 0
        completed_eligible = on_time_completed = 0
        today = as_of_date or date.today()

        overdue_path = temp_dir / "overdue-tasks.csv"
        with overdue_path.open("w", newline="", encoding="utf-8") as overdue_handle:
            overdue_writer = csv.writer(overdue_handle)
            overdue_writer.writerow(["task_id", "org_id", "project_id", "title", "status", "priority", "assignee_id", "due_date"])
            for line_number, row in _iter_dict_rows(source, input_format):
                records_read += 1
                try:
                    task = TaskRecord.model_validate(row)
                except ValidationError as exc:
                    invalid_records += 1
                    if len(validation_errors) < error_limit:
                        safe_errors = [
                        {"type": item.get("type"), "location": list(item.get("loc", ())),
                         "message": item.get("msg", "Invalid value.")}
                        for item in exc.errors(include_url=False)
                    ]
                    validation_errors.append({"line": line_number, "errors": safe_errors})
                    if strict:
                        raise ExportProcessingError(f"Invalid task record on line {line_number}.") from exc
                    continue

                valid_records += 1
                total += 1
                status_counts[task.status] += 1
                priority_counts[task.priority] += 1
                is_completed = task.status == "done"
                is_overdue = bool(task.due_date and task.due_date < today and not is_completed)
                is_high_open = task.priority in {"high", "urgent"} and not is_completed
                if is_completed:
                    completed += 1
                    if task.completed_at:
                        start = task.created_at if task.created_at.tzinfo else task.created_at.replace(tzinfo=timezone.utc)
                        end = task.completed_at if task.completed_at.tzinfo else task.completed_at.replace(tzinfo=timezone.utc)
                        duration_days = max(0.0, (end - start).total_seconds() / 86400)
                        cycle_time_sum += duration_days
                        cycle_time_count += 1
                        cycle_time_histogram[min(int(duration_days * 4), 36500 * 4)] += 1
                    if task.due_date:
                        completed_eligible += 1
                        if task.completed_at and task.completed_at.date() <= task.due_date:
                            on_time_completed += 1
                if is_overdue:
                    overdue_count += 1
                    overdue_writer.writerow([task.task_id, task.org_id, task.project_id, task.title, task.status,
                                             task.priority, task.assignee_id or "", task.due_date.isoformat() if task.due_date else ""])
                if not task.assignee_id:
                    unassigned += 1
                if is_high_open:
                    high_priority_open += 1
                for group_key, groups in ((task.assignee_id or "unassigned", assignees), (task.project_id, projects)):
                    group = groups[group_key]
                    group.total += 1
                    group.completed += int(is_completed)
                    group.overdue += int(is_overdue)
                    group.high_priority_open += int(is_high_open)

        if strict and invalid_records:
            raise ExportProcessingError("The export contains invalid task records.")

        median_cycle_time: float | None = None
        if cycle_time_count:
            middle_positions = {(cycle_time_count - 1) // 2, cycle_time_count // 2}
            seen = 0
            middle_values: list[int] = []
            for day_bucket, bucket_count in enumerate(cycle_time_histogram):
                if bucket_count:
                    for position in sorted(middle_positions):
                        if seen <= position < seen + bucket_count:
                            middle_values.append(day_bucket)
                    seen += bucket_count
                    if len(middle_values) == len(middle_positions):
                        break
            median_cycle_time = round((sum(middle_values) / len(middle_values)) / 4, 2)

        summary = AnalyticsMetrics(
            as_of_date=today.isoformat(), total_tasks=total, completed_tasks=completed,
            open_tasks=total - completed, overdue_tasks=overdue_count, unassigned_tasks=unassigned,
            high_priority_open_tasks=high_priority_open,
            completion_rate=round(completed / total * 100, 2) if total else 0.0,
            on_time_completion_rate=round(on_time_completed / completed_eligible * 100, 2) if completed_eligible else 0.0,
            average_cycle_time_days=round(cycle_time_sum / cycle_time_count, 2) if cycle_time_count else None,
            median_cycle_time_days=median_cycle_time,
            status_counts=dict(status_counts), priority_counts=dict(priority_counts),
            assignees={key: {"total": v.total, "completed": v.completed, "overdue": v.overdue,
                             "high_priority_open": v.high_priority_open, "completion_rate": v.completion_rate}
                       for key, v in sorted(assignees.items())},
            projects={key: {"total": v.total, "completed": v.completed, "overdue": v.overdue,
                            "high_priority_open": v.high_priority_open, "completion_rate": v.completion_rate}
                      for key, v in sorted(projects.items())},
        )
        (temp_dir / "summary.json").write_text(json.dumps({
            "report_id": report_id, "records_read": records_read, "valid_records": valid_records,
            "invalid_records": invalid_records, "validation_errors": validation_errors,
            "summary": summary.to_dict(),
        }, indent=2, default=str), encoding="utf-8")
        _write_group_csv(temp_dir / "assignee-metrics.csv", summary.assignees)
        _write_group_csv(temp_dir / "project-metrics.csv", summary.projects)

        final_dir = output_dir / report_id
        os.replace(temp_dir, final_dir)
        return ProcessingResult(report_id, summary, records_read, valid_records, invalid_records, validation_errors, final_dir)
    except Exception:
        import shutil
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise
