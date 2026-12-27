import { nameTag, type Release, renderDefinitions } from "@knit-arcade/operations";

import type { Server } from "./pier/server.ts";

const POSTGRES =
  "postgres:18.7-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5";

const DOCKERFILE = `FROM ${POSTGRES}
COPY --chmod=755 node answer /usr/local/bin/
COPY migration.sql /migration.sql
USER 1000:1000
ENTRYPOINT []
CMD ["node", "server"]
`;

/** Takes the place of Node.js, so that the definitions of the stacks can start it. */
const PROGRAM = `#!/bin/sh
case "$1" in
  dist/migrate.mjs)
    exec psql "$DATABASE_URL" --quiet --single-transaction --set=ON_ERROR_STOP=1 --file=/migration.sql ;;
  *) exec nc -lk -p "\${API_PORT:-$PORT}" -e answer ;;
esac
`;

/** The database and the ephemeral store of the definitions. Only the API gets their addresses. */
const DATABASE = 'PGCONNECT_TIMEOUT=2 psql "$DATABASE_URL" --quiet --command="select 1"';
const EPHEMERAL_STORE = "nc -z -w 2 10.87.10.3 6379";

/** Answers one request. As in the real API, each address of its health asks other stores. */
const createAnswer = (healthy: boolean): string => `#!/bin/sh
read -r method path version
case "$path" in
  /health/serving) check() { ${DATABASE}; } ;;
  /health/ready) check() { ${DATABASE} && ${EPHEMERAL_STORE}; } ;;
  *) check() { true; } ;;
esac
status='503 Service Unavailable'
if ${healthy} && check >/dev/null 2>&1; then status='200 OK'; fi
printf 'HTTP/1.1 %s\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n' "$status"
`;

interface StandIn {
  readonly image: string;
  /** What its migration does. */
  readonly sql?: string;
  readonly healthy?: boolean;
}

/**
 * Builds an image that is started like the API or the web application, but only answers whether it is healthy. Its migration
 * runs in a real database, with the role that the definition of the stack gives it.
 */
export async function buildStandIn(
  server: Server,
  { image, sql = "select 1", healthy = true }: StandIn,
): Promise<string> {
  const files = {
    Dockerfile: DOCKERFILE,
    node: PROGRAM,
    answer: createAnswer(healthy),
    "migration.sql": `${sql};\n`,
  };
  const writes = Object.entries(files).map(
    ([name, content]) =>
      `echo ${Buffer.from(content).toString("base64")} | base64 -d > "$directory/${name}"`,
  );
  const script = [
    'directory="$(mktemp -d)"',
    ...writes,
    `docker build --quiet --tag ${image} "$directory"`,
  ];
  await server.run(["sh", "-ec", script.join("\n")]);
  return image;
}

/** Creates the deployment tag of a release in a repository on the server, as GitHub has it, and returns its address. */
export async function publishTag(server: Server, release: Release): Promise<string> {
  const files = await renderDefinitions(release);
  const writes = files.map(({ path, content }) => {
    const encoded = Buffer.from(content).toString("base64");
    return `mkdir -p "$(dirname ${path})"; echo ${encoded} | base64 -d > ${path}`;
  });
  const script = [
    "mkdir -p /srv/definitions; cd /srv/definitions; git init --quiet",
    ...writes,
    "git add --all",
    "git -c user.name=Test -c user.email=test@example.com commit --quiet --allow-empty --message=Release",
    `git tag --force ${nameTag(release.version)}`,
  ];
  await server.run(["sh", "-ec", script.join("\n")]);
  return "file:///srv/definitions";
}
