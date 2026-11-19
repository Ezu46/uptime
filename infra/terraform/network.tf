resource "yandex_vpc_network" "main" {
  name      = "${var.name_prefix}-network"
  folder_id = var.folder_id
  labels    = local.labels
}

resource "yandex_vpc_gateway" "runner" {
  name      = "${var.name_prefix}-nat"
  folder_id = var.folder_id
  labels    = local.labels
  shared_egress_gateway {}
}

resource "yandex_vpc_route_table" "runner" {
  name       = "${var.name_prefix}-runner-egress"
  folder_id  = var.folder_id
  network_id = yandex_vpc_network.main.id
  labels     = local.labels
  static_route {
    destination_prefix = "0.0.0.0/0"
    gateway_id         = yandex_vpc_gateway.runner.id
  }
}

resource "yandex_vpc_subnet" "app" {
  name           = "${var.name_prefix}-app"
  folder_id      = var.folder_id
  zone           = var.zone
  network_id     = yandex_vpc_network.main.id
  v4_cidr_blocks = [local.app_cidr]
  labels         = local.labels
}

resource "yandex_vpc_subnet" "runner" {
  name           = "${var.name_prefix}-runner"
  folder_id      = var.folder_id
  zone           = var.zone
  network_id     = yandex_vpc_network.main.id
  v4_cidr_blocks = [local.runner_cidr]
  route_table_id = yandex_vpc_route_table.runner.id
  labels         = local.labels
}

resource "yandex_vpc_address" "app" {
  name      = "${var.name_prefix}-app-ip"
  folder_id = var.folder_id
  labels    = local.labels
  external_ipv4_address {
    zone_id = var.zone
  }
}

resource "yandex_vpc_security_group" "app" {
  name       = "${var.name_prefix}-app"
  folder_id  = var.folder_id
  network_id = yandex_vpc_network.main.id
  labels     = local.labels

  dynamic "ingress" {
    for_each = toset([80, 443])
    content {
      description    = "Public website and certificate validation"
      protocol       = "TCP"
      port           = ingress.value
      v4_cidr_blocks = ["0.0.0.0/0"]
    }
  }
  dynamic "ingress" {
    for_each = length(var.admin_ipv4_cidrs) > 0 ? [var.admin_ipv4_cidrs] : []
    content {
      description    = "Administrator SSH only"
      protocol       = "TCP"
      port           = 22
      v4_cidr_blocks = sort(tolist(ingress.value))
    }
  }
  dynamic "egress" {
    for_each = toset([22, 8443])
    content {
      description    = "Private runner: SSH jump and mTLS agent"
      protocol       = "TCP"
      port           = egress.value
      v4_cidr_blocks = ["${local.runner_ip}/32"]
    }
  }
  dynamic "egress" {
    for_each = toset([80, 443])
    content {
      description    = "Host updates, registry, backups and ACME"
      protocol       = "TCP"
      port           = egress.value
      v4_cidr_blocks = ["0.0.0.0/0"]
    }
  }
  dynamic "egress" {
    for_each = toset(["TCP", "UDP"])
    content {
      description    = "VPC DNS"
      protocol       = egress.value
      port           = 53
      v4_cidr_blocks = ["${cidrhost(local.app_cidr, 2)}/32"]
    }
  }
  egress {
    description    = "Host time synchronization"
    protocol       = "UDP"
    port           = 123
    v4_cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "yandex_vpc_security_group" "runner" {
  name       = "${var.name_prefix}-runner"
  folder_id  = var.folder_id
  network_id = yandex_vpc_network.main.id
  labels     = local.labels

  dynamic "ingress" {
    for_each = toset([22, 8443])
    content {
      description       = "Only the application VM may connect"
      protocol          = "TCP"
      port              = ingress.value
      security_group_id = yandex_vpc_security_group.app.id
    }
  }
  dynamic "egress" {
    for_each = toset([80, 443])
    content {
      description    = "Host updates and image pulls over NAT; app IPs blocked by host nftables"
      protocol       = "TCP"
      port           = egress.value
      v4_cidr_blocks = ["0.0.0.0/0"]
    }
  }
  dynamic "egress" {
    for_each = toset(["TCP", "UDP"])
    content {
      description    = "VPC DNS"
      protocol       = egress.value
      port           = 53
      v4_cidr_blocks = ["${cidrhost(local.runner_cidr, 2)}/32"]
    }
  }
  egress {
    description    = "Host time synchronization"
    protocol       = "UDP"
    port           = 123
    v4_cidr_blocks = ["0.0.0.0/0"]
  }
}
