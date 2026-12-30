from rest_framework import serializers
from standards.models import Standard
from .models import AssessmentItem, Item, Skill, Topic


class SkillSerializer(serializers.ModelSerializer):
    topic_name = serializers.CharField(source="topic.name", read_only=True)

    class Meta:
        model = Skill
        fields = ["id", "topic", "topic_name", "name"]


class TopicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Topic
        fields = ["id", "name"]


class TopicTreeSerializer(serializers.ModelSerializer):
    skills = SkillSerializer(many=True, read_only=True)

    class Meta:
        model = Topic
        fields = ["id", "name", "skills"]


class ItemSerializer(serializers.ModelSerializer):
    standards = serializers.SlugRelatedField(
        many=True,
        slug_field="code",
        queryset=Standard.objects.all(),
        required=False,
    )
    skills = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Skill.objects.select_related("topic"),
        required=False,
    )
    skill_details = SkillSerializer(source="skills", many=True, read_only=True)

    class Meta:
        model = Item
        fields = [
            "id",
            "stimulus",
            "prompt",
            "options",
            "supported_interaction_types",
            "correct_response",
            "standards",
            "skills",
            "skill_details",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "skill_details"]


class StudentAssessmentItemSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(source="item.id", read_only=True)
    assessment_item_id = serializers.UUIDField(source="id", read_only=True)
    stimulus = serializers.JSONField(source="item.stimulus", read_only=True)
    prompt = serializers.JSONField(source="item.prompt", read_only=True)
    options = serializers.JSONField(source="item.options", read_only=True)
    class Meta:
        model = AssessmentItem
        fields = [
            "id",
            "assessment_item_id",
            "order",
            "interaction_type",
            "calculators",
            "stimulus",
            "prompt",
            "options",
            "max_points",
        ]
        read_only_fields = fields


class AnalyticsSummarySerializer(serializers.Serializer):
    count = serializers.IntegerField()
    mean = serializers.FloatField(allow_null=True)
    median = serializers.FloatField(allow_null=True)
    min = serializers.FloatField(allow_null=True)
    max = serializers.FloatField(allow_null=True)


class AnalyticsHistogramBucketSerializer(serializers.Serializer):
    label = serializers.CharField()
    count = serializers.IntegerField()


class AnalyticsItemStatSerializer(serializers.Serializer):
    assessment_item_id = serializers.UUIDField()
    item_id = serializers.UUIDField()
    order = serializers.IntegerField()
    interaction_type = serializers.CharField()
    prompt = serializers.JSONField()
    max_points = serializers.FloatField()
    response_count = serializers.IntegerField()
    avg_score = serializers.FloatField(allow_null=True)
    pct_correct = serializers.FloatField(allow_null=True)


class AnalyticsAttemptRowSerializer(serializers.Serializer):
    attempt_id = serializers.UUIDField()
    player_id = serializers.UUIDField()
    pseudonym = serializers.CharField(allow_null=True, allow_blank=True)
    status = serializers.CharField()
    answered_count = serializers.IntegerField()
    total_items = serializers.IntegerField()
    total_score = serializers.FloatField(allow_null=True)
    total_max = serializers.FloatField()


class AssessmentAnalyticsSerializer(serializers.Serializer):
    assessment_id = serializers.UUIDField()
    summary = AnalyticsSummarySerializer()
    histogram = AnalyticsHistogramBucketSerializer(many=True)
    items = AnalyticsItemStatSerializer(many=True)
    attempts = AnalyticsAttemptRowSerializer(many=True)
