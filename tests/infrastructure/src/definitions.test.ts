import { readdir, readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

const stacks = new URL("../../../infrastructure/stacks/", import.meta.url);

const serviceSchema = z.object({
  image: z.string(),
  container_name: z.string().optional(),
  mem_limit: z.string().optional(),
  restart: z.string().optional(),
  logging: z.object({ options: z.record(z.string(), z.string()) }).optional(),
  ports: z.array(z.string()).default([]),
});
const resourcesSchema = z.record(z.string(), z.object({ name: z.string().optional() })).default({});
const definitionSchema = z.object({
  services: z.record(z.string(), serviceSchema),
  networks: resourcesSchema,
  volumes: resourcesSchema,
});

const files = (await readdir(stacks)).filter((file) => file !== "placeholder.yaml");
const definitions = await Promise.all(
  files.map(async (file) => {
    const content = await readFile(new URL(file, stacks), "utf8");
    return { file, definition: definitionSchema.parse(parse(content)) };
  }),
);
const services = definitions.flatMap(({ file, definition }) =>
  Object.entries(definition.services).map(([name, service]) => ({
    id: `${file}: ${name}`,
    service,
  })),
);

describe("The definitions of the stacks", () => {
  // [test:production-infrastructure/fr-001#1]
  it("identify every image by its content, or leave it to the release", () => {
    expect(services.length).toBeGreaterThan(15);
    const others = services.filter(
      ({ service: { image } }) =>
        image !== "{{image}}" && !/^[\w./-]+:[\w.-]+@sha256:[\da-f]{64}$/.test(image),
    );
    expect(others.map(({ id }) => id)).toEqual([]);
  });

  it("limit the memory and the logs of every service", () => {
    const unlimited = services.filter(
      ({ service: { mem_limit, logging } }) =>
        !/^\d+m$/.test(mem_limit ?? "") ||
        logging?.options["max-size"] === undefined ||
        logging.options["max-file"] === undefined,
    );
    expect(unlimited.map(({ id }) => id)).toEqual([]);
  });

  it("carry the name of the project, and open no port to the outside", () => {
    for (const { file, definition } of definitions) {
      const { networks, volumes } = definition;
      for (const [key, { name }] of [...Object.entries(networks), ...Object.entries(volumes)]) {
        expect(name, `${file}: ${key}`).toMatch(/^knit-arcade-/);
      }
    }
    for (const { id, service } of services) {
      const { container_name, ports } = service;
      expect(container_name ?? "pier-knit-arcade-", id).toMatch(/^pier-knit-arcade-/);
      for (const port of ports) expect(port, id).toMatch(/^127\.0\.0\.1:/);
    }
    const bound = services.flatMap(({ service }) =>
      service.ports.map((port) => port.split(":")[1]),
    );
    expect(new Set(bound).size).toBe(bound.length);
  });
});
