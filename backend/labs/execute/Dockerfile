# Official ALT p11 multi-architecture image; pinned for repeatable base selection.
FROM alt:p11@sha256:4c76520bb4935edf624dde76d5e670d54f40938323b185c4c7270881b71fd8ea
RUN apt-get update \
    && apt-get install -y bash coreutils procps nano python3 nginx curl iproute2 bind-utils dnsmasq redis shadow-utils \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /usr/local/bin \
    && ln -sf /usr/bin/python3 /usr/local/bin/python \
    && groupadd -g 1000 student \
    && useradd -u 1000 -g 1000 -d /work -s /bin/bash -M student
COPY backup.sh /opt/uptime/backup.sh
COPY config /opt/uptime/config
COPY logs /opt/uptime/logs
COPY nginx /opt/uptime/nginx
COPY upstream /opt/uptime/upstream
COPY process /opt/uptime/process
COPY dns /opt/uptime/dns
COPY environment /opt/uptime/environment
COPY healthcheck /opt/uptime/healthcheck
COPY loglevel /opt/uptime/loglevel
COPY forensics /opt/uptime/forensics
COPY start.sh /opt/uptime/start.sh
RUN chmod 444 /opt/uptime/backup.sh && chmod 555 /opt/uptime/start.sh
USER 1000:1000
WORKDIR /work
ENV HOME=/work TERM=xterm-256color PS1="student@uptime:\w\$ "
CMD ["/bin/sh", "/opt/uptime/start.sh"]
