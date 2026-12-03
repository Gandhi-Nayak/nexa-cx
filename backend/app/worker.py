import json
import time
import redis
from .config import settings


def main():
    r = redis.from_url(settings.redis_url, decode_responses=True)
    group = "nexa-workers"
    consumer = "worker-1"

    try:
        r.xgroup_create(settings.redis_stream, group, id="0", mkstream=True)
    except redis.exceptions.ResponseError:
        pass

    print("NEXA Redis Stream worker started.")
    while True:
        records = r.xreadgroup(group, consumer, {settings.redis_stream: ">"}, count=10, block=5000)
        if not records:
            continue
        for _, entries in records:
            for message_id, data in entries:
                print("EVENT", message_id, data)
                r.xack(settings.redis_stream, group, message_id)
        time.sleep(0.1)


if __name__ == "__main__":
    main()
