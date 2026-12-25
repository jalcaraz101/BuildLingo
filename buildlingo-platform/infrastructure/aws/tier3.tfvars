# 500,000 concurrent users. A hypothesis, not a tested capacity: see CAPACITY_PLANNING.md for the
# architecture changes that must come first.
web_cpu               = 4096
web_memory            = 8192
web_min               = 45
web_max               = 900
worker_count          = 6
db_instance_class     = "db.r8g.16xlarge"
db_instances          = 3
db_storage_type       = "aurora-iopt1"
db_proxy              = true
cache_node_type       = "cache.r7g.2xlarge"
cache_shards_replicas = 2
nat_per_az            = true
