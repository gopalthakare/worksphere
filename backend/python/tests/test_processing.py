from __future__ import annotations

import io
import json
from datetime import date
from pathlib import Path

import pytest

from worksphere_processing.metrics import calculate_metrics
from worksphere_processing.models import TaskRecord
from worksphere_processing.streaming import ExportProcessingError, process_task_export
from worksphere_processing.cli import main as cli_main


AS_OF = date(2026, 12, 5)


def task(**overrides):
    base = {
        "task_id": "t-1", "org_id": "org-1", "project_id": "project-1", "title": "Ship API",
        "status": "done", "priority": "high", "assignee_id": "user-1", "due_date": "2026-12-04",
        "created_at": "2026-12-01T09:00:00Z", "completed_at": "2026-12-03T09:00:00Z",
    }
    base.update(overrides)
    return TaskRecord.model_validate(base)


def test_metrics_calculate_completion_overdue_and_cycle_time():
    completed = task()
    overdue = task(task_id="t-2", status="in_progress", due_date="2026-12-01", completed_at=None,
                   priority="urgent", assignee_id="user-2")
    metrics = calculate_metrics([completed, overdue], as_of_date=AS_OF)
    assert metrics.total_tasks == 2
    assert metrics.completed_tasks == 1
    assert metrics.overdue_tasks == 1
    assert metrics.completion_rate == 50.0
    assert metrics.average_cycle_time_days == 2.0
    assert metrics.on_time_completion_rate == 100.0
    assert metrics.assignees["user-2"]["overdue"] == 1


def test_csv_export_streams_and_generates_csv_json_reports(tmp_path: Path):
    csv_text = (
        "task_id,org_id,project_id,title,status,priority,assignee_id,due_date,created_at,completed_at\n"
        "t-1,org-1,p-1,Ship API,done,high,u-1,2026-12-04,2026-12-01T09:00:00Z,2026-12-03T09:00:00Z\n"
        "t-2,org-1,p-1,Fix bug,in_progress,urgent,u-2,2026-12-01,2026-11-30T09:00:00Z,\n"
    )
    result = process_task_export(io.StringIO(csv_text), input_format="csv", output_dir=tmp_path, as_of_date=AS_OF)
    assert result.records_read == 2 and result.valid_records == 2 and result.invalid_records == 0
    assert result.summary.overdue_tasks == 1
    assert (result.output_dir / "summary.json").is_file()
    assert (result.output_dir / "assignee-metrics.csv").is_file()
    overdue = (result.output_dir / "overdue-tasks.csv").read_text()
    assert "t-2" in overdue and "t-1" not in overdue
    persisted = json.loads((result.output_dir / "summary.json").read_text())
    assert persisted["summary"]["total_tasks"] == 2


def test_jsonl_invalid_row_is_counted_without_aborting(tmp_path: Path):
    valid = task().model_dump(mode="json")
    invalid = {"task_id": "bad", "status": "impossible"}
    source = io.StringIO(json.dumps(valid) + "\n" + json.dumps(invalid) + "\n")
    result = process_task_export(source, input_format="jsonl", output_dir=tmp_path, as_of_date=AS_OF)
    assert result.records_read == 2
    assert result.valid_records == 1
    assert result.invalid_records == 1
    assert result.validation_errors[0]["line"] == 2


def test_strict_mode_rejects_invalid_records(tmp_path: Path):
    source = io.StringIO("task_id,org_id\nbad,org-1\n")
    with pytest.raises(ExportProcessingError, match="Invalid task record"):
        process_task_export(source, input_format="csv", output_dir=tmp_path, strict=True)


def test_invalid_completion_timestamp_is_rejected():
    with pytest.raises(ValueError):
        task(completed_at="2026-11-30T09:00:00Z")


def test_empty_export_returns_zero_metrics(tmp_path: Path):
    source = io.StringIO("task_id,org_id,project_id,title,status,created_at\n")
    result = process_task_export(source, input_format="csv", output_dir=tmp_path, as_of_date=AS_OF)
    assert result.valid_records == 0
    assert result.summary.total_tasks == 0
    assert result.summary.completion_rate == 0


def test_cli_processes_sample_file(tmp_path: Path, monkeypatch, capsys):
    sample = Path(__file__).resolve().parents[1] / "samples" / "task-export.csv"
    monkeypatch.setattr("sys.argv", ["worksphere-process-export", str(sample), "--format", "csv",
                                      "--output", str(tmp_path), "--as-of", "2026-12-05"])
    cli_main()
    output = json.loads(capsys.readouterr().out)
    assert output["valid_records"] == 4
    assert output["summary"]["completion_rate"] == 50.0
