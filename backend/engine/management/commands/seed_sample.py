import uuid
from django.core.management.base import BaseCommand
from django.db import transaction

from engine.models import Assessment, AssessmentItem, Item

# Deterministic UUIDs so re-running updates in place instead of duplicating rows.
ASSESSMENT_ID = uuid.UUID("11111111-1111-4111-8111-111111111100")

SAMPLE_ITEMS = [
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111101"),
        "interaction_type": AssessmentItem.InteractionType.MC,
        "scoring_strategy": "exact_match",
        "max_points": 1.0,
        "stimulus": {},
        "prompt": {
            "en": "Solve for x: 3x - 7 = 11",
            "es": "Resuelve para x: 3x - 7 = 11",
        },
        "options": [
            {"id": "a", "label": {"en": "x = 4", "es": "x = 4"}},
            {"id": "b", "label": {"en": "x = 6", "es": "x = 6"}},
            {"id": "c", "label": {"en": "x = 18", "es": "x = 18"}},
            {"id": "d", "label": {"en": "x = 3", "es": "x = 3"}},
        ],
        "supported_interaction_types": ["mc"],
        "correct_response": {"type": "mc", "choice_id": "b"},
    },
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111102"),
        "interaction_type": AssessmentItem.InteractionType.SATA,
        "scoring_strategy": "exact_match",
        "max_points": 1.0,
        "stimulus": {},
        "prompt": {
            "en": "Select all values of x that satisfy the inequality x + 4 > 9.",
            "es": "Selecciona todos los valores de x que satisfacen la desigualdad x + 4 > 9.",
        },
        "options": [
            {"id": "a", "label": {"en": "x = 3", "es": "x = 3"}},
            {"id": "b", "label": {"en": "x = 5", "es": "x = 5"}},
            {"id": "c", "label": {"en": "x = 6", "es": "x = 6"}},
            {"id": "d", "label": {"en": "x = 10", "es": "x = 10"}},
        ],
        "supported_interaction_types": ["sata"],
        "correct_response": {"type": "sata", "choice_ids": ["c", "d"]},
    },
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111103"),
        "interaction_type": AssessmentItem.InteractionType.NUMERICAL,
        "scoring_strategy": "numerical_tolerance",
        "max_points": 1.0,
        "stimulus": {},
        "prompt": {
            "en": "What is the slope of the line passing through (2, 3) and (6, 11)?",
            "es": "¿Cuál es la pendiente de la recta que pasa por (2, 3) y (6, 11)?",
        },
        "options": [],
        "supported_interaction_types": ["numerical"],
        "correct_response": {"value": 2, "tolerance": 0.001},
    },
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111104"),
        "interaction_type": AssessmentItem.InteractionType.CONSTRUCTED_RESPONSE,
        "scoring_strategy": "manual",
        "max_points": 2.0,
        "stimulus": {},
        "prompt": {
            "en": "Explain why the equation y = 2x + 5 represents a linear function.",
            "es": "Explica por qué la ecuación y = 2x + 5 representa una función lineal.",
        },
        "options": [],
        "supported_interaction_types": ["constructed_response"],
        "correct_response": {},
    },
]


class Command(BaseCommand):
    help = "Idempotently seed a sample Algebra 1 assessment (no graphing items)."

    @transaction.atomic
    def handle(self, *args, **options):
        assessment, _ = Assessment.objects.update_or_create(
            id=ASSESSMENT_ID,
            defaults={
                "title": {
                    "en": "Sample Algebra 1 Assessment",
                    "es": "Evaluación de muestra de Álgebra 1",
                },
                "item_ids": [str(spec["id"]) for spec in SAMPLE_ITEMS],
                "force_fullscreen": True,
                "lock_on_exit": False,
                "time_limit_seconds": None,
                "default_calculators": ["four_function", "scientific", "graphing"],
            },
        )

        for order, spec in enumerate(SAMPLE_ITEMS):
            item, _ = Item.objects.update_or_create(
                id=spec["id"],
                defaults={
                    "stimulus": spec["stimulus"],
                    "prompt": spec["prompt"],
                    "options": spec["options"],
                    "supported_interaction_types": spec["supported_interaction_types"],
                    "correct_response": spec["correct_response"],
                },
            )

            AssessmentItem.objects.update_or_create(
                assessment=assessment,
                order=order,
                defaults={
                    "item": item,
                    "interaction_type": spec["interaction_type"],
                    "scoring_strategy": spec["scoring_strategy"],
                    "max_points": spec["max_points"],
                    "calculators": spec.get(
                        "calculators",
                        assessment.default_calculators,
                    ),
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded assessment '{assessment}' with {len(SAMPLE_ITEMS)} items.\n"
                f"Assessment ID: {assessment.id}"
            )
        )
