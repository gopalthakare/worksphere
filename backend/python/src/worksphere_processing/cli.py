from __future__ import annotations

import argparse
import json
from datetime import date
from pathlib import Path

from .streaming import process_task_export


def main() -> None:
    parser = argparse.ArgumentParser(description="Stream and summarize a WorkSphere task export.")
    parser.add_argument("input", type=Path, help="CSV or JSONL task export")
    parser.add_argument("--format", choices=["csv", "jsonl"], required=True)
    parser.add_argument("--output", type=Path, default=Path("./worksphere-reports"))
    parser.add_argument("--as-of", type=date.fromisoformat, default=None)
    parser.add_argument("--strict", action="store_true", help="Fail on the first invalid task row")
    args = parser.parse_args()

    with args.input.open("r", encoding="utf-8-sig", newline="") as source:
        result = process_task_export(source, input_format=args.format, output_dir=args.output,
                                     as_of_date=args.as_of, strict=args.strict)
    print(json.dumps(result.to_dict(), indent=2, default=str))


if __name__ == "__main__":
    main()
