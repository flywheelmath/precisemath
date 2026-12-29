import uuid
from django.core.exceptions import ObjectDoesNotExist
from ..models import Player
from ..utils.pseudonyms import generate_pseudonym


def resolve_player(request) -> Player:
    """
    Resolve an existing Player from an authenticated User (auto-provisioning
    if missing) or from an X-Guest-Token header. Raises ObjectDoesNotExist
    if no valid player is found.
    """
    if request.user and request.user.is_authenticated:
        player, _ = Player.objects.get_or_create(
            user=request.user,
            defaults={
                "is_guest": False,
                "pseudonym": generate_pseudonym(str(request.user.id)),
            },
        )
        return player

    guest_token = request.headers.get("X-Guest-Token")
    if not guest_token:
        raise ObjectDoesNotExist("No authentication or guest token provided.")

    return Player.objects.get(id=guest_token, is_guest=True)


def create_guest_player() -> Player:
    """Explicitly mint a new guest Player row on human intent."""
    seed = str(uuid.uuid4())
    return Player.objects.create(
        is_guest=True,
        is_staff=False,
        pseudonym=generate_pseudonym(seed),
    )
