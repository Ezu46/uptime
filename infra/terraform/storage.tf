resource "yandex_storage_bucket" "backups" {
  bucket                = var.backup_bucket_name
  folder_id             = var.folder_id
  default_storage_class = "STANDARD"
  max_size              = 20 * 1024 * 1024 * 1024
  force_destroy         = false
  tags                  = local.labels

  anonymous_access_flags {
    read        = false
    list        = false
    config_read = false
  }
  versioning {
    enabled = true
  }
  lifecycle_rule {
    id = "hourly"
    filter { prefix = "hourly/" }
    enabled = true
    expiration { days = 1 }
    noncurrent_version_expiration { days = 1 }
  }
  lifecycle_rule {
    id = "daily"
    filter { prefix = "daily/" }
    enabled = true
    expiration { days = 7 }
    noncurrent_version_expiration { days = 1 }
  }
  lifecycle_rule {
    id = "housekeeping"
    # Omitted filter covers the whole bucket; the API drops an empty filter.
    enabled                                = true
    abort_incomplete_multipart_upload_days = 1
    expiration { expired_object_delete_marker = true }
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "yandex_storage_bucket_policy" "backups_tls" {
  bucket = yandex_storage_bucket.backups.bucket
  policy = jsonencode({
    Version = "2012-10-17"
    # Yandex checks policy after IAM/ACL; a deny-only policy rejects HTTPS too.
    # Name both authorized principals explicitly; never allow a wildcard principal.
    Statement = [{
      Sid       = "AllowAdministratorHTTPS"
      Effect    = "Allow"
      Principal = { CanonicalUser = var.storage_admin_subject_id }
      Action    = "s3:*"
      Resource  = ["arn:aws:s3:::${var.backup_bucket_name}", "arn:aws:s3:::${var.backup_bucket_name}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "true" } }
      }, {
      Sid       = "AllowApplicationBackupsHTTPS"
      Effect    = "Allow"
      Principal = { CanonicalUser = yandex_iam_service_account.app.id }
      Action = [
        "s3:GetObject", "s3:GetObjectVersion", "s3:PutObject", "s3:ListBucket",
        "s3:ListBucketVersions", "s3:GetBucketLocation", "s3:AbortMultipartUpload",
        "s3:ListBucketMultipartUploads", "s3:ListMultipartUploadParts"
      ]
      Resource  = ["arn:aws:s3:::${var.backup_bucket_name}", "arn:aws:s3:::${var.backup_bucket_name}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "true" } }
      }, {
      Sid       = "RequireTLS"
      Effect    = "Deny"
      Principal = "*"
      Action    = "s3:*"
      Resource  = ["arn:aws:s3:::${var.backup_bucket_name}", "arn:aws:s3:::${var.backup_bucket_name}/*"]
      Condition = { Bool = { "aws:SecureTransport" = "false" } }
    }]
  })
}
