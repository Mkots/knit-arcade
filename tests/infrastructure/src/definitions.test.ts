import { readdir, readFile } from "node:fs/promises";

import { PUBLIC_NAMES } from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

const stacks = new URL("../../../infrastructure/stacks/", import.meta.url);

const networksSchema = z
  .union([z.array(z.string()), z.record(z.string(), z.unknown())])
  .default([]);

const serviceSchema = z.object({
  image: z.string(),
  container_name: z.string().optional(),
  mem_limit: z.string().optional(),
  restart: z.string().optional(),
  build: z.unknown().optional(),
  env_file: z.array(z.string()).optional(),
  read_only: z.boolean().default(false),
  healthcheck: z.unknown().optional(),
  configs: z.array(z.unknown()).default([]),
  environment: z.record(z.string(), z.unknown()).default({}),
  logging: z.object({ options: z.record(z.string(), z.string()) }).optional(),
  ports: z.array(z.string()).default([]),
  networks: networksSchema,
});
const resourcesSchema = z.record(z.string(), z.object({ name: z.string().optional() })).default({});
const definitionSchema = z.object({
  services: z.record(z.string(), serviceSchema),
  networks: resourcesSchema,
  volumes: resourcesSchema,
});
const addressSchema = z.object({ data: z.object({ ipv4_address: z.string() }) });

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
    // Nothing is built on the server.
    expect(services.filter(({ service }) => service.build !== undefined)).toEqual([]);
  });

  it("give images of a release no file system to write to", () => {
    const own = services.filter(({ service }) => service.image === "{{image}}");
    expect(own.length).toBeGreaterThan(5);
    expect(own.filter(({ service }) => !service.read_only).map(({ id }) => id)).toEqual([]);
  });

  it("keep Pier from giving every credential of a stack to each of its services", () => {
    const released = new Set(
      services
        .filter(({ service }) => service.image === "{{image}}")
        .map(({ id }) => id.split(":")[0]),
    );
    const own = services.filter(
      ({ id }) => released.has(id.split(":")[0]) && !id.startsWith("task.yaml"),
    );
    expect(own.length).toBeGreaterThan(10);
    for (const { id, service } of own) expect(service.env_file, id).toEqual([]);
  });

  it("start every lasting service again, and let only these know the stores", async () => {
    const lasting = services.filter(({ service }) => service.healthcheck !== undefined);
    expect(lasting.length).toBeGreaterThan(6);
    const lost = lasting.filter(({ service }) => service.restart !== "unless-stopped");
    expect(lost.map(({ id }) => id)).toEqual([]);

    const users = definitions.filter(({ definition }) =>
      Object.values(definition.networks).some(({ name }) => name === "knit-arcade-data"),
    );
    expect(users.map(({ file }) => file).toSorted()).toEqual([
      "api.yaml",
      "cms-migrations.yaml",
      "cms.yaml",
      "data.yaml",
      "jobs.yaml",
      "migrations.yaml",
    ]);
    const api = await readFile(new URL("api.yaml", stacks), "utf8");
    expect(api).toContain("postgres://knit_api:");
    expect(api).not.toMatch(/knit_migrations|_ADMIN_|ADMIN_PROOF_PRIVATE/);
  });

  it("leave the address of a store to this store, also while it is down", () => {
    const users = services.filter(({ service: { networks } }) =>
      (Array.isArray(networks) ? networks : Object.keys(networks)).includes("data"),
    );
    // The roles are created by the stack that starts the stores.
    const others = users.filter(({ id }) => id !== "data.yaml: roles");
    expect(others.length).toBeGreaterThan(5);
    const addresses = others.map(
      ({ service }) => addressSchema.parse(service.networks).data.ipv4_address,
    );
    expect(new Set(addresses).size).toBe(others.length);
  });

  it("give pictures an address that has a route and names the bucket of the CMS", () => {
    const environments = new Map(services.map(({ id, service }) => [id, service.environment]));
    const address = new URL(
      z.string().parse(environments.get("api.yaml: api")?.["MEDIA_PUBLIC_URL"]),
    );
    for (const id of ["cms.yaml: cms", "cms-migrations.yaml: migrate"])
      expect(environments.get(id)?.["MEDIA_PUBLIC_URL"]).toBe(address.href);
    const bucket = z.string().parse(environments.get("cms.yaml: cms")?.["ASSETS_BUCKET"]);
    expect(PUBLIC_NAMES).toContain(address.hostname);
    expect(address.pathname).toBe(`/${bucket}`);
  });

  it("bind the port of the API for other processes to the network without a way out", async () => {
    const definition = z
      .object({
        services: z.object({
          api: serviceSchema.extend({
            networks: z.object({ internal: z.object({ ipv4_address: z.string() }) }),
          }),
        }),
        networks: z.object({ internal: z.object({ name: z.string(), internal: z.boolean() }) }),
      })
      .parse(parse(await readFile(new URL("api.yaml", stacks), "utf8")));
    const { environment, networks, ports } = definition.services.api;
    expect(environment["INTERNAL_HOST"]).toBe(networks.internal.ipv4_address);
    expect(definition.networks.internal).toEqual({ name: "knit-arcade-internal", internal: true });
    expect(ports.join()).not.toContain(String(environment["INTERNAL_PORT"]));
  });

  it("replace a container when its config changes, which Compose does not notice", () => {
    const configured = services.filter(({ service }) => service.configs.length > 0);
    expect(configured).toHaveLength(4);
    for (const { id, service } of configured) {
      expect(service.environment["CONFIGS"], id).toBe("{{configs}}");
    }
  });

  it("give the web application addresses that a browser can reach, except that of the gateway", () => {
    const web = services.find(({ id }) => id === "web.yaml: web")?.service.environment ?? {};
    expect(web["API_URL"]).toBe("https://api.knit-arcade.win");
    const { API_INTERNAL_URL: inner, ...others } = web;
    const addresses = Object.values(others)
      .flatMap((value) => String(value).split(","))
      .filter((value) => value.includes("://"));
    expect(addresses).toHaveLength(8);
    for (const address of addresses) {
      expect(address).toMatch(/^(https|wss):\/\/([^/]+@)?([a-z]+\.)?knit-arcade\.win(\/\d+)?$/);
    }
    const api = services.find(({ id }) => id === "api.yaml: api")?.service;
    expect(inner).toBe(`http://${api?.container_name}:${String(api?.environment["API_PORT"])}`);
  });

  it("give the web application and the API the same key and origin", () => {
    const web = services.find(({ id }) => id === "web.yaml: web")?.service.environment ?? {};
    const api = services.find(({ id }) => id === "api.yaml: api")?.service.environment ?? {};
    for (const environment of [web, api]) {
      expect(environment["GATEWAY_KEY"]).toBe("${GATEWAY_KEY}");
      expect(environment["WEB_ORIGIN"]).toBe("https://knit-arcade.win");
    }
  });

  it("give the mail server to the API alone, and let it start without one", async () => {
    const users = services.filter(({ service }) => "SMTP_URL" in service.environment);
    expect(users.map(({ id }) => id)).toEqual(["api.yaml: api"]);
    expect(users[0]?.service.environment).toMatchObject({
      SMTP_URL: "${SMTP_URL:-}",
      MAIL_FROM: "${MAIL_FROM:-}",
    });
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
