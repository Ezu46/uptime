# Every Yandex resource is mocked. These tests must never use live credentials.
mock_provider "yandex" {
  mock_resource "yandex_container_registry" {
    defaults = { id = "crp00000000000000000" }
  }
}

variables {
  cloud_id                  = "b1g00000000000000000"
  folder_id                 = "b1g11111111111111111"
  os_image_id               = "fd800000000000000000"
  ssh_public_key            = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA test-only"
  admin_ipv4_cidrs          = ["203.0.113.10/32"]
  backup_bucket_name        = "gs-test-backups-not-a-real-bucket"
  existing_monthly_cost_rub = 6608.60
  storage_admin_subject_id  = "aje00000000000000000"
}

run "private_runner_and_restricted_admin_access" {
  command = plan

  assert {
    condition = (
      yandex_compute_instance.app.network_interface[0].nat &&
      !yandex_compute_instance.runner.network_interface[0].nat &&
      length(yandex_compute_instance.runner.network_interface) == 1
    )
    error_message = "Only the app VM may have a public network interface."
  }
  assert {
    condition = toset([for rule in yandex_vpc_security_group.app.ingress : rule.port]) == toset([22, 80, 443]) && alltrue([
      for rule in yandex_vpc_security_group.app.ingress :
      rule.port == 22 ? toset(rule.v4_cidr_blocks) == toset(["203.0.113.10/32"]) : contains([80, 443], rule.port)
    ])
    error_message = "Public application ingress is limited to web traffic and the administrator SSH range."
  }
  assert {
    condition = alltrue([
      for rule in yandex_vpc_security_group.runner.ingress :
      contains([22, 8443], rule.port) && try(length(rule.v4_cidr_blocks), 0) == 0
    ])
    error_message = "Runner must not acquire CIDR-based public ingress or database/container ports."
  }
  assert {
    condition     = length(yandex_dns_zone.main) == 0 && output.budget_estimate.total_rub == 10773.38 && output.budget_estimate.cloud_total_rub == 17381.98 && output.budget_estimate.remaining_rub == 618.02
    error_message = "Without a domain no paid DNS zone should be created; the estimate should exclude DNS."
  }
}

run "empty_admin_ranges_disable_external_ssh" {
  command = plan
  variables {
    admin_ipv4_cidrs = []
  }

  assert {
    condition = (
      length(yandex_vpc_security_group.app.ingress) == 2 &&
      alltrue([
        for rule in yandex_vpc_security_group.app.ingress :
        rule.protocol == "TCP" && contains([80, 443], rule.port) &&
        toset(rule.v4_cidr_blocks) == toset(["0.0.0.0/0"])
      ])
    )
    error_message = "Without administrator CIDRs only HTTP/HTTPS may be exposed; no SSH rule should be created."
  }
  assert {
    condition     = output.ssh_commands == null
    error_message = "Do not advertise SSH commands while external administrator access is disabled."
  }
}

run "backups_and_runtime_permissions" {
  command = plan

  assert {
    condition = (
      !yandex_storage_bucket.backups.force_destroy &&
      yandex_storage_bucket.backups.versioning[0].enabled &&
      !one(yandex_storage_bucket.backups.anonymous_access_flags).read &&
      !one(yandex_storage_bucket.backups.anonymous_access_flags).list &&
      !one(yandex_storage_bucket.backups.anonymous_access_flags).config_read &&
      yandex_storage_bucket.backups.max_size == 20 * 1024 * 1024 * 1024
    )
    error_message = "Backups must remain private, versioned, size-bounded and protected from forced deletion."
  }
  assert {
    condition = (
      yandex_storage_bucket_iam_binding.backup_writer.role == "storage.uploader" &&
      length(yandex_storage_bucket_iam_binding.backup_writer.members) == 1 &&
      yandex_container_registry_iam_binding.pullers.role == "container-registry.images.puller"
    )
    error_message = "Runtime identities may not gain backup deletion/configuration or image push privileges."
  }
  assert {
    condition = (
      !yandex_compute_instance.app.boot_disk[0].auto_delete &&
      !yandex_compute_instance.app.scheduling_policy[0].preemptible &&
      !yandex_compute_instance.runner.scheduling_policy[0].preemptible
    )
    error_message = "The database disk must survive VM deletion; beta VMs must not be preemptible."
  }
}

run "domain_and_full_budget" {
  command = plan
  variables {
    domain_name = "example.ru"
  }
  assert {
    condition = (
      length(yandex_dns_zone.main) == 1 &&
      yandex_dns_zone.main[0].zone == "example.ru." &&
      yandex_dns_recordset.app[0].type == "A" &&
      output.budget_estimate.total_rub == 10821.21 &&
      output.budget_estimate.cloud_total_rub == 17429.81 &&
      output.budget_estimate.remaining_rub == 570.19
    )
    error_message = "Adding DNS must preserve the approved monthly budget and create only the requested zone."
  }
}

run "reject_over_budget_resize" {
  command = plan
  variables {
    runner_size = { cores = 8, memory_gib = 16, disk_gib = 50 }
  }
  expect_failures = [terraform_data.budget_guard]
}

run "reject_combined_expenses_over_cloud_budget" {
  command = plan
  variables {
    existing_monthly_cost_rub = 8000
  }
  expect_failures = [terraform_data.budget_guard]
}

run "reject_negative_existing_expenses" {
  command = plan
  variables {
    existing_monthly_cost_rub = -1
  }
  expect_failures = [var.existing_monthly_cost_rub]
}

run "reject_public_ssh" {
  command = plan
  variables {
    admin_ipv4_cidrs = ["0.0.0.0/0"]
  }
  expect_failures = [var.admin_ipv4_cidrs]
}

run "reject_private_key_as_input" {
  command = plan
  variables {
    ssh_public_key = "-----BEGIN OPENSSH PRIVATE KEY-----"
  }
  expect_failures = [var.ssh_public_key]
}
