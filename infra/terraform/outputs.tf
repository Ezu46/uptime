output "app_public_ip" {
  description = "Only public VM endpoint."
  value       = yandex_vpc_address.app.external_ipv4_address[0].address
}

output "runner_private_ip" {
  value = local.runner_ip
}

output "ssh_commands" {
  description = "SSH commands become available after administrator CIDRs are configured."
  value = length(var.admin_ipv4_cidrs) == 0 ? null : {
    app    = "ssh deploy@${yandex_vpc_address.app.external_ipv4_address[0].address}"
    runner = "ssh -J deploy@${yandex_vpc_address.app.external_ipv4_address[0].address} deploy@${local.runner_ip}"
  }
}

output "registry_repositories" {
  value = { for name, repository in yandex_container_repository.images : name => "cr.yandex/${repository.name}" }
}

output "backup_bucket" {
  value = yandex_storage_bucket.backups.bucket
}

output "app_url" {
  description = "Future website URL; application/TLS deployment and DNS delegation are separate."
  value       = var.domain_name == null ? null : "https://${var.domain_name}"
}

output "budget_estimate" {
  description = "31-day estimate including VAT: total_rub is the new project, cloud_total_rub also includes existing resources. Not a billing cap."
  value = {
    checked_on       = local.pricing_snapshot.checked_on
    total_rub        = tonumber(format("%.2f", local.estimated_monthly_rub))
    existing_rub     = var.existing_monthly_cost_rub
    cloud_total_rub  = tonumber(format("%.2f", local.estimated_cloud_monthly_rub))
    cloud_budget_rub = var.monthly_budget_rub
    remaining_rub    = tonumber(format("%.2f", var.monthly_budget_rub - local.estimated_cloud_monthly_rub))
    items_rub        = { for item, cost in local.budget_items : item => tonumber(format("%.2f", cost)) }
  }
}
