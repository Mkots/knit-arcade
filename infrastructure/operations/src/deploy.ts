import { ensureDomains } from "./domains.ts";
import {
  APPLICATION_NAMES,
  APPLICATIONS,
  type ApplicationName,
  type ApplicationStack,
  insertImage,
  readDefinition,
} from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { requireDisk } from "./preflight.ts";
import { Refusal } from "./refusal.ts";
import type { Release } from "./release.ts";
import { attempt, createStack, updateStack } from "./update-stack.ts";

/** What happened to one application. */
interface Deployment {
  readonly application: ApplicationName;
  readonly version: string;
  readonly commit: string;
  readonly image: string;
  readonly time: string;
  readonly result: "unchanged" | "updated" | "returned" | "failed" | "unknown";
  readonly reason?: string;
}

interface DeployOptions {
  readonly pier: Pier;
  readonly release: Release;
  /** All applications of the release, or those to deploy or roll back alone. */
  readonly applications?: readonly ApplicationName[];
  readonly mask: (value: string) => void;
  /** Reads a definition of the release. */
  readonly read?: (file: string) => Promise<string>;
}

/**
 * Makes production equal to a release, one application after the other, and stops at the first failure. A rollback is the
 * same with an earlier release. Repeating it completes what is missing.
 */
// [impl:production-infrastructure/fr-029#1]
export async function deploy({
  pier,
  release,
  applications = APPLICATION_NAMES,
  mask,
  read = readDefinition,
}: DeployOptions): Promise<Deployment[]> {
  const selected = APPLICATION_NAMES.filter((name) => applications.includes(name));
  await requireDisk(pier);
  const environments = await readBorrowed(
    pier,
    selected.flatMap((name) => APPLICATIONS[name]),
    mask,
  );

  const deployments: Deployment[] = [];
  for (const application of selected) {
    const { commit, image } = release.applications[application];
    // oxlint-disable-next-line eslint/no-await-in-loop -- a failure has to stop the ones after it
    const outcome = await replace(pier, application, { image, environments, read });
    deployments.push({
      application,
      version: release.version,
      commit,
      image,
      time: new Date().toISOString(),
      ...outcome,
    });
    if (outcome.reason !== undefined) break;
  }
  return deployments;
}

type Environments = ReadonlyMap<string, Readonly<Record<string, string>>>;

interface ReplaceOptions {
  readonly image: string;
  readonly environments: Environments;
  readonly read: (file: string) => Promise<string>;
}

/** Only touches the stacks of this application, so nothing else restarts. */
// [impl:production-infrastructure/fr-023#1]
async function replace(
  pier: Pier,
  application: ApplicationName,
  { image, environments, read }: ReplaceOptions,
): Promise<Pick<Deployment, "result" | "reason">> {
  let result: Deployment["result"] = "unchanged";
  for (const stack of APPLICATIONS[application]) {
    const environment = environments.get(stack.name) ?? {};
    // oxlint-disable-next-line eslint/no-await-in-loop -- the API must not start before its migrations ended
    const update = await replaceStack(pier, stack, { image, environment, read });
    if ("reason" in update) return { result: update.status, reason: update.reason };
    if (update.status === "updated") result = "updated";
  }
  return { result };
}

async function replaceStack(
  pier: Pier,
  { name, file, job, route }: ApplicationStack,
  {
    image,
    environment,
    read,
  }: Omit<ReplaceOptions, "environments"> & {
    readonly environment: Readonly<Record<string, string>>;
  },
) {
  const id =
    (await pier.findStack(name))?.id ??
    (await createStack(pier, name, await readDefinition("placeholder.yaml")));
  const present = await pier.readEnvironment(id);
  if (Object.entries(environment).some(([key, value]) => present[key] !== value)) {
    await pier.writeEnvironment(id, { ...present, ...environment });
  }
  const definition = insertImage(await read(file), image);
  const explain = async () => {
    if (job === undefined) return "";
    // Without the container, the failure happened before it, for example in the registry.
    const lines = await pier.readLogs(`pier-${name}-${job}-1`, 20).catch(() => []);
    return lines.join("\n");
  };
  const update = await updateStack(pier, name, definition, { explain });
  if (route === undefined || "reason" in update) return update;
  const refused = await attempt(() => ensureDomains(pier, id, route));
  return refused === undefined ? update : { status: "failed" as const, reason: refused };
}

/** Reads all credentials before the first change, and names every one that is missing. */
// [impl:production-infrastructure/fr-005#1]
async function readBorrowed(
  pier: Pier,
  stacks: readonly ApplicationStack[],
  mask: (value: string) => void,
): Promise<Environments> {
  const owners = new Set(stacks.flatMap(({ borrowed = {} }) => Object.keys(borrowed)));
  const available = new Map(
    await Promise.all(
      [...owners].map(async (name) => [name, await readOwner(pier, name)] as const),
    ),
  );
  const missing = new Set<string>();
  const environments = stacks.map(({ name, borrowed = {} }) => {
    const entries = Object.entries(borrowed).flatMap(([owner, credentials]) =>
      credentials.map((credential): [string, string] => {
        const value = available.get(owner)?.[credential] ?? "";
        if (value === "") missing.add(`${credential} of ${owner}`);
        else mask(value);
        return [credential, value];
      }),
    );
    return [name, Object.fromEntries(entries)] as const;
  });
  if (missing.size > 0) throw new Refusal(`Missing or empty: ${[...missing].join(", ")}`);
  return new Map(environments);
}

async function readOwner(pier: Pier, name: string): Promise<Record<string, string>> {
  const stack = await pier.findStack(name);
  return stack === undefined ? {} : pier.readEnvironment(stack.id);
}
