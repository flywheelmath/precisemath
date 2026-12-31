import json
import os
import re
import subprocess
import sys
from pathlib import Path

_MATH_PATTERN = re.compile(r"(\$\$.*?\$\$|\$.*?\$|\\\(.*?\\\)|\\\[.*?\\\])", re.DOTALL)
_TRANSLATE_CLI = Path(__file__).resolve().parent.parent / "translate_cli.py"


def translate_preserving_math(text: str, source: str = "en", target: str = "es") -> str:
    if not text.strip():
        return ""

    parts = _MATH_PATTERN.split(text)
    out: list[str] = []

    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            out.append(part)
            continue

        if not part:
            continue

        leading = part[: len(part) - len(part.lstrip())]
        trailing = part[len(part.rstrip()) :]
        core = part.strip()

        if not core or not any(ch.isalpha() for ch in core):
            out.append(part)
            continue

        proc = subprocess.run(
            [sys.executable, str(_TRANSLATE_CLI)],
            input=json.dumps({"text": core, "source": source, "target": target}),
            text=True,
            capture_output=True,
            timeout=30,
            env=os.environ.copy(),
        )
        if proc.returncode != 0:
            err = proc.stderr.strip() or proc.stdout.strip() or f"exit code {proc.returncode}"
            raise RuntimeError(err)

        raw_line = proc.stdout.strip().splitlines()[-1]
        translated = json.loads(raw_line)["translated"] or core
        out.append(f"{leading}{translated}{trailing}")

    return "".join(out)
