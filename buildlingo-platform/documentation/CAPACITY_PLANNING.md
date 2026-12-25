# Capacity planning

**What is proven: 1,000 simulated active users on one laptop. Nothing above that has been tested.**
Every larger figure here is arithmetic from that test. This document does not claim that BuildLingo
supports 10,000, 50,000, or 500,000 users.

## Terms

| Term | Meaning here |
|---|---|
| Registered users | Everyone with an account |
| Concurrent users | People using the app in the same few minutes |
| Requests per second (RPS) | API requests reaching Django. Artwork and scripts come from the CDN and are excluded |

## Measured on 2026-12-24

Setup: a 2019-class laptop (Intel i5-8257U, 1.4 GHz, 4 cores, 8 threads, 8 GB) running the load
generator, Gunicorn (4 workers × 4 threads), PostgreSQL 14, and Redis together. Each simulated user
waited 5 to 15 seconds between requests: 97% students, 3% instructors.

| | 100 users | 1,000 users, final 3 minutes |
|---|---|---|
| Requests per second | About 10 after sign-in | 99 |
| Median response | 32 ms (whole test) | 28 ms |
| 95th percentile | 560 ms (whole test; mostly sign-ins) | 150 ms typical, 250 ms worst |
| Failures | 0 of 799 | 3 of 42,771 over the whole 9-minute test |
| Django CPU | | About 1.8 threads |
| PostgreSQL CPU | | About 0.34 threads |

The three failures were connections closed in the same second, consistent with a web worker
recycling. Recycling has since been made about 20 times rarer; this change has not been load tested.

From these, the model uses:

- **18 ms of Django CPU** and **3.4 ms of PostgreSQL CPU** per request
- **210 ms of CPU** per sign-in, which is deliberate: slow hashing protects stolen passwords
- 2.5 KB average response, before compression
- 154 bytes stored per answer, and about 0.3 KB of Redis per session

## Assumptions

| Assumption | Value | Confidence |
|---|---|---|
| One cloud vCPU equals one thread of this laptop | 1 : 1 | Untested. Likely cautious |
| Servers are sized to run at 50% CPU | 50% | Standard headroom |
| Cost per request stays the same as data grows | Yes | **Weak.** Must be tested with a large database |
| About half of requests write to the database | Measured mix | Depends on real use |
| CDN absorbs no API requests | Cautious | Public searches would be partly cached |
| WebSockets | None | The app doesn't use them |
| Uploads | Only admins, occasional | Not a capacity factor |

## Three workloads

| | Normal | Peak | Extreme |
|---|---|---|---|
| Each person makes a request every | 30 s | 10 s (as tested) | 5 s |
| Share signing in within 15 minutes | 2% | 10% | 25% (classes starting together) |

### Requests and compute

| Concurrent users | Workload | RPS | Sign-ins/s | Django vCPU | PostgreSQL vCPU | Django connections |
|---|---|---|---|---|---|---|
| 1,000 | Normal | 33 | <1 | 1.2 | 0.2 | 10 |
| | Peak | 100 | <1 | 3.6 | 0.7 | 29 |
| | Extreme | 200 | <1 | 7.2 | 1.4 | 58 |
| 10,000 | Normal | 333 | <1 | 12 | 2.3 | 96 |
| | Peak | 1,000 | 1 | 36 | 6.8 | 289 |
| | Extreme | 2,000 | 3 | 72 | 14 | 579 |
| 50,000 | Normal | 1,667 | 1 | 60 | 11 | 478 |
| | Peak | 5,000 | 6 | 180 | 34 | 1,443 |
| | Extreme | 10,000 | 14 | 362 | 68 | 2,895 |
| 500,000 | Normal | 16,667 | 11 | 598 | 113 | 4,784 |
| | Peak | 50,000 | 56 | 1,803 | 340 | 14,427 |
| | Extreme | 100,000 | 139 | 3,618 | 680 | 28,947 |

vCPU = (RPS × 18 ms + sign-ins × 210 ms) ÷ 50%. Connections = 8 per vCPU (2 workers × 4 threads).

### Other resources at peak

| | 1,000 | 10,000 | 50,000 | 500,000 |
|---|---|---|---|---|
| Web tasks (AWS) | 4 × 1 vCPU | 18 × 2 vCPU | 90 × 2 vCPU | 451 × 4 vCPU |
| Workers | 1 | 2 | 2 | 6 |
| Redis for active sessions | <1 MB | 3 MB | 15 MB | 150 MB |
| API traffic, uncompressed | 0.25 MB/s | 2.5 MB/s | 12 MB/s | 125 MB/s |
| CDN per month* | 0.3 TB | 3 TB | 15 TB | 152 TB |
| New answers per month* | 28 million | 278 million | 1.4 billion | 14 billion |
| New answer storage per month* | 4 GB | 43 GB | 214 GB | 2.1 TB |

\* Assumes four peak hours each weekday (88 hours), one tenth of that activity at other times, and
2 MB of artwork and scripts per person-hour. Redis is sized for reliability and connections, not memory.

Workers only send email and clear old sessions, so they aren't a bottleneck. Two run for redundancy.

## Bottlenecks, in the order they appear

| # | Limit | Appears near | What to do |
|---|---|---|---|
| 1 | Sign-in bursts: each uses 210 ms of CPU | A few hundred people signing in within a minute on Tier 1 | Sessions last 14 days, which spreads sign-ins. Scale up before scheduled classes |
| 2 | Database connections | 10,000 | Transaction pooler: RDS Proxy or PgBouncer |
| 3 | Growth of the answer table | 50,000, within weeks | Monthly partitions and an archive |
| 4 | One database server for all writes | Between 50,000 and 500,000 | Redesign, below |
| 5 | Admin dashboard totals across all students | 100,000+ accounts | Calculate them in the background |

Instructor dashboards are not on this list because they read running totals, are paginated, and use a
fixed number of queries however large the class is. Reports stream in batches.

## Can it reach 500,000?

**Not as built.** Peak needs roughly 340 PostgreSQL vCPUs, and about half of the requests write. That
is more than one database server can provide, and read replicas don't help with writes. More web
servers would only move the queue to the database.

What would have to change:

1. **Accept answers through a queue** (SQS or Kafka) and save them in batches. The app can still grade
   immediately from cached content. This removes most individual writes.
2. **Split learner data across several databases by student.** Nearly every learner query already
   belongs to one student. Instructor views would need a separate reporting copy.
3. **Send dashboards and reports to that reporting copy.**
4. **Raise AWS account limits** for Fargate, load balancers, and WAF well ahead of time.

Expect this to be a project of several months for an experienced team. Don't start until real use is
in the tens of thousands.

## How to prove a larger number

Test each step on staging, with a database filled to the expected size, and stop at the first failure.

| Profile | Minimum setup |
|---|---|
| 100, 1,000 | One machine. **Done on a laptop**; repeat on staging |
| 10,000 | Tier 2; 2 to 4 load generators |
| 50,000 | Tier 2, larger database; about 10 load generators |
| 100,000 | After items 1 to 3 in the bottleneck table |
| 500,000 | After the redesign; about 100 load generators; AWS notified in advance |

A step passes when p95 stays below 500 ms, errors stay below 0.1%, CPU stays below 60%, and removing
one web server and failing over the database cause no lasting errors. See
[`load-testing/README.md`](../load-testing/README.md).

## Partial failures

See "When something fails" in [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md#when-something-fails).
