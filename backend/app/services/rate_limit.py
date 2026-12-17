from collections import defaultdict
import threading
import time
from typing import Dict, List

from fastapi import HTTPException, Request, status


_LOCK = threading.Lock()
_BUCKETS: Dict[str, List[float]] = defaultdict(list)


def reset_rate_limits() -> None:
    """Clear in-memory rate-limit counters (used by automated tests)."""
    with _LOCK:
        _BUCKETS.clear()


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_rate_limit(
    bucket_key: str,
    *,
    max_requests: int,
    window_seconds: int,
) -> None:
    """Sliding-window rate limiter raising HTTP 429 when limit is exceeded."""
    now = time.monotonic()
    cutoff = now - window_seconds

    with _LOCK:
        timestamps = [ts for ts in _BUCKETS[bucket_key] if ts > cutoff]
        if len(timestamps) >= max_requests:
            retry_after = max(1, int((timestamps[0] + window_seconds) - now + 0.999))
            _BUCKETS[bucket_key] = timestamps
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many requests. Please try again in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )
        timestamps.append(now)
        _BUCKETS[bucket_key] = timestamps
