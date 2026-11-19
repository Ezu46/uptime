resource "yandex_container_registry" "main" {
  name      = "${var.name_prefix}-images"
  folder_id = var.folder_id
  labels    = local.labels
}

resource "yandex_container_repository" "images" {
  for_each = toset(["app", "runner", "scenarios/nginx"])
  name     = "${yandex_container_registry.main.id}/${each.value}"
}

resource "yandex_container_repository_lifecycle_policy" "cleanup" {
  for_each      = yandex_container_repository.images
  name          = "cleanup-untagged"
  status        = "active"
  repository_id = each.value.id

  # Release/scenario images MUST retain a tag while referenced by an active version.
  # Deleting arbitrary old tagged images could break pinned scenario digests.
  rule {
    description   = "Delete untagged build remnants after 7 days; keep 5 newest"
    untagged      = true
    expire_period = "168h"
    retained_top  = 5
  }
}
