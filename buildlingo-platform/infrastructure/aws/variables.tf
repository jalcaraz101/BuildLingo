variable "region" {
  type        = string
  default     = "us-east-1"
  description = "CloudFront certificates and WAF rules must live in us-east-1, so this stack expects it."
  validation {
    condition     = var.region == "us-east-1"
    error_message = "Deploy to us-east-1, or first split the CloudFront and WAF resources into their own provider."
  }
}
variable "environment" {
  type        = string
  description = "staging or production"
}
variable "domain" {
  type        = string
  description = "Public hostname, such as learn.example.org"
}
variable "certificate_arn" {
  type        = string
  description = "ACM certificate covering var.domain and origin.<var.domain>"
}
variable "image" {
  type        = string
  description = "Container image, pinned by digest"
}
variable "alarm_email" {
  type = string
}
variable "smtp" {
  type        = object({ host = string, from = string })
  description = "The SMTP user and password are added to Secrets Manager by hand, never here."
}

# Sizing: see tier1.tfvars, tier2.tfvars, tier3.tfvars.
variable "web_cpu" { type = number }
variable "web_memory" { type = number }
variable "web_min" { type = number }
variable "web_max" { type = number }
variable "worker_count" { type = number }
variable "db_instance_class" { type = string }
variable "db_instances" { type = number }
variable "db_storage_type" {
  type        = string
  default     = ""
  description = "\"aurora-iopt1\" for I/O-Optimized; empty for Standard"
}
variable "db_proxy" { type = bool }
variable "cache_node_type" { type = string }
variable "cache_shards_replicas" {
  type        = number
  description = "Replicas beside the primary node"
}
variable "nat_per_az" { type = bool }
