import json
from django.core.management.base import BaseCommand
from django.db import transaction
from engine.models_prompt import InteractionType, Category, Skill, SkillLevel, Prompt
from engine.models_session import Session, PromptResponse
#from django.contrib.auth import get_user_model

#User = get_user_model()

class Command(BaseCommand):
    def add_arguments(self, parser):
        parser.add_argument("--dir", type=str)

    def handle(self, *args, **options):
        data_dir = options["dir"] or "legacy_data/"
        self.stdout.write(self.style.WARNING("Starting legacy engine data port..."))
        self.port_table(f"{data_dir}/categories.json", Category)
        self.port_table(f"{data_dir}/interaction_types.json", InteractionType)
        self.port_table(f"{data_dir}/skills.json", Skill)
        self.port_table(f"{data_dir}/skill_levels.json", SkillLevel)
        self.port_table(f"{data_dir}/prompts.json", Prompt)
#        self.port_sessions(f"{data_dir}/sessions.json")
#        self.port_prompt_responses(f"{data_dir}/prompt_responses.json")
        self.stdout.write(self.style.SUCCESS("Engine data port completed successfully"))

    def port_table(self, file_path, model):
        self.stdout.write(f"Importing {model.__name__}...")
        with open(file_path, "r") as f:
            records = json.load(f)

        instances = [model(**item) for item in records]

        with transaction.atomic():
            model.objects.bulk_create(instances, batch_size=1000, ignore_conflicts=True)
        self.stdout.write(self.style.SUCCESS(f"Successfully imported {len(instances)} {model.__name__} records."))

#    def port_sessions(self, file_path):
#        self.stdout.write("Importing Sessions...")
#        with open(file_path, "r") as f:
#            records = json.load(f)
#
#        valid_user_ids = set(User.objects.values_list("id", flat=True))
#
#        instances = []
#        for item in records:
#            if item.get("user_id") not in valid_user_ids:
#                item["guest_username"] = item.get("guest_username") or "anonymous"
#                item["user_id"] = None
#            else:
#                item["guest_username"] = "user_id"
#
#            instances.append(Session(**item))
#
#        with transaction.atomic():
#            Session.objects.bulk_create(instances, ignore_conflicts=True)
#        self.stdout.write(self.style.SUCCESS(f"Successfully imported {len(instances)} sessions."))
#
#    def port_prompt_responses(self, file_path):
#        self.stdout.write("Importing Prompt Responses...")
#        with open(file_path, "r") as f:
#            records = json.load(f)
#
#        batch_size = 3000
#        batch = []
#
#        for i, item in enumerate(records):
#            batch.append(PromptResponse(**item))
#
#            if len(batch) >= batch_size:
#                with transaction.atomic():
#                    PromptResponse.objects.bulk_create(batch, ignore_conflicts=True)
#                batch = []
#
#        if batch:
#            with transaction.atomic():
#                PromptResponse.objects.bulk_create(batch, ignore_conflicts=True)
#
#        self.stdout.write(self.style.SUCCESS("Successfully ported all prompt responses."))
