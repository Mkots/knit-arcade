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

# A server has an empty /run after a restart, and a container does not. Docker would take another process with an old number for its own.
rm -rf /run/docker.pid /run/docker /run/containerd
# Every server starts without images, and Docker Hub limits downloads. Digests make sure that the content is the same.
dockerd --registry-mirror https://mirror.gcr.io >/var/log/dockerd.log 2>&1 &
until docker info >/dev/null 2>&1; do sleep 0.3; done
# Traefik would ask the real Let's Encrypt for certificates of the public names, and each failure counts against their limit.
# The daemon still pulls images, because it is no container.
iptables -I DOCKER-USER -o eth0 -j DROP || exit 1
# Other containers of a test are in the network of this one.
iptables -I DOCKER-USER -o eth0 -d "$(ip -4 route show dev eth0 scope link | cut -d ' ' -f 1 | head -1)" -j RETURN || exit 1
# Pier refuses a stack until its network exists, and only creates it once it has looked for its public address and its proxy. The
# server of production has had both for long.
docker network inspect pier-net >/dev/null 2>&1 || docker network create pier-net >/dev/null || exit 1
cd /opt/pier && exec /opt/pier/bin/pier
