variable "region" {
  description = "AWS region for the test bucket."
  type        = string
  default     = "us-east-1"
}

variable "bucket_name" {
  description = "Globally unique name for the log bucket."
  type        = string
}
