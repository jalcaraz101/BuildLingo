# 10,000-50,000 concurrent users. Confirm with load tests before relying on it.
web_cpu      = 2048
web_memory   = 4096
web_min      = 4
web_max      = 180
worker_count = 2
# Enough for about 10,000. Move to db.r8g.8xlarge before 50,000.
db_instance_class     = "db.r8g.2xlarge"
db_instances          = 2
db_storage_type       = "aurora-iopt1"
db_proxy              = true
cache_node_type       = "cache.r7g.large"
cache_shards_replicas = 1
nat_per_az            = true
