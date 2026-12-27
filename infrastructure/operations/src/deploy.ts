import { deployStack } from "./deploy-stack.ts";
import { nameTag, REPOSITORY } from "./deployment-tag.ts";
import { ensureDomains } from "./domains.ts";
import {
  APPLICATIONS,
  type ApplicationName,
  type ApplicationStack,
  readDefinition,
} from "./inventory.ts";
import type { Pier } from "./pier.ts";
import { requireDisk } from "./preflight.ts";
import { Refusal } from "./refusal.ts";
import { findApplications, type Release } from "./release.ts";
import { attempt, createStack } from "./update-stack.ts";

/** What happened to one application. */
interface Deployment {
  readonly application: ApplicationName;
  readonly version: string;
  readonly commit: string;
  readonly image: string;
  readonly time: string;
  readonly result: "deployed" | "returned" | "failed" | "unknown";
  readonly reason?: string;
}

interface DeployOptions {
  readonly pier: Pier;
  readonly release: Release;
  /** Those to deploy or roll back alone. Without it, all applications of the release. */
  readonly applications?: readonly ApplicationName[];
  readonly mask: (value: string) => void;
  /** Where Pier finds the tag of the release. */
  readonly repository?: string;
}

/**
 * Lets Pier deploy the tag of a release, one application after the other, and stops at the first failure. A rollback is the
 * same with an earlier release. Repeating it completes what is missing, and restarts nothing that is current.
 */
// [impl:production-infrastructure/fr-029#1]
export async function deploy({
  pier,
  release,
  applications,
  mask,
  repository = REPOSITORY,
}: DeployOptions): Promise<Deployment[]> {
  const selected = selectApplications(release, applications);
  await requireDisk(pier);
  const environments = await readBorrowed(
    pier,
    selected.flatMap((name) => APPLICATIONS[name]),
    mask,
  );

  const tag = nameTag(release.version);
  const deployments: Deployment[] = [];
  for (const application of selected) {
    const { commit = "", image = "" } = release.applications[application] ?? {};
    // oxlint-disable-next-line eslint/no-await-in-loop -- a failure has to stop the ones after it
    const outcome = await replace(pier, application, { tag, repository, environments });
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

function selectApplications(
  release: Release,
  applications: readonly ApplicationName[] | undefined,
): ApplicationName[] {
  const known = findApplications(release);
  const missing = applications?.filter((name) => !known.includes(name)) ?? [];
  if (missing.length > 0) throw new Refusal(`${release.version} has no ${missing.join(", ")}`);
  return known.filter((name) => applications?.includes(name) ?? true);
}

type Environments = ReadonlyMap<string, Readonly<Record<string, string>>>;

interface ReplaceOptions {
  readonly tag: string;
  readonly repository: string;
  readonly environments: Environments;
}

/** Only touches the stacks of this application, so nothing else restarts. */
// [impl:production-infrastructure/fr-023#1]
async function replace(
  pier: Pier,
  application: ApplicationName,
  { environments, ...options }: ReplaceOptions,
): Promise<Pick<Deployment, "result" | "reason">> {
  for (const stack of APPLICATIONS[application]) {
    const environment = environments.get(stack.name) ?? {};
    // oxlint-disable-next-line eslint/no-await-in-loop -- the API must not start before its migrations ended
    const end = await replaceStack(pier, stack, { ...options, environment });
    if ("reason" in end) return { result: end.status, reason: end.reason };
  }
  return { result: "deployed" };
}

async function replaceStack(
  pier: Pier,
  { name, job, route }: ApplicationStack,
  {
    environment,
    ...options
  }: Omit<ReplaceOptions, "environments"> & {
    readonly environment: Readonly<Record<string, string>>;
  },
) {
  if ((await pier.findStack(name)) === undefined) {
    await createStack(pier, name, await readDefinition("placeholder.yaml"));
  }
  const stack = await pier.findStack(name);
  if (stack === undefined) throw new Error(`The stack ${name} could not be created`);
  const { id } = stack;
  const present = await pier.readEnvironment(id);
  if (Object.entries(environment).some(([key, value]) => present[key] !== value)) {
    await pier.writeEnvironment(id, { ...present, ...environment });
  }
  const explain = async () => {
    if (job === undefined) return "";
    // Without the container, the failure happened before it, for example in the registry.
    const lines = await pier.readLogs(`pier-${name}-${job}-1`, 20).catch(() => []);
    return lines.join("\n");
  };
  const end = await deployStack(pier, stack, { ...options, explain });
  if (route === undefined || "reason" in end) return end;
  const refused = await attempt(() => ensureDomains(pier, id, route));
  return refused === undefined ? end : { status: "failed" as const, reason: refused };
}

/** Reads all credentials before the first change, and names every one that is missing. */
// [impl:production-infrastructure/fr-005#1]
async function readBorrowed(
  pier: Pier,
  stacks: readonly ApplicationStack[],
  mask: (value: string) => void,
): Promise<Environments> {
  const owners = new Set(
    stacks.flatMap(({ borrowed = {}, derived = {} }) => [
      ...Object.keys(borrowed),
      ...Object.values(derived).map(({ owner }) => owner),
    ]),
  );
  const available = new Map(
    await Promise.all(
      [...owners].map(async (name) => [name, await readOwner(pier, name)] as const),
    ),
  );
  const missing = new Set<string>();
  const read = (owner: string, credential: string): string => {
    const value = available.get(owner)?.[credential] ?? "";
    if (value === "") missing.add(`${credential} of ${owner}`);
    else mask(value);
    return value;
  };
  const environments = stacks.map(({ name, borrowed = {}, derived = {} }) => {
    const copies = Object.entries(borrowed).flatMap(([owner, credentials]) =>
      credentials.map((credential) => [credential, read(owner, credential)] as const),
    );
    const others = Object.entries(derived).map(([key, { owner, credential, derive }]) => {
      const value = read(owner, credential);
      if (value === "") return [key, ""] as const;
      const result = derive(value);
      mask(result);
      return [key, result] as const;
    });
    return [name, Object.fromEntries([...copies, ...others])] as const;
  });
  if (missing.size > 0) throw new Refusal(`Missing or empty: ${[...missing].join(", ")}`);
  return new Map(environments);
}

async function readOwner(pier: Pier, name: string): Promise<Record<string, string>> {
  const stack = await pier.findStack(name);
  return stack === undefined ? {} : pier.readEnvironment(stack.id);
}
