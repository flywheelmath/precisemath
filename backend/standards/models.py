from django.db import models

class Standard(models.Model):
    code = models.CharField(max_length=32, primary_key=True)
    grade_level_code = models.CharField(max_length=8, db_index=True)
    category_code = models.CharField(max_length=8, blank=True, default="")
    domain_code = models.CharField(max_length=8, db_index=True)
    cluster_code = models.CharField(max_length=8)
    standard_counter = models.CharField(max_length=8)
    substandard_counter = models.CharField(max_length=8, blank=True, default="")
    description = models.TextField()

    prerequisites = models.ManyToManyField(
        "self",
        through="StandardDependency",
        symmetrical=False,
        related_name="unlocks",
    )

    class Meta:
        ordering = ["grade_level_code", "category_code", "domain_code", "cluster_code", "standard_counter", "substandard_counter"]

    def __str__(self) -> str:
        return self.code


class StandardDependency(models.Model):
    class Relationship(models.TextChoices):
        DEPENDENCY = "dependency", "Dependency"
        CONCEPTUAL = "conceptual connection", "Conceptual Connection"

    source = models.ForeignKey(
        Standard, on_delete=models.CASCADE, related_name="outgoing_edges"
    )
    target = models.ForeignKey(
        Standard, on_delete=models.CASCADE, related_name="incoming_edges"
    )
    relationship = models.CharField(
        max_length=32, choices=Relationship.choices, default=Relationship.DEPENDENCY
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["source", "target", "relationship"],
                name="unique_standard_dependency",
            )
        ]

    def __str__(self) -> str:
        return f"{self.source_id} -> {self.target_id} ({self.relationship})"
