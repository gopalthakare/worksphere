from __future__ import annotations

import argparse
import csv
import tempfile
import time
import tracemalloc
from datetime import datetime, timedelta, timezone
from pathlib import Path

from worksphere_processing.streaming import process_task_export


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark WorkSphere streaming task export processing.")
    parser.add_argument("--rows", type=int, default=100_000)
    args = parser.parse_args()
    if args.rows < 1 or args.rows > 2_000_000:
        parser.error("--rows must be between 1 and 2,000,000")

    with tempfile.TemporaryDirectory(prefix="worksphere-benchmark-") as temp:
        root = Path(temp)
        source_path = root / "benchmark.csv"
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        with source_path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow(["task_id", "org_id", "project_id", "title", "status", "priority",
                             "assignee_id", "due_date", "created_at", "completed_at"])
            for index in range(args.rows):
                status = "done" if index % 3 == 0 else ("in_progress" if index % 3 == 1 else "todo")
                created = start + timedelta(minutes=index)
                completed = created + timedelta(days=2) if status == "done" else ""
                due = (created.date() + timedelta(days=1)).isoformat()
                writer.writerow([f"task-{index}", "org-benchmark", f"project-{index % 20}",
                                 f"Sample task {index}", status, "high" if index % 11 == 0 else "medium",
                                 f"user-{index % 50}" if index % 17 else "", due,
                                 created.isoformat(), completed.isoformat() if completed else ""])

        tracemalloc.start()
        started = time.perf_counter()
        with source_path.open("r", encoding="utf-8", newline="") as source:
            result = process_task_export(source, input_format="csv", output_dir=root / "reports")
        elapsed = time.perf_counter() - started
        _, peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        print(f"rows={result.records_read} valid={result.valid_records} invalid={result.invalid_records}")
        print(f"elapsed_seconds={elapsed:.3f} rows_per_second={result.valid_records / max(elapsed, 0.001):.0f}")
        print(f"python_peak_tracemalloc_mib={peak / (1024 * 1024):.2f}")
        print("Note: peak excludes operating-system page cache and native allocations outside tracemalloc.")


if __name__ == "__main__":
    main()
