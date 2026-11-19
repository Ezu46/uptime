terraform {
  required_version = ">= 1.7.0, < 2.0.0"

  required_providers {
    yandex = {
      source  = "registry.terraform.io/yandex-cloud/yandex"
      version = "0.228.0"
    }
  }
}

# Authentication comes from YC_TOKEN or YC_SERVICE_ACCOUNT_KEY_FILE.
# Do not put credentials in this configuration or tfvars.
provider "yandex" {
  cloud_id  = var.cloud_id
  folder_id = var.folder_id
  zone      = var.zone
}
