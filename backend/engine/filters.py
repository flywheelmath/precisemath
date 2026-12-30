import django_filters
from django.db.models import Q
from .models import Item


class ItemFilter(django_filters.FilterSet):
    q = django_filters.CharFilter(method="filter_q")
    topic = django_filters.CharFilter(method="filter_topics")
    skill = django_filters.CharFilter(method="filter_skills")
    standard = django_filters.CharFilter(method="filter_standards")
    mode = django_filters.CharFilter(method="filter_modes")

    class Meta:
        model = Item
        fields = []

    def filter_q(self, queryset, name, value):
        return queryset.filter(
            Q(id__istartswith=value)
            | Q(prompt__en__icontains=value)
            | Q(prompt__es__icontains=value)
            | Q(stimulus__en__icontains=value)
            | Q(stimulus__es__icontains=value)
        )

    def filter_topics(self, queryset, name, value):
        ids_or_names = [t.strip() for t in value.split(",") if t.strip()]
        if all(t.isdigit() for t in ids_or_names):
            return queryset.filter(skills__topic_id__in=ids_or_names).distinct()
        return queryset.filter(skills__topic__name__in=ids_or_names).distinct()

    def filter_skills(self, queryset, name, value):
        ids_or_names = [s.strip() for s in value.split(",") if s.strip()]
        if all(s.isdigit() for s in ids_or_names):
            return queryset.filter(skills__id__in=ids_or_names).distinct()
        return queryset.filter(skills__name__in=ids_or_names).distinct()

    def filter_standards(self, queryset, name, value):
        codes = [c.strip() for c in value.split(",") if c.strip()]
        return queryset.filter(standards__code__in=codes).distinct()

    def filter_modes(self, queryset, name, value):
        modes = [m.strip() for m in value.split(",") if m.strip()]
        q = Q()
        for m in modes:
            q |= Q(supported_modes__contains=[m])
        return queryset.filter(q)
