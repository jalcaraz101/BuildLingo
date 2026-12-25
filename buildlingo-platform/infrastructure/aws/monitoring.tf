resource "aws_sns_topic" "alarms" {
  name = "${local.name}-alarms"
}
resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

locals {
  alb = { LoadBalancer = aws_lb.main.arn_suffix }
  db  = { DBClusterIdentifier = aws_rds_cluster.main.cluster_identifier }
  alarms = {
    server-errors = { namespace = "AWS/ApplicationELB", metric = "HTTPCode_Target_5XX_Count", statistic = "Sum", threshold = 25, dimensions = local.alb }
    slow-p95      = { namespace = "AWS/ApplicationELB", metric = "TargetResponseTime", statistic = "p95", threshold = 1, dimensions = local.alb }
    database-cpu  = { namespace = "AWS/RDS", metric = "CPUUtilization", statistic = "Average", threshold = 70, dimensions = local.db }
    cache-memory  = { namespace = "AWS/ElastiCache", metric = "DatabaseMemoryUsagePercentage", statistic = "Average", threshold = 75, dimensions = { CacheClusterId = "${local.name}-001" } }
  }
}
resource "aws_cloudwatch_metric_alarm" "main" {
  for_each            = local.alarms
  alarm_name          = "${local.name}-${each.key}"
  namespace           = each.value.namespace
  metric_name         = each.value.metric
  statistic           = substr(each.value.statistic, 0, 1) == "p" ? null : each.value.statistic
  extended_statistic  = substr(each.value.statistic, 0, 1) == "p" ? each.value.statistic : null
  dimensions          = each.value.dimensions
  comparison_operator = "GreaterThanThreshold"
  threshold           = each.value.threshold
  period              = 60
  evaluation_periods  = 5
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]
}

output "dns_records" {
  description = "Create these two records at your DNS provider."
  value = {
    (var.domain)           = aws_cloudfront_distribution.main.domain_name
    "origin.${var.domain}" = aws_lb.main.dns_name
  }
}
output "ecr_repository" {
  value = aws_ecr_repository.app.repository_url
}
