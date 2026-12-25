#!/bin/sh
# The secret has to survive a restart, as it does on a server.
SECRET=/opt/pier/data/test-secret
[ -f "$SECRET" ] || head -c 32 /dev/urandom | base64 >"$SECRET"
PIER_SECRET=$(cat "$SECRET")
export PIER_SECRET

rm -f /var/run/docker.pid /run/containerd/containerd.pid
dockerd >/var/log/dockerd.log 2>&1 &
until docker info >/dev/null 2>&1; do sleep 0.3; done
cd /opt/pier && exec /opt/pier/bin/pier
