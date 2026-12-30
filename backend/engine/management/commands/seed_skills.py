from pathlib import Path
import yaml
from django.core.management.base import BaseCommand
from django.db import transaction
from engine.models import Skill, Topic


class Command(BaseCommand):
    help = "Seed Topic and Skill taxonomy from a YAML file."

    def add_arguments(self, parser):
        parser.add_argument("yaml_path", type=str)

    @transaction.atomic
    def handle(self, *args, **options):
        data = yaml.safe_load(Path(options["yaml_path"]).read_text(encoding="utf-8"))
        topic_count = 0
        skill_count = 0

        for topic_name, skill_names in data.items():
            topic, created = Topic.objects.get_or_create(name=topic_name.strip())
            if created:
                topic_count += 1
            for skill_name in skill_names or []:
                _, s_created = Skill.objects.get_or_create(
                    topic=topic, name=skill_name.strip()
                )
                if s_created:
                    skill_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {topic_count} new topics and {skill_count} new skills."
            )
        )
