import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import {
  judgeEnvironment,
  judgeGenerator,
  listProcessors,
  readProductionLimits,
  REFERENCE_PROCESSORS,
  SERVICES,
  toBytes,
} from "./conditions.ts";
import { parseStatistics } from "./watch-services.ts";

const composeSchema = z.object({
  services: z.record(
    z.string(),
    z.object({
      image: z.string().optional(),
      command: z.union([z.string(), z.array(z.string())]).optional(),
      mem_limit: z.string(),
      cpuset: z.string().optional(),
    }),
  ),
});
const readServices = async (path: string) => {
  const text = await readFile(new URL(path, import.meta.url), "utf8");
  return composeSchema.parse(parse(text, { merge: true })).services;
};

const listSettings = (command: string | string[] | undefined): string[] =>
  [command ?? []].flat().join(" ").replaceAll('""', "").split(/\s+/).filter(Boolean);
const describeLine = (use: object): string => JSON.stringify({ Name: "a-web-1", ...use });

const production = new Map([
  ["api", 384 * 1024 ** 2],
  ["web", 384 * 1024 ** 2],
]);
const asInProduction = [...production].map(([service, memory]) => ({
  service,
  memory,
  processors: REFERENCE_PROCESSORS,
}));
const findMissed = (applied: Parameters<typeof judgeEnvironment>[0]) =>
  judgeEnvironment(applied, production)
    .filter(({ met }) => !met)
    .map(({ name }) => name);

describe("The reference environment", () => {
  it("has the memory limits of production", async () => {
    const own = await readServices("../compose.yaml");
    const limits = await readProductionLimits();
    expect([...limits.keys()]).toEqual(Object.keys(SERVICES));
    for (const [service, limit] of limits) {
      expect(toBytes(own[service]?.mem_limit ?? ""), service).toBe(limit);
      // Compose fills it in for all of them alike.
      expect(own[service]?.cpuset, service).toMatch(/^\$\{LOAD_PROCESSORS/);
    }
  });

  it("has the stores of production, with the same settings", async () => {
    const own = await readServices("../compose.yaml");
    const stores = await readServices("../../../infrastructure/stacks/data.yaml");
    for (const store of ["postgres", "valkey"]) {
      expect(own[store]?.image, store).toBe(stores[store]?.image);
    }
    // Production only adds where it listens, and the password.
    for (const store of ["postgres", "valkey"]) {
      expect(listSettings(stores[store]?.command)).toEqual(
        expect.arrayContaining(listSettings(own[store]?.command)),
      );
    }
  });
});

describe("The conditions of a run", () => {
  it("are met with the limits of production", () => {
    expect(findMissed(asInProduction)).toEqual([]);
  });

  it("are missed with more memory, other processors or a missing service", () => {
    const [api, web] = asInProduction;
    if (api === undefined || web === undefined) throw new Error("A service is missing");
    expect(findMissed([{ ...api, memory: 2 * api.memory }, web])).toEqual([
      "memory limit of api, as in production",
    ]);
    expect(findMissed([api, { ...web, processors: "0-7" }])).toEqual([
      "processors of web, as in production",
    ]);
    // Without a limit, Docker says 0.
    expect(findMissed([{ ...api, memory: 0 }])).toHaveLength(3);
  });

  it("are missed without a processor for the generator", () => {
    expect(judgeGenerator(0).met).toBe(false);
    expect(judgeGenerator(-2).met).toBe(false);
    expect(judgeGenerator(1).met).toBe(true);
  });

  it("understand sizes and lists of processors", () => {
    expect(toBytes("384m")).toBe(402_653_184);
    expect(() => toBytes("384")).toThrow("384 is no size");
    expect(listProcessors("0-3,6")).toEqual([0, 1, 2, 3, 6]);
    expect(listProcessors("")).toEqual([]);
    expect(() => listProcessors("a")).toThrow("no list");
  });
});

describe("The statistics of Docker", () => {
  it("give processors and memory", () => {
    const line = describeLine({ CPUPerc: "150.50%", MemUsage: "96.5MiB / 384MiB" });
    expect(parseStatistics(`\u001B[2J\u001B[H${line}\u001B[K`)).toEqual({
      name: "a-web-1",
      use: { processors: 1.505, memory: 96.5 * 1024 ** 2, memoryLimit: 384 * 1024 ** 2 },
    });
  });

  it("give no use of a service that does not run", () => {
    const line = describeLine({ CPUPerc: "--", MemUsage: "-- / --" });
    expect(parseStatistics(line)).toEqual({ name: "a-web-1", use: undefined });
    expect(parseStatistics("\u001B[K")).toBeUndefined();
  });
});
