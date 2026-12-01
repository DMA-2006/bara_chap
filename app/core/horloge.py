from datetime import UTC, datetime


def maintenant() -> datetime:
    return datetime.now(UTC)
