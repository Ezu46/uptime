locals {
  # Public RUB prices including VAT, checked 2026-09-21. Not live billing.
  pricing_snapshot = jsondecode(file("${path.module}/../../docs/pricing-snapshot-2026-09-21.json"))
  prices = {
    for sku in local.pricing_snapshot.skus : sku.sku => tonumber(sku.rates[length(sku.rates) - 1].unitPrice)
  }
  monthly_hours = 744
  budget_items = {
    compute = local.monthly_hours * sum([
      for size in values(local.vm_sizes) :
      size.cores * local.prices["compute.vm.cpu.c100.v3"] + size.memory_gib * local.prices["compute.vm.ram.v3"]
    ])
    disks     = local.monthly_hours * (var.app_size.disk_gib + var.runner_size.disk_gib) * local.prices["nbs.network-nvme.allocated"]
    public_ip = local.monthly_hours * local.prices["network.public_fips"]
    nat       = local.monthly_hours * local.prices["vpc.gateway.shared_egress_gateway.v1"]
    registry  = local.monthly_hours * 20 * local.prices["cr.bucket.used_space.standard.v2"]
    backups   = local.monthly_hours * 20 * local.prices["storage.bucket.used_space.standard"]
    dns       = var.domain_name == null ? 0 : local.monthly_hours * local.prices["dns.zones.v1"] + 0.1 * local.prices["dns.requests.public.authoritative.v1"]
    allowance = 500
  }
  estimated_monthly_rub       = sum(values(local.budget_items))
  estimated_cloud_monthly_rub = local.estimated_monthly_rub + var.existing_monthly_cost_rub
}

resource "terraform_data" "budget_guard" {
  input = local.estimated_cloud_monthly_rub
  lifecycle {
    precondition {
      condition     = local.estimated_cloud_monthly_rub <= var.monthly_budget_rub
      error_message = "The planned configuration plus existing_monthly_cost_rub exceeds the total cloud budget. Resize or review the estimates before applying."
    }
  }
}
