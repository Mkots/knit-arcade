import { z } from "zod";

import { APPLICATIONS, findServices, INFRASTRUCTURE, readDefinition } from "./inventory.ts";
import type { Pier } from "./pier.ts";

const GIGABYTE = 1024 ** 3;
const SCHEDULE = "pier-knit-arcade-jobs-schedule-1";
const PROJECT = "knit-arcade-";

/** What the schedule prints after each change. Its health check decides if this is good. */
const backupsSchema = z.object({
  latest: z.string().nullable(),
  failure: z.string().nullable(),
  copied: z.boolean(),
});

interface Status {
  readonly lines: readonly string[];
  /** Empty if everything works. */
  readonly problems: readonly string[];
}

/** Reads the state of production, and changes nothing. */
// [impl:production-infrastructure/fr-036#1]
export async function readStatus(pier: Pier): Promise<Status> {
  const sections = await Promise.all([
    describeServices(pier),
    describeDisk(pier),
    describeBackups(pier),
  ]);
  return {
    lines: sections.flatMap(({ lines }) => lines),
    problems: sections.flatMap(({ problems }) => problems),
  };
}

async function describeServices(pier: Pier): Promise<Status> {
  const containers = await pier.listContainers();
  const stacks = [...INFRASTRUCTURE, ...Object.values(APPLICATIONS).flat()];
  const states = await Promise.all(
    stacks.map(async ({ name, file }) => {
      const stack = await pier.findStack(name);
      if (stack === undefined) return [{ name, state: "not deployed", works: false, image: "" }];
      const services = findServices(await readDefinition(file)).map((service) => {
        const id = `pier-${name}-${service.name}-1`;
        const container = containers.find((candidate) => candidate.name === id);
        const state = container?.status ?? "stopped";
        // Every service that always runs has a health check.
        return {
          name: id,
          state,
          works: state.includes("(healthy)"),
          image: container?.image ?? "",
        };
      });
      const works = stack.status === "running";
      // Only the stacks of applications have one.
      const { last_deployed_tag: tag } = await pier.readSource(stack.id);
      return [{ name, state: stack.status, works, image: tag ?? "" }].concat(services);
    }),
  );
  const all = states.flat();
  return {
    lines: all.map(({ name, state, works, image }) =>
      `${works ? "ok  " : "FAIL"}  ${name}: ${state}  ${image}`.trimEnd(),
    ),
    problems: all.filter(({ works }) => !works).map(({ name, state }) => `${name}: ${state}`),
  };
}

async function describeDisk(pier: Pier): Promise<Status> {
  const [{ disks }, { volumes }] = await Promise.all([pier.readMetrics(), pier.readUsage()]);
  const own = volumes.filter(({ name }) => name.startsWith(PROJECT));
  return {
    lines: [
      ...disks.map(
        ({ mount, total, available }) =>
          `disk  ${mount}: ${format(available)} of ${format(total)} are free`,
      ),
      ...own.map(({ name, size }) => `data  ${name}: ${format(size)}`),
    ],
    problems: [],
  };
}

function format(bytes: number): string {
  return `${(bytes / GIGABYTE).toFixed(2)} GB`;
}

/** An old backup makes the schedule unhealthy, which the services already report. */
async function describeBackups(pier: Pier): Promise<Status> {
  const log = await pier.readLogs(SCHEDULE, 50).catch(() => []);
  const state = log.map(parseBackups).findLast((entry) => entry !== undefined);
  if (state === undefined) return { lines: ["backup  unknown"], problems: ["No backup is known"] };
  const { latest, failure, copied } = state;
  return {
    lines: [
      `backup  latest: ${latest ?? "none"}`,
      copied
        ? "backup  copied to another place"
        : "backup  NOT copied to another place: a loss of the server is a loss of all backups",
    ],
    problems: failure === null ? [] : [`The latest backup failed: ${failure}`],
  };
}

function parseBackups(line: string): z.infer<typeof backupsSchema> | undefined {
  // Pier can put a time before the line.
  const start = line.indexOf("{");
  if (start < 0) return undefined;
  try {
    return backupsSchema.safeParse(JSON.parse(line.slice(start))).data;
  } catch {
    return undefined;
  }
}
