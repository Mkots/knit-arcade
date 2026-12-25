# Stands for the server: Pier in the version of production, with a Docker daemon of its own.
FROM mirror.gcr.io/library/ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd
RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl docker-buildx docker-compose-v2 docker.io git iproute2 iptables \
  && rm -rf /var/lib/apt/lists/*
ADD --chmod=755 --checksum=sha256:056e370fe88008812be5a4f619a0e54f7c2716f8785d326cdaef2fc1484c2543 \
  https://github.com/joveptesg/pier/releases/download/v1.9.0/pier-linux-amd64 /opt/pier/bin/pier
COPY --chmod=755 start.sh /start.sh
RUN mkdir -p /opt/pier/data/stacks /opt/pier/data/traefik/dynamic /opt/pier/data/tmp
ENV PIER_HOST=0.0.0.0 PIER_PORT=8443 PIER_DATA_DIR=/opt/pier/data PIER_LOG_LEVEL=info
VOLUME ["/var/lib/docker", "/opt/pier/data"]
CMD ["/start.sh"]
