# AWS and Heroku compared

## Recommendation

**Launch on AWS Tier 1**, at about $375 a month, if someone comfortable with AWS can look after it.

**If nobody can, launch on Heroku Tier 1**, at about $290 to $440 a month, and plan to move later. It
needs much less attention. The app runs from the same container on both, so moving is a matter of days.

What tips it towards AWS is Heroku's direction. On February 6, 2026, Heroku announced a "sustaining
engineering model" focused on stability, security, and support rather than new capabilities
([Heroku](https://www.heroku.com/blog/an-update-on-heroku/)). News reports say it also stopped
offering Enterprise contracts to new customers
([The Register](https://www.theregister.com/2026/02/09/heroku_freeze/)). It is not shutting down, but
it is a weaker base for a platform meant to grow for years.

Don't pay for Tier 2 or 3 until measured use calls for it.

## Comparison

| Category | AWS | Heroku |
|---|---|---|
| Initial setup | One to three days with the included Terraform | A few hours |
| Deployment complexity | Moderate: image, migration task, service update | Low: `git push` |
| Infrastructure management | You own networking, permissions, and upgrades | Mostly handled for you |
| Managed PostgreSQL | Aurora: failover, 14-day point-in-time recovery, replicas, sizes far beyond need | Good; failover on Premium plans; 500-connection limit |
| Redis | ElastiCache for Valkey, verified encryption | Key-Value Store; self-signed certificates |
| Horizontal scaling | Automatic on any size | Automatic only on Performance dynos; default limit of 10 per process type |
| 500K concurrency planning | Possible after the redesign in CAPACITY_PLANNING.md | Not realistic |
| High availability | Three zones, automatic failover | Handled within a region; database failover needs Premium |
| Monitoring | CloudWatch logs, metrics, and alarms (included in the Terraform) | Basic metrics; add-ons for logs and alerts |
| Security controls | Private network, firewall, per-service permissions, secrets manager | Good defaults; private networking costs more |
| Monthly operating cost | Slightly more parts to pay for; lower compute prices | Simple prices; no CDN or firewall included |
| Long-term flexibility | High | Limited, and unlikely to grow |

## Architectures

### AWS

```mermaid
flowchart LR
  U[Browser] --> CF[CloudFront + WAF]
  CF --> ALB[Load balancer]
  CF --> S3[(S3 uploads)]
  subgraph VPC, three zones
    ALB --> WEB[Fargate: web, autoscaled]
    WEB --> PX[RDS Proxy: Tier 2 and up]
    PX --> DB[(Aurora PostgreSQL + standby)]
    WEB --> RD[(ElastiCache Valkey + replica)]
    RD --> WK[Fargate: worker, scheduler]
    WK --> PX
  end
```

| | Tier 1: 100–1,000 | Tier 2: 10,000–50,000 | Tier 3: 500,000 (unproven) |
|---|---|---|---|
| Web | 2–8 tasks, 1 vCPU | 4–180 tasks, 2 vCPU | 45–900 tasks, 4 vCPU |
| Database | db.t4g.medium + standby | db.r8g.2xlarge, then 8xlarge, + standby | Split by student across several clusters |
| Pooling | Not needed | RDS Proxy | RDS Proxy |
| Cache | t4g.small + replica | r7g.large, then xlarge, + replica | Several clusters |
| Network | One NAT gateway | One per zone | One per zone |
| Scaling rule | 50% average CPU | Same, plus scheduled scaling before classes | Same |
| Main bottleneck | Sign-in bursts | Database writes, answer growth | Everything in CAPACITY_PLANNING.md |
| Operations | A few hours a month | Part-time specialist | Dedicated team |

Alternatives considered: EC2 or EKS would lower compute cost at high scale but add servers or a
Kubernetes cluster to maintain. Lambda suits this app poorly because of database connections. SQS
isn't needed for the few background jobs today, but is the right choice for Tier 3's answer queue.
The app container also serves the React files, which CloudFront caches, so there is no separate S3
website to deploy and keep in step.

### Heroku

```mermaid
flowchart LR
  U[Browser] --> CDN[CDN: recommended from Tier 2]
  CDN --> RT[Heroku router]
  RT --> WD[Web dynos: Gunicorn]
  WD --> PB[PgBouncer: at 50,000]
  PB --> PG[(Heroku Postgres)]
  WD --> KV[(Key-Value Store)]
  KV --> WK[Worker dynos]
  WD --> S3[(S3 uploads)]
```

| | Tier 1: 100–1,000 | Tier 2: 10,000 | Tier 2: 50,000 |
|---|---|---|---|
| Web at peak | 4 × Standard-2X | 5 × Performance-L | 23 × Performance-L |
| Database | standard-0 or premium-0 | premium-5 | premium-8 |
| Main limits | No autoscaling; shared CPU | Close to 500 connections | Needs a raised dyno limit and PgBouncer |

**Heroku at 500,000:** about 227 Performance-L dynos at peak against a default limit of 10 per
process, about 14,400 app connections against a limit of 500, and a need for about 340 database vCPUs
that no single plan provides. Adding dynos solves none of the database problems. Move to AWS well before this.

## Monthly cost

### How to read these numbers

| Kind | Status |
|---|---|
| **Provider prices** | Actual list prices, read on 2026-12-24 from the [AWS Price List](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json) (us-east-1, on demand) and Heroku's public API. The NAT gateway price is from [AWS's VPC pricing](https://aws.amazon.com/vpc/pricing/) |
| **Quantities** | Estimates from CAPACITY_PLANNING.md, based on a laptop test |
| **Usage** | Assumes four peak hours each weekday and one tenth of that load otherwise |
| **Engineering time** | A judgement, shown separately |

Not included: tax, support plans, email, domain, staging, log storage, extra backups, and data
passing through NAT gateways. One-year AWS commitments would lower the compute and database lines.

### AWS

| | 1,000 | 10,000 | 50,000 | 500,000* |
|---|---|---|---|---|
| Web (Fargate) | $64 | $216 | $1,088 | $10,900 |
| Workers and scheduler | $22 | $36 | $36 | $94 |
| Database | $107 | $2,097 | $8,386 | $100,600 |
| Database pooling | | $175 | $701 | $8,400 |
| Cache | $37 | $256 | $510 | $3,100 |
| Load balancer and NAT | $50 | $122 | $147 | $430 |
| **Varies with use:** CDN bandwidth | $0 (within 1 TB free) | $172 | $1,187 | $10,100 |
| **Varies with use:** CDN and firewall requests | $96 | $885 | $4,392 | $43,800 |
| **Varies with use:** new answer storage, first month | <$1 | $10 | $48 | $480 |
| **Total** | **About $375** | **About $4,000** | **About $16,500** | **Roughly $180,000** |

\* A rough order of magnitude for a design that does not exist yet: six split databases with standbys.
At that size, prices are negotiated.

### Heroku

| | 1,000 | 10,000 | 50,000 |
|---|---|---|---|
| Web dynos | $200 | $1,180 | $2,400 |
| Workers | $25 | $100 | $100 |
| Database | $50 (standard-0) or $200 (premium-0, with failover) | $2,500 | $8,500 |
| Key-Value Store | $15 | $750 | $1,450 |
| **Varies with use:** CDN bandwidth, at CloudFront prices | | $172 | $1,187 |
| **Total** | **$290 to $440** | **About $4,700** | **About $13,600** |

This assumes a Performance-L dyno provides 8 vCPUs, and a Standard-2X dyno provides about one. Confirm
both by testing. Heroku's 50,000 total looks lower mainly because it includes no firewall or CDN
request charges; adding the same protection would bring the two close together.

### Engineering and maintenance (assumptions, not quotes)

| | AWS | Heroku |
|---|---|---|
| First setup | 3–5 days | 1 day |
| Tier 1 upkeep | 6–10 hours a month | 2–4 hours a month |
| Tier 2 upkeep | 40–80 hours a month | 20–40 hours a month |
| Tier 3 | Several full-time engineers | Not applicable |

At $100 an hour, Tier 1 upkeep costs more than the hosting on either platform. That is why Heroku is a
reasonable first choice when no one has AWS experience, even at a similar price.

## Moving from Heroku to AWS

| Signal to start | Evidence to look at |
|---|---|
| Regular peaks above 5,000 concurrent users | Request logs |
| More than 5 Performance dynos at peak | Heroku metrics |
| More than 300 database connections | Database metrics |
| Heroku announces changes to a service in use | Announcements |

1. Build the AWS stack with Terraform and load test it.
2. Rehearse copying a database backup, and time it.
3. Copy uploaded images, if they aren't already in S3.
4. Choose a quiet hour: pause Heroku, take a final backup, restore it to Aurora, and compare row counts.
5. Point the domain at CloudFront. Keep Heroku paused and unchanged for a week as a way back.
