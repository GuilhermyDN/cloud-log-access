# Terraform - test log bucket

Provisions a private S3 bucket for the log files.

```bash
cd infra/terraform
terraform init
terraform apply -var="bucket_name=my-unique-log-bucket"
```

The bucket blocks all public access on purpose - the application reaches it with
credentials, and end users only ever get short-lived pre-signed URLs.

> For a local run you don't need this: `docker compose up` starts MinIO and seeds
> the bucket automatically. This is here to show how the same bucket would be
> provisioned against real AWS.
