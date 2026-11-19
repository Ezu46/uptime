locals {
  labels = {
    project     = "grustnye-servery"
    environment = "beta"
    managed-by  = "terraform"
  }

  app_cidr    = "10.77.0.0/24"
  runner_cidr = "10.77.1.0/24"
  app_ip      = cidrhost(local.app_cidr, 10)
  runner_ip   = cidrhost(local.runner_cidr, 10)

  # No per-session cloud resources: these two VMs are the complete compute fleet.
  vm_sizes = { app = var.app_size, runner = var.runner_size }
}
