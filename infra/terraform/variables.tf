variable "cloud_id" {
  description = "Existing Yandex Cloud ID."
  type        = string
  nullable    = false
}

variable "folder_id" {
  description = "Existing dedicated folder for this project."
  type        = string
  nullable    = false
}

variable "zone" {
  description = "Single availability zone supporting standard-v3."
  type        = string
  default     = "ru-central1-b"
  validation {
    condition     = contains(["ru-central1-a", "ru-central1-b", "ru-central1-d"], var.zone)
    error_message = "Choose a supported Russia availability zone: a, b or d."
  }
}

variable "name_prefix" {
  description = "Prefix for resources managed by this configuration."
  type        = string
  default     = "gs-beta"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,24}[a-z0-9]$", var.name_prefix))
    error_message = "Use 3-26 lowercase letters, digits and hyphens; start with a letter and end with a letter or digit."
  }
}

variable "os_image_id" {
  description = "Pinned Ubuntu 24.04 LTS image ID from standard-images; resolve before planning."
  type        = string
  nullable    = false
  validation {
    condition     = can(regex("^[a-z0-9]{20}$", var.os_image_id))
    error_message = "Supply the 20-character image ID, not an image family."
  }
}

variable "ssh_public_key" {
  description = "Administrator public SSH key for the deploy user; never a private key."
  type        = string
  nullable    = false
  validation {
    condition     = can(regex("^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)) [A-Za-z0-9+/=]+( [^\n]*)?$", trimspace(var.ssh_public_key)))
    error_message = "Supply a single OpenSSH public key."
  }
}

variable "admin_ipv4_cidrs" {
  description = "Public administrator IPv4 ranges allowed to SSH to the app VM; empty disables external SSH access."
  type        = set(string)
  default     = []
  nullable    = false
  validation {
    condition = alltrue([
      for cidr in var.admin_ipv4_cidrs :
      can(cidrnetmask(cidr)) && try(tonumber(split("/", cidr)[1]) >= 24, false)
    ])
    error_message = "Use IPv4 CIDRs between /24 and /32, or an empty set to disable external SSH access."
  }
}

variable "backup_bucket_name" {
  description = "Globally unique, lowercase name of the private backup bucket."
  type        = string
  nullable    = false
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,61}[a-z0-9]$", var.backup_bucket_name))
    error_message = "Use a unique 3-63 character bucket name with lowercase letters, digits and hyphens."
  }
}

variable "domain_name" {
  description = "Optional owned domain without a trailing dot; creates its DNS zone and apex A record."
  type        = string
  default     = null
  validation {
    condition     = var.domain_name == null ? true : can(regex("^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,63}$", var.domain_name))
    error_message = "Use a lowercase domain such as example.ru without a trailing dot, or null."
  }
}

variable "storage_admin_subject_id" {
  description = "IAM subject ID of the Terraform operator allowed to administer this private bucket; yc iam whoami."
  type        = string
  nullable    = false
  validation {
    condition     = can(regex("^[a-z0-9]{20}$", var.storage_admin_subject_id))
    error_message = "Supply the operator's 20-character IAM subject ID, not a login or token."
  }
}

variable "app_size" {
  description = "App VM resources: standard-v3, 100% vCPU, network SSD."
  type        = object({ cores = number, memory_gib = number, disk_gib = number })
  default     = { cores = 2, memory_gib = 4, disk_gib = 30 }
  validation {
    condition = (
      var.app_size.cores >= 2 && var.app_size.cores <= 20 && var.app_size.cores % 2 == 0 &&
      var.app_size.memory_gib >= var.app_size.cores && var.app_size.memory_gib % var.app_size.cores == 0 &&
      var.app_size.memory_gib <= var.app_size.cores * 16 &&
      var.app_size.disk_gib >= 30 && floor(var.app_size.disk_gib) == var.app_size.disk_gib
    )
    error_message = "Use an even core count 2-20, 1-16 integer GiB per core and an integer SSD size of at least 30 GiB."
  }
}

variable "runner_size" {
  description = "Runner VM resources: standard-v3, 100% vCPU, network SSD."
  type        = object({ cores = number, memory_gib = number, disk_gib = number })
  default     = { cores = 4, memory_gib = 8, disk_gib = 50 }
  validation {
    condition = (
      var.runner_size.cores >= 4 && var.runner_size.cores <= 20 && var.runner_size.cores % 2 == 0 &&
      var.runner_size.memory_gib >= 8 && var.runner_size.memory_gib >= var.runner_size.cores &&
      var.runner_size.memory_gib % var.runner_size.cores == 0 && var.runner_size.memory_gib <= var.runner_size.cores * 16 &&
      var.runner_size.disk_gib >= 50 && floor(var.runner_size.disk_gib) == var.runner_size.disk_gib
    )
    error_message = "Runner needs an even core count 4-20, at least 8 GiB RAM (1-16 integer GiB per core) and an integer SSD size of at least 50 GiB."
  }
}

variable "monthly_budget_rub" {
  description = "Total monthly cloud budget, including existing resources; planning guard, not a billing cap."
  type        = number
  default     = 18000
  validation {
    condition     = var.monthly_budget_rub > 0
    error_message = "Monthly budget must be positive."
  }
}

variable "existing_monthly_cost_rub" {
  description = "Manually maintained monthly estimate for resources outside this Terraform state; see docs/budget.md."
  type        = number
  nullable    = false
  validation {
    condition     = var.existing_monthly_cost_rub >= 0
    error_message = "Existing monthly expenses must be non-negative."
  }
}
