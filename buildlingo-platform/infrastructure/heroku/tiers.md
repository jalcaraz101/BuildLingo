# Heroku formations

Nothing here has been created. Prices are list prices read from Heroku's public API on 2026-12-24.
Dyno counts come from [CAPACITY_PLANNING.md](../../documentation/CAPACITY_PLANNING.md) and must be
confirmed by a load test before you rely on them.

| | Tier 1 (1,000) | Tier 2 (10,000) | Tier 2 (50,000) |
|---|---|---|---|
| Web dynos at peak | 4 × Standard-2X | 5 × Performance-L | 23 × Performance-L (above the default limit of 10) |
| Worker dynos | 1 × Standard-1X | 2 × Standard-2X | 2 × Standard-2X |
| PostgreSQL | standard-0, or premium-0 for failover | premium-5 | premium-8 |
| Key-Value Store | premium-0 | premium-7 | premium-9 |
| `WEB_CONCURRENCY` / `WEB_THREADS` | 2 / 4 | 16 / 4 | 16 / 4 |
| Connection pooling | None | Test near the 500-connection limit | Required: PgBouncer and `DB_TRANSACTION_POOLING=true` |
| Autoscaling | Not available on Standard dynos | By p95 response time | By p95 response time |

Tier 3 (500,000) is not recommended on Heroku. See CAPACITY_PLANNING.md.

Only one worker dyno may run `--beat`. For Tier 2, scale a separate worker process without it.
