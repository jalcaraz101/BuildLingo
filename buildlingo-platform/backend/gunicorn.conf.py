"""Web server settings. Every value can be tuned per environment."""

import os

bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"
workers = int(os.environ.get("WEB_CONCURRENCY", "2"))
worker_class = "gthread"
threads = int(os.environ.get("WEB_THREADS", "4"))
timeout = 30
graceful_timeout = 25
# Longer than the load balancer's 60 s idle timeout, so it never reuses a closing connection.
keepalive = 75
# Recycling closes idle connections, which can drop a request in flight, so do it rarely.
max_requests = 100_000
max_requests_jitter = 20_000
worker_tmp_dir = "/dev/shm" if os.path.isdir("/dev/shm") else None
errorlog = "-"
# Django writes one structured access line per API request.
accesslog = None
