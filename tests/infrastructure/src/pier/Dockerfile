# Stands for the server: Pier in the version of production, with a Docker daemon of its own.
FROM mirror.gcr.io/library/ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd
RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl docker-buildx docker-compose-v2 docker.io git iproute2 iptables \
  && rm -rf /var/lib/apt/lists/*
# Testcontainers uses the older builder of Docker, which has no options for checksums and permissions.
RUN mkdir -p /opt/pier/bin /opt/pier/data/stacks /opt/pier/data/traefik/dynamic /opt/pier/data/tmp \
  && curl -fsSL --retry 3 -o /opt/pier/bin/pier https://github.com/joveptesg/pier/releases/download/v1.10.0/pier-linux-amd64 \
  && echo "7ad063f6ba0cdde4a8d5249aee47d37e294ce208d80472151e12f653eb0d519a  /opt/pier/bin/pier" | sha256sum --check \
  && chmod 755 /opt/pier/bin/pier
COPY start.sh /start.sh
RUN chmod 755 /start.sh
ENV PIER_HOST=0.0.0.0 PIER_PORT=8443 PIER_DATA_DIR=/opt/pier/data PIER_LOG_LEVEL=info
VOLUME ["/var/lib/docker", "/opt/pier/data"]
CMD ["/start.sh"]
