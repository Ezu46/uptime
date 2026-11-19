locals {
  base_cloud_init = {
    package_update = true
    packages       = ["ca-certificates", "curl", "jq"]
    ssh_pwauth     = false
    disable_root   = true
    users = [{
      name                = "deploy"
      groups              = ["sudo"]
      shell               = "/bin/bash"
      lock_passwd         = true
      sudo                = ["ALL=(ALL) NOPASSWD:ALL"]
      ssh_authorized_keys = [trimspace(var.ssh_public_key)]
    }]
  }

  ssh_config = {
    path        = "/etc/ssh/sshd_config.d/00-grustnye-servery.conf"
    owner       = "root:root"
    permissions = "0644"
    content     = <<-CONF
      PasswordAuthentication no
      KbdInteractiveAuthentication no
      PermitRootLogin no
      AllowUsers deploy
      X11Forwarding no
      AllowAgentForwarding no
    CONF
  }

  app_cloud_init = "#cloud-config\n${yamlencode(merge(local.base_cloud_init, {
    write_files = [merge(local.ssh_config, {
      content = "${local.ssh_config.content}AllowTcpForwarding local\nPermitOpen ${local.runner_ip}:22\n"
    })]
    # Ubuntu 24.04 uses socket activation: ssh.service may not be running yet.
    runcmd = [["sh", "-ec", "systemctl reload-or-restart ssh\necho 'gs-bootstrap: app ready'"]]
  }))}"

  runner_cloud_init = "#cloud-config\n${yamlencode(merge(local.base_cloud_init, {
    packages = concat(local.base_cloud_init.packages, ["nftables", "uidmap", "dbus-user-session", "slirp4netns"])
    write_files = [
      merge(local.ssh_config, { content = "${local.ssh_config.content}AllowTcpForwarding no\n" }),
      {
        path        = "/etc/nftables.conf"
        owner       = "root:root"
        permissions = "0600"
        content = templatefile("${path.module}/templates/runner.nft.tftpl", {
          app_private_ip = local.app_ip
          app_public_ip  = yandex_vpc_address.app.external_ipv4_address[0].address
        })
      }
    ]
    # Stop on any failed firewall/SSH step instead of hiding an earlier error.
    runcmd = [["sh", "-ec", <<-SCRIPT
      nft --check --file /etc/nftables.conf
      systemctl enable --now nftables
      nft list table inet runner_boundary > /dev/null
      systemctl reload-or-restart ssh
      echo 'gs-bootstrap: runner ready'
    SCRIPT
    ]]
  }))}"
}
