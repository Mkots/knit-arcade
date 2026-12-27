import { readFile } from "node:fs/promises";

import { parse } from "yaml";
import { z } from "zod";

import type { Judgement } from "./samples.ts";

/** What serves players, and the file of its stack in production. */
export const SERVICES = {
  postgres: "data",
  valkey: "data",
  api: "api",
  web: "web",
  "game-server": "game-server",
} as const;
type Service = keyof typeof SERVICES;
export const SERVICE_NAMES = Object.keys(SERVICES).filter((name) => name in SERVICES);

/** The processors of production. The generator has to stay away from them. */
export const REFERENCE_PROCESSORS = "0-3";

const stackSchema = z.object({
  services: z.record(z.string(), z.object({ mem_limit: z.string() })),
});
const UNITS: Readonly<Record<string, number>> = { k: 1024, m: 1024 ** 2, g: 1024 ** 3 };

/** The memory that each service may use in production, in bytes. */
export async function readProductionLimits(): Promise<ReadonlyMap<string, number>> {
  const limits = await Promise.all(
    Object.entries(SERVICES).map(async ([service, stack]) => {
      const file = new URL(`../../../infrastructure/stacks/${stack}.yaml`, import.meta.url);
      const { services } = stackSchema.parse(parse(await readFile(file, "utf8")));
      const limit = services[service]?.mem_limit;
      if (limit === undefined) throw new Error(`Production has no limit for ${service}`);
      return [service, toBytes(limit)] as const;
    }),
  );
  return new Map(limits);
}

export function toBytes(size: string): number {
  const [, number, unit = ""] = /^(\d+)([kmg])$/.exec(size) ?? [];
  const factor = UNITS[unit];
  if (number === undefined || factor === undefined) throw new Error(`${size} is no size`);
  return Number(number) * factor;
}

/** What Docker applies to a running service. */
export interface AppliedLimits {
  readonly service: string;
  readonly memory: number;
  /** A list such as `0-3`. */
  readonly processors: string;
}

/** Compares what is applied, and not what a file says. */
export function judgeEnvironment(
  applied: readonly AppliedLimits[],
  production: ReadonlyMap<string, number>,
): Judgement[] {
  return [...production].flatMap(([service, limit]) => {
    const own = applied.find((limits) => limits.service === service);
    const memory = own?.memory ?? 0;
    const processors = own === undefined ? [] : listProcessors(own.processors);
    return [
      {
        name: `memory limit of ${service}, as in production`,
        unit: "bytes",
        value: memory,
        limit,
        met: memory === limit,
      },
      {
        name: `processors of ${service}, as in production`,
        unit: "processors",
        value: processors.length,
        limit: listProcessors(REFERENCE_PROCESSORS).length,
        met: own?.processors === REFERENCE_PROCESSORS,
      },
    ];
  });
}

/** Without processors of its own, the generator would slow down what it measures. */
export function judgeGenerator(processors: number): Judgement {
  return {
    name: "processors of the generator alone",
    unit: "processors",
    value: processors,
    limit: 1,
    met: processors >= 1,
  };
}

/** The numbers in a list of Linux, such as `0-3,6`. */
export function listProcessors(list: string): number[] {
  return list
    .split(",")
    .filter((part) => part.trim() !== "")
    .flatMap((part) => {
      const [first = Number.NaN, last = first] = part.split("-").map(Number);
      if (!(last >= first)) throw new Error(`${list} is no list of processors`);
      return Array.from({ length: last - first + 1 }, (_, index) => first + index);
    });
}

export function isService(name: string): name is Service {
  return name in SERVICES;
}
