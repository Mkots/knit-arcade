import {
  type ApplicationName,
  bootstrap,
  createStack,
  deploy,
  ensureCredentials,
  insertImage,
  INFRASTRUCTURE,
  readDefinition,
  type Release,
  updateStack,
} from "@knit-arcade/operations";

import { measure } from "./phases.ts";
import type { Server } from "./pier/server.ts";
import { publishTag } from "./stand-ins.ts";

export const API = "pier-knit-arcade-api-api-1";
export const WEB = "pier-knit-arcade-web-web-1";
export const POSTGRES = "pier-knit-arcade-data-postgres-1";
export const COMMIT = "0".repeat(40);

/** The images that definitions name themselves. Those of the applications are built on the server. */
export async function findImages(...files: readonly string[]): Promise<string[]> {
  const definitions = await Promise.all(files.map(readDefinition));
  return definitions.flatMap((definition) =>
    [...definition.matchAll(/^ {4}image: ([^"\s]+)$/gm)].map(([, image = ""]) => image),
  );
}

/** What a server with all services of the platform needs. */
export const findAllImages = () => findImages(...INFRASTRUCTURE.map(({ file }) => file));

/** Provides all services as in production. */
export async function provision(server: Server): Promise<void> {
  await measure("provision a server", () =>
    bootstrap({
      pier: server.pier,
      resolve: async () => ["192.0.2.1"],
      mask: () => {},
      report: () => {},
    }),
  );
}

/**
 * Provides only what the deployment of an application needs: the credentials of each stack, and the services of those that run.
 * The tests of the provisioning cover the rest.
 */
export async function provideStacks(
  server: Server,
  stacks: Readonly<Record<string, "running" | "credentials">>,
): Promise<void> {
  const { pier } = server;
  await measure("provide some stacks", async () => {
    for (const { name, file, credentials } of INFRASTRUCTURE) {
      const state = stacks[name];
      if (state === undefined) continue;
      /* oxlint-disable eslint/no-await-in-loop -- in the order of the provisioning */
      const id = await createStack(pier, name, await readDefinition("placeholder.yaml"));
      await ensureCredentials(pier, id, { credentials, mask: () => {} });
      if (state === "credentials") continue;
      const update = await updateStack(pier, name, await readDefinition(file));
      if ("reason" in update) throw new Error(`${name}: ${update.reason}`);
      /* oxlint-enable eslint/no-await-in-loop */
    }
  });
}

/** Runs the web application as production did before the applications came from tags. */
export async function runWithoutTag(server: Server, image: string): Promise<void> {
  const { pier } = server;
  await createStack(pier, "knit-arcade-web", await readDefinition("placeholder.yaml"));
  const definition = insertImage(await readDefinition("web.yaml"), image);
  const update = await updateStack(pier, "knit-arcade-web", definition);
  if (update.status !== "updated") throw new Error(`The web application is ${update.status}`);
}

/** A release that only has some applications. Nothing may deploy the other ones. */
export function createRelease(
  version: string,
  images: Partial<Record<ApplicationName, string>>,
): Release {
  const entry = (image = "unused") => ({ commit: COMMIT, image });
  return {
    version,
    commit: COMMIT,
    applications: {
      api: entry(images.api),
      ...(images["game-server"] && { "game-server": entry(images["game-server"]) }),
      web: entry(images.web),
      sandbox: entry(images.sandbox),
      ui: entry(images.ui),
      jobs: entry(images.jobs),
    },
  };
}

/** Deploys to a server, and tells what runs there. */
export function createOperator(server: Server, mask: (value: string) => void = () => {}) {
  const inspect = (container: string, format: string) =>
    server.run(["docker", "inspect", "--format", format, container]);
  const readId = async (name: string) => (await server.pier.findStack(name))?.id ?? "";
  const deployTag = async (release: Release, applications: readonly ApplicationName[]) =>
    deploy({
      pier: server.pier,
      release,
      applications,
      repository: "file:///srv/definitions",
      mask,
    });
  /** Publishes the tag of a release, and deploys it. */
  const start = async (
    release: Release,
    applications: readonly ApplicationName[] = ["api", "web"],
  ) => {
    await publishTag(server, release);
    return deployTag(release, applications);
  };
  return {
    inspect,
    readId,
    deployTag,
    readImage: (container: string) => inspect(container, "{{.Config.Image}}"),
    readStart: (container: string) => inspect(container, "{{.State.StartedAt}}"),
    readHealth: (container: string) => inspect(container, "{{.State.Health.Status}}"),
    readTag: async (name: string) =>
      (await server.pier.readSource(await readId(name))).last_deployed_tag,
    query: (sql: string) => {
      const client = ["psql", "-U", "postgres", "-d", "knit_arcade", "-qAtc", sql];
      return server.run(["docker", "exec", POSTGRES, ...client]);
    },
    start,
    /** The same for the preparation of a test, where everything has to work. */
    prepare: async (release: Release, applications: readonly ApplicationName[]) => {
      const deployments = await measure("deploy the first release", () =>
        start(release, applications),
      );
      const failed = deployments.find(({ result }) => result !== "deployed");
      if (failed) throw new Error(`${failed.application} is ${failed.result}: ${failed.reason}`);
    },
  };
}

export function summarize(deployments: Awaited<ReturnType<typeof deploy>>): string[] {
  return deployments.map(({ application, result }) => `${application} ${result}`);
}
