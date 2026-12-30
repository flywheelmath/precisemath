# engine/views/item.py
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response

from ..filters import ItemFilter
from ..models import Item, Skill, Topic
from ..serializers import (
    ItemSerializer,
    SkillSerializer,
    TopicSerializer,
    TopicTreeSerializer,
)


@api_view(["GET"])
@permission_classes([IsAdminUser])
def topic_tree_view(request):
    topics = Topic.objects.prefetch_related("skills").all()
    return Response(TopicTreeSerializer(topics, many=True).data)


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def topics_view(request):
    if request.method == "GET":
        return Response(TopicSerializer(Topic.objects.all(), many=True).data)
    serializer = TopicSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def skills_view(request):
    if request.method == "GET":
        qs = Skill.objects.select_related("topic").all()
        topic_id = request.query_params.get("topic")
        if topic_id:
            qs = qs.filter(topic_id=topic_id)
        return Response(SkillSerializer(qs, many=True).data)
    serializer = SkillSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def items_view(request):
    if request.method == "GET":
        qs = Item.objects.prefetch_related("standards", "skills__topic").order_by("-created_at")
        filtered = ItemFilter(request.query_params, queryset=qs).qs
        return Response(ItemSerializer(filtered, many=True).data)
    serializer = ItemSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([IsAdminUser])
def item_detail_view(request, item_id):
    item = get_object_or_404(
        Item.objects.prefetch_related("standards", "skills__topic"), id=item_id
    )
    if request.method == "GET":
        return Response(ItemSerializer(item).data)
    if request.method == "PATCH":
        serializer = ItemSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
    item.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
