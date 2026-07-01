output "bucket_name" {
  description = "Name of the provisioned log bucket."
  value       = aws_s3_bucket.logs.id
}

output "bucket_arn" {
  description = "ARN of the provisioned log bucket."
  value       = aws_s3_bucket.logs.arn
}
