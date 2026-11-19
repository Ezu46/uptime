resource "yandex_iam_service_account" "app" {
  name        = "${var.name_prefix}-app"
  folder_id   = var.folder_id
  description = "App: read images and upload/read backups; no cloud administration"
}

resource "yandex_iam_service_account" "runner" {
  name        = "${var.name_prefix}-runner"
  folder_id   = var.folder_id
  description = "Runner host: pull approved images only"
}

# Resource-scoped bindings, not folder-wide editor roles.
resource "yandex_container_registry_iam_binding" "pullers" {
  registry_id = yandex_container_registry.main.id
  role        = "container-registry.images.puller"
  members = [
    "serviceAccount:${yandex_iam_service_account.app.id}",
    "serviceAccount:${yandex_iam_service_account.runner.id}"
  ]
}

resource "yandex_storage_bucket_iam_binding" "backup_writer" {
  bucket  = yandex_storage_bucket.backups.bucket
  role    = "storage.uploader"
  members = ["serviceAccount:${yandex_iam_service_account.app.id}"]
}
