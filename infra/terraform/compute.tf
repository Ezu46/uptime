resource "yandex_compute_disk" "app" {
  name      = "${var.name_prefix}-app-boot"
  folder_id = var.folder_id
  zone      = var.zone
  type      = "network-ssd"
  size      = var.app_size.disk_gib
  image_id  = var.os_image_id
  labels    = local.labels

  lifecycle {
    prevent_destroy = true
  }
}

resource "yandex_compute_instance" "app" {
  name                      = "${var.name_prefix}-app"
  folder_id                 = var.folder_id
  zone                      = var.zone
  platform_id               = "standard-v3"
  allow_stopping_for_update = false
  service_account_id        = yandex_iam_service_account.app.id
  labels                    = local.labels

  resources {
    cores         = var.app_size.cores
    memory        = var.app_size.memory_gib
    core_fraction = 100
  }
  scheduling_policy {
    preemptible = false
  }
  boot_disk {
    disk_id     = yandex_compute_disk.app.id
    auto_delete = false
  }
  network_interface {
    subnet_id          = yandex_vpc_subnet.app.id
    ip_address         = local.app_ip
    nat                = true
    nat_ip_address     = yandex_vpc_address.app.external_ipv4_address[0].address
    security_group_ids = [yandex_vpc_security_group.app.id]
  }
  metadata = {
    "serial-port-enable" = "0"
    "user-data"          = local.app_cloud_init
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "yandex_compute_instance" "runner" {
  name                      = "${var.name_prefix}-runner"
  folder_id                 = var.folder_id
  zone                      = var.zone
  platform_id               = "standard-v3"
  allow_stopping_for_update = false
  service_account_id        = yandex_iam_service_account.runner.id
  labels                    = local.labels

  resources {
    cores         = var.runner_size.cores
    memory        = var.runner_size.memory_gib
    core_fraction = 100
  }
  scheduling_policy {
    preemptible = false
  }
  boot_disk {
    auto_delete = true
    initialize_params {
      name     = "${var.name_prefix}-runner-boot"
      image_id = var.os_image_id
      size     = var.runner_size.disk_gib
      type     = "network-ssd"
    }
  }
  network_interface {
    subnet_id          = yandex_vpc_subnet.runner.id
    ip_address         = local.runner_ip
    nat                = false
    security_group_ids = [yandex_vpc_security_group.runner.id]
  }
  metadata = {
    "serial-port-enable" = "0"
    "user-data"          = local.runner_cloud_init
  }
}
