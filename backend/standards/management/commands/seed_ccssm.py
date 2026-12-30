import json
from pathlib import Path
from django.core.management.base import BaseCommand
from django.db import transaction
from ...models import Standard, StandardDependency

def build_code(row: dict) -> str:
    head = f"{row['grade_level_code']}{row.get('category_code') or ''}"
    parts = [head, row["domain_code"], row["cluster_code"], row["standard_counter"]]
    if row.get("substandard_counter"):
        parts.append(row["substandard_counter"])
    return ".".join(parts)


class Command(BaseCommand):
    help = "Idempotently seed CCSSM standards and dependencies from JSON."

    def add_arguments(self, parser):
        parser.add_argument("data_dir", type=str)

    @transaction.atomic
    def handle(self, *args, **options):
        base = Path(options["data_dir"])
        std_rows = []
        for fname in ("ccssm-k8.json", "ccssm-hs.json"):
            payload = json.loads((base / fname).read_text(encoding="utf-8"))
            std_rows.extend(payload["standards"])

        known_codes = set()
        for row in std_rows:
            code = build_code(row)
            known_codes.add(code)
            Standard.objects.update_or_create(
                code=code,
                defaults={
                    "grade_level_code": row["grade_level_code"],
                    "category_code": row.get("category_code") or "",
                    "domain_code": row["domain_code"],
                    "cluster_code": row["cluster_code"],
                    "standard_counter": row["standard_counter"],
                    "substandard_counter": row.get("substandard_counter") or "",
                    "description": row["description"],
                },
            )

        deps = json.loads((base / "ccssm-dependencies.json").read_text(encoding="utf-8"))["dependencies"]
        missing = 0
        for edge in deps:
            src, tgt = edge["source"], edge["target"]
            if src not in known_codes or tgt not in known_codes:
                missing += 1
                continue
            StandardDependency.objects.get_or_create(
                source_id=src,
                target_id=tgt,
                relationship=edge["relationship"],
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(known_codes)} standards and {len(deps) - missing} edges ({missing} skipped)."
            )
        )
