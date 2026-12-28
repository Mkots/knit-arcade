import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { stripVTControlCharacters } from "node:util";

import { run } from "@knit-arcade/operations/run";
import { z } from "zod";

import { SERVICE_NAMES } from "./conditions.ts";
import { nameContainer } from "./environment.ts";
import type { Reading } from "./resources.ts";

const EVERY_MS = 1000;
const UNITS: Readonly<Record<string, number>> = {
  B: 1,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
};
const statisticsSchema = z.object({ Name: z.string(), CPUPerc: z.string(), MemUsage: z.string() });
type Use = Pick<Reading, "processors" | "memory" | "memoryLimit">;

/** Reads the use of all services every second, until it is disposed of. */
export function watchServices(record: (reading: Reading) => void): Disposable {
  const services = new Map(SERVICE_NAMES.map((service) => [nameContainer(service), service]));
  const latest = new Map<string, Use>();
  // Without names, Docker also shows a container again that was started anew.
  const statistics = spawn("docker", ["stats", "--format", "{{json .}}"], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  createInterface({ input: statistics.stdout }).on("line", (line) => {
    const found = parseStatistics(line);
    const service = found && services.get(found.name);
    if (service === undefined) return;
    if (found?.use === undefined) latest.delete(service);
    else latest.set(service, found.use);
  });
  const read = async (): Promise<void> => {
    const at = performance.now();
    const starts = await readStarts([...services.keys()]);
    for (const [container, service] of services) {
      const use = latest.get(service);
      const startedAt = starts.get(container);
      if (use !== undefined && startedAt !== undefined) {
        record({ service, at, startedAt, ...use });
      }
    }
  };
  // One second without a reading is not worth ending a run of half an hour.
  const timer = setInterval(() => void read().catch(() => {}), EVERY_MS);
  return {
    [Symbol.dispose]: () => {
      clearInterval(timer);
      statistics.kill();
    },
  };
}

async function readStarts(containers: readonly string[]): Promise<Map<string, string>> {
  const format = "{{.Name}} {{.State.StartedAt}}";
  const output = await run("docker", ["inspect", "--format", format, ...containers]);
  return new Map(
    output.split("\n").map((line) => {
      const [name = "", startedAt = ""] = line.split(" ");
      return [name.replace(/^\//, ""), startedAt] as const;
    }),
  );
}

/** Understands a line of `docker stats`. A container that does not run has no use. */
export function parseStatistics(
  line: string,
): { readonly name: string; readonly use: Use | undefined } | undefined {
  // Docker clears the screen between two readings, even without a terminal.
  const content = stripVTControlCharacters(line).trim();
  if (!content.startsWith("{")) return undefined;
  const { Name: name, CPUPerc, MemUsage } = statisticsSchema.parse(JSON.parse(content));
  const [memory, memoryLimit] = MemUsage.split(" / ").map(readSize);
  const percentage = Number.parseFloat(CPUPerc);
  if (memory === undefined || memoryLimit === undefined || Number.isNaN(percentage)) {
    return { name, use: undefined };
  }
  return { name, use: { processors: percentage / 100, memory, memoryLimit } };
}

function readSize(size: string): number | undefined {
  const [, number, unit = ""] = /^([\d.]+)([KMG]?i?B)$/.exec(size) ?? [];
  const factor = UNITS[unit];
  return number === undefined || factor === undefined ? undefined : Number(number) * factor;
}
