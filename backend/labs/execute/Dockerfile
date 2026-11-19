FROM alpine:3.22
RUN apk add --no-cache bash coreutils procps nano python3 nginx curl iproute2 bind-tools dnsmasq redis \
    && ln -s /usr/bin/python3 /usr/local/bin/python \
    && adduser -D -u 1000 student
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
COPY start.sh /opt/uptime/start.sh
RUN chmod 444 /opt/uptime/backup.sh && chmod 555 /opt/uptime/start.sh
USER 1000:1000
WORKDIR /work
ENV HOME=/work TERM=xterm-256color PS1="student@uptime:\w\$ "
CMD ["/bin/sh", "/opt/uptime/start.sh"]
