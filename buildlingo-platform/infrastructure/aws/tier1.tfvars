# 100-1,000 active users. Start here.
web_cpu               = 1024
web_memory            = 2048
web_min               = 2
web_max               = 8
worker_count          = 1
db_instance_class     = "db.t4g.medium"
db_instances          = 2
db_proxy              = false
cache_node_type       = "cache.t4g.small"
cache_shards_replicas = 1
nat_per_az            = false
