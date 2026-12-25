terraform {
  required_version = ">= 1.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
  # State contains generated secrets. Before the first apply, configure an encrypted,
  # access-controlled remote backend here (S3 with versioning and locking).
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Project = "buildlingo", Environment = var.environment, ManagedBy = "terraform" }
  }
}
