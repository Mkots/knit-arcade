import { APPLICATIONS, INFRASTRUCTURE, readDefinition } from "./inventory.ts";
import type { Pier } from "./pier.ts";

const GIGABYTE = 1024 ** 3;
const MEGABYTE = 1024 ** 2;
const MINIMUM_SHARE = 0.1;
const MINIMUM_FREE = 5 * GIGABYTE;
const PANEL = "pier.knit-arcade.win";
// The client was written for this version, and a later one may answer differently.
const PIER_VERSION = /^1\.9\./;

type Metrics = Awaited<ReturnType<Pier["readMetrics"]>>;

/** Returns the addresses of a name, and none if it does not exist. */
export type Resolve = (name: string) => Promise<readonly string[]>;

/** Throws before anything is written if the disk is almost full. */
// [impl:production-infrastructure/fr-039#1]
export async function requireDisk(pier: Pick<Pier, "readMetrics">): Promise<void> {
  const problem = describeDisk(await pier.readMetrics());
  if (problem !== undefined) throw new Error(problem);
}

/** Throws before anything is created, and names everything that the server lacks. */
// [impl:production-infrastructure/fr-002#1]
export async function requirePrerequisites(
  pier: Pick<Pier, "findStack" | "readHealth" | "readMetrics">,
  resolve: Resolve,
): Promise<void> {
  const [{ version, docker }, metrics] = await Promise.all([pier.readHealth(), pier.readMetrics()]);
  const problems = [
    PIER_VERSION.test(version) ? undefined : `Pier has the version ${version}, 1.9 is needed`,
    docker ? undefined : "Docker does not answer",
    describeDisk(metrics),
    await describeMemory(pier, metrics),
    ...(await describeNames(resolve)),
  ].filter((problem) => problem !== undefined);
  if (problems.length > 0) throw new Error(problems.join("\n"));
}

function describeDisk({ disks }: Pick<Metrics, "disks">): string | undefined {
  const disk = disks.find(({ mount }) => mount === "/") ?? disks[0];
  if (disk === undefined) return "Pier does not know the disk of the server";
  const share = disk.available / disk.total;
  if (share >= MINIMUM_SHARE && disk.available >= MINIMUM_FREE) return undefined;
  const free = (disk.available / GIGABYTE).toFixed(1);
  return `Only ${free} GB (${Math.floor(share * 100)} percent) of the disk are free, 5 GB and 10 percent are needed`;
}

/** Only stacks that do not exist yet need memory. The others have theirs. */
async function describeMemory(
  pier: Pick<Pier, "findStack">,
  { memory_total, memory_used }: Metrics,
): Promise<string | undefined> {
  const stacks = [...INFRASTRUCTURE, ...Object.values(APPLICATIONS).flat()];
  const limits = await Promise.all(
    stacks.map(async ({ name, file }) =>
      (await pier.findStack(name)) === undefined ? sumLimits(await readDefinition(file)) : 0,
    ),
  );
  const needed = limits.reduce((sum, limit) => sum + limit, 0);
  const free = Math.floor((memory_total - memory_used) / MEGABYTE);
  if (free >= needed) return undefined;
  return `Only ${free} MB of memory are free, the new services need ${needed} MB`;
}

/** Services that end give their memory back, so only those that start again count. */
function sumLimits(definition: string): number {
  return definition
    .split(/\n(?= {2}\w)/)
    .filter((service) => service.includes("restart: unless-stopped"))
    .reduce((sum, service) => sum + Number(/mem_limit: (\d+)m/.exec(service)?.[1] ?? 0), 0);
}

/** The certificates can only be issued for names that lead to the server, which is where the panel is. */
async function describeNames(resolve: Resolve): Promise<string[]> {
  const server = await resolve(PANEL);
  if (server.length === 0) return [`${PANEL} has no address`];
  const names = [...INFRASTRUCTURE, ...Object.values(APPLICATIONS).flat()].flatMap(
    ({ route }) => route?.names ?? [],
  );
  const wrong = await Promise.all(
    names.map(async (name) => {
      const addresses = await resolve(name);
      const leads = addresses.length > 0 && addresses.every((address) => server.includes(address));
      return leads ? [] : [`${name} does not lead to the server`];
    }),
  );
  return wrong.flat();
}
