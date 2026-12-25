#!/bin/sh
# The secret has to survive a restart, as it does on a server.
SECRET=/opt/pier/data/test-secret
[ -f "$SECRET" ] || head -c 32 /dev/urandom | base64 >"$SECRET"
PIER_SECRET=$(cat "$SECRET")
export PIER_SECRET

# Limits of nested containers need a group without processes at the top, as in the image of Docker in Docker.
if [ -f /sys/fs/cgroup/cgroup.controllers ]; then
  mkdir -p /sys/fs/cgroup/init
  xargs -rn1 </sys/fs/cgroup/cgroup.procs >/sys/fs/cgroup/init/cgroup.procs 2>/dev/null || true
  sed -e 's/ / +/g' -e 's/^/+/' </sys/fs/cgroup/cgroup.controllers >/sys/fs/cgroup/cgroup.subtree_control
fi

rm -f /var/run/docker.pid /run/containerd/containerd.pid
# Every server starts without images, and Docker Hub limits downloads. Digests make sure that the content is the same.
dockerd --registry-mirror https://mirror.gcr.io >/var/log/dockerd.log 2>&1 &
until docker info >/dev/null 2>&1; do sleep 0.3; done
cd /opt/pier && exec /opt/pier/bin/pier
