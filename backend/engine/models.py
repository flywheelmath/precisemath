import uuid
from django.conf import settings
from django.db import models


class Player(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="player",
    )
    domain_identifier = models.UUIDField(default=uuid.uuid4, unique=True, db_index=True)
    pseudonym = models.CharField(max_length=64)
    is_guest = models.BooleanField(default=False)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.pseudonym} ({'guest' if self.is_guest else 'user'})"


class Topic(models.Model):
    name = models.CharField(max_length=64, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Skill(models.Model):
    topic = models.ForeignKey(
        Topic, on_delete=models.PROTECT, related_name="skills"
    )
    name = models.CharField(max_length=64)

    class Meta:
        ordering = ["topic", "name"]
        unique_together = (("topic", "name"),)

    def __str__(self):
        return f"{self.topic.name}: {self.name}"


class Item(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    stimulus = models.JSONField(default=dict, blank=True)
    prompt = models.JSONField(default=dict)
    options = models.JSONField(default=list, blank=True)
    supported_interaction_types = models.JSONField(default=list)
    correct_response = models.JSONField(default=dict)
    standards = models.ManyToManyField("standards.Standard", blank=True, related_name="items")
    skills = models.ManyToManyField(Skill, blank=True, related_name="items")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Item {str(self.id)[:8]}"


class Assessment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.JSONField(default=dict)
    item_ids = models.JSONField(default=list)
    default_calculators = models.JSONField(default=list, blank=True)
    force_fullscreen = models.BooleanField(default=True)
    lock_on_exit = models.BooleanField(default=True)
    time_limit_seconds = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    is_public = models.BooleanField(default=False, db_index=True)

    def __str__(self):
        return self.title.get("en") or f"Assessment {str(self.id)[:8]}"


class AssessmentItem(models.Model):
    class InteractionType(models.TextChoices):
        MC = "mc", "Multiple Choice"
        SATA = "sata", "Select All That Apply"
        NUMERICAL = "numerical", "Numerical Input"
        CONSTRUCTED_RESPONSE = "constructed_response", "Constructed Response"
        GRAPH_PARABOLA = "graph_parabola", "Graph: Parabola"
        GRAPH_TRANSFORMATION = "graph_transformation", "Graph: Transformation"
        GRAPH_SYSTEM_INEQ = "graph_system_ineq", "Graph: System of Inequalities"
        GRAPH_ONE_VAR_INEQ = "graph_one_var_ineq", "Graph: One-Variable Inequality"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name="assessment_items")
    item = models.ForeignKey(Item, on_delete=models.CASCADE, related_name="placements")
    order = models.PositiveIntegerField(default=0)
    interaction_type = models.CharField(max_length=40, choices=InteractionType.choices)
    calculators = models.JSONField(default=list, blank=True)
    scoring_strategy = models.CharField(max_length=50, default="exact_match")
    max_points = models.FloatField(default=1.0)

    class Meta:
        ordering = ["order"]
        unique_together = ("assessment", "order")


class Attempt(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name="attempts")
    player = models.ForeignKey("engine.Player", on_delete=models.CASCADE, related_name="attempts")
    language = models.CharField(max_length=5, default="en")
    is_locked = models.BooleanField(default=False)
    lock_reason = models.CharField(max_length=100, blank=True, default="")
    submitted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ItemResponse(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    attempt = models.ForeignKey(Attempt, on_delete=models.CASCADE, related_name="item_responses")
    assessment_item = models.ForeignKey(AssessmentItem, on_delete=models.CASCADE, related_name="item_responses")
    item = models.ForeignKey(Item, on_delete=models.CASCADE, related_name="item_responses")
    interaction_type = models.CharField(max_length=40)
    scoring_strategy_used = models.CharField(max_length=50, blank=True, default="")
    payload = models.JSONField(default=dict)
    score = models.FloatField(null=True, blank=True)
    max_points = models.FloatField(default=1.0)
    needs_manual_grade = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("attempt", "assessment_item")


class Section(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    external_id = models.CharField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=120, blank=True, default="")
    teachers = models.ManyToManyField(
        Player, blank=True, related_name="taught_sections"
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name or self.external_id


class Enrollment(models.Model):
    section = models.ForeignKey(
        Section, on_delete=models.CASCADE, related_name="enrollments"
    )
    player = models.ForeignKey(
        Player, on_delete=models.CASCADE, related_name="enrollments"
    )
    is_active = models.BooleanField(default=True)
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = (("section", "player"),)

    def __str__(self):
        return f"{self.player_id} in {self.section.external_id}"


class Assignment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment = models.ForeignKey(
        Assessment, on_delete=models.CASCADE, related_name="assignments"
    )
    section = models.ForeignKey(
        Section,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="assignments",
    )
    assigned_players = models.ManyToManyField(
        Player, blank=True, related_name="direct_assignments"
    )
    opens_at = models.DateTimeField(null=True, blank=True)
    due_at = models.DateTimeField(null=True, blank=True)
    is_open = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        Player,
        on_delete=models.SET_NULL,
        null=True,
        related_name="created_assignments",
    )
    created_at = models.DateTimeField(auto_now_add=True)
