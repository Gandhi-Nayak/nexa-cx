import json
import redis
from .config import settings


client = redis.from_url(settings.redis_url, decode_responses=True)


def publish(event_type: str, payload: dict):
    client.xadd(settings.redis_stream, {"type": event_type, "payload": json.dumps(payload)})
