resource "yandex_dns_zone" "main" {
  count     = var.domain_name == null ? 0 : 1
  name      = "${var.name_prefix}-public"
  folder_id = var.folder_id
  zone      = "${var.domain_name}."
  public    = true
  labels    = local.labels
}

resource "yandex_dns_recordset" "app" {
  count   = var.domain_name == null ? 0 : 1
  zone_id = yandex_dns_zone.main[0].id
  name    = "${var.domain_name}."
  type    = "A"
  ttl     = 300
  data    = [yandex_vpc_address.app.external_ipv4_address[0].address]
}
