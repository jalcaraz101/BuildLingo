resource "random_password" "db" {
  length  = 40
  special = false
}
resource "random_password" "cache" {
  length  = 40
  special = false
}
resource "random_password" "django" {
  length  = 64
  special = false
}

resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}
resource "aws_rds_cluster" "main" {
  cluster_identifier              = local.name
  engine                          = "aurora-postgresql"
  engine_version                  = "16"
  database_name                   = "buildlingo"
  master_username                 = "buildlingo"
  master_password                 = random_password.db.result
  db_subnet_group_name            = aws_db_subnet_group.main.name
  vpc_security_group_ids          = [aws_security_group.data.id]
  storage_type                    = var.db_storage_type
  storage_encrypted               = true
  backup_retention_period         = var.environment == "production" ? 14 : 3
  copy_tags_to_snapshot           = true
  deletion_protection             = var.environment == "production"
  skip_final_snapshot             = var.environment != "production"
  final_snapshot_identifier       = "${local.name}-final"
  enabled_cloudwatch_logs_exports = ["postgresql"]
}
resource "aws_rds_cluster_instance" "main" {
  count                        = var.db_instances
  identifier                   = "${local.name}-${count.index}"
  cluster_identifier           = aws_rds_cluster.main.id
  engine                       = aws_rds_cluster.main.engine
  instance_class               = var.db_instance_class
  performance_insights_enabled = true
}

resource "aws_db_proxy" "main" {
  count                  = var.db_proxy ? 1 : 0
  name                   = local.name
  engine_family          = "POSTGRESQL"
  role_arn               = aws_iam_role.db_proxy[0].arn
  vpc_subnet_ids         = aws_subnet.private[*].id
  vpc_security_group_ids = [aws_security_group.data.id]
  require_tls            = true
  auth {
    secret_arn = aws_secretsmanager_secret.db[0].arn
  }
}
resource "aws_db_proxy_default_target_group" "main" {
  count         = var.db_proxy ? 1 : 0
  db_proxy_name = aws_db_proxy.main[0].name
  connection_pool_config {
    max_connections_percent = 80
  }
}
resource "aws_db_proxy_target" "main" {
  count                 = var.db_proxy ? 1 : 0
  db_proxy_name         = aws_db_proxy.main[0].name
  target_group_name     = aws_db_proxy_default_target_group.main[0].name
  db_cluster_identifier = aws_rds_cluster.main.id
}
resource "aws_secretsmanager_secret" "db" {
  count = var.db_proxy ? 1 : 0
  name  = "${local.name}/db-proxy"
}
resource "aws_secretsmanager_secret_version" "db" {
  count     = var.db_proxy ? 1 : 0
  secret_id = aws_secretsmanager_secret.db[0].id
  secret_string = jsonencode({
    username = aws_rds_cluster.main.master_username
    password = random_password.db.result
  })
}
resource "aws_iam_role" "db_proxy" {
  count = var.db_proxy ? 1 : 0
  name  = "${local.name}-db-proxy"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "rds.amazonaws.com" } }]
  })
}
resource "aws_iam_role_policy" "db_proxy" {
  count = var.db_proxy ? 1 : 0
  role  = aws_iam_role.db_proxy[0].id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "secretsmanager:GetSecretValue", Resource = aws_secretsmanager_secret.db[0].arn }]
  })
}

resource "aws_elasticache_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}
resource "aws_elasticache_replication_group" "main" {
  replication_group_id       = local.name
  description                = "Sessions, cached content, rate limits, and the task queue"
  engine                     = "valkey"
  engine_version             = "8.0"
  node_type                  = var.cache_node_type
  num_cache_clusters         = var.cache_shards_replicas + 1
  automatic_failover_enabled = var.cache_shards_replicas > 0
  multi_az_enabled           = var.cache_shards_replicas > 0
  subnet_group_name          = aws_elasticache_subnet_group.main.name
  security_group_ids         = [aws_security_group.data.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  auth_token                 = random_password.cache.result
}

resource "aws_s3_bucket" "media" {
  bucket = "${local.name}-media-${data.aws_caller_identity.current.account_id}"
}
resource "aws_s3_bucket_public_access_block" "media" {
  bucket                  = aws_s3_bucket.media.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_versioning" "media" {
  bucket = aws_s3_bucket.media.id
  versioning_configuration {
    status = "Enabled"
  }
}
resource "aws_s3_bucket_policy" "media" {
  bucket = aws_s3_bucket.media.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "cloudfront.amazonaws.com" }
      Action    = "s3:GetObject"
      Resource  = "${aws_s3_bucket.media.arn}/media/*"
      Condition = { StringEquals = { "AWS:SourceArn" = aws_cloudfront_distribution.main.arn } }
    }]
  })
}

locals {
  db_host = var.db_proxy ? aws_db_proxy.main[0].endpoint : aws_rds_cluster.main.endpoint
}
resource "aws_secretsmanager_secret" "app" {
  name = "${local.name}/app"
}
resource "aws_secretsmanager_secret_version" "app" {
  secret_id = aws_secretsmanager_secret.app.id
  secret_string = jsonencode({
    DJANGO_SECRET_KEY   = random_password.django.result
    DATABASE_URL        = "postgres://buildlingo:${random_password.db.result}@${local.db_host}:5432/buildlingo?sslmode=require"
    REDIS_URL           = "rediss://:${random_password.cache.result}@${aws_elasticache_replication_group.main.primary_endpoint_address}:6379/0"
    EMAIL_HOST_USER     = ""
    EMAIL_HOST_PASSWORD = ""
  })
  lifecycle {
    # SMTP credentials are filled in by hand after the first apply.
    ignore_changes = [secret_string]
  }
}
