import { readdir } from "node:fs/promises";

import { readDefinition } from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

const networkSchema = z.record(
  z.string(),
  z.object({ ipv4_address: z.string().optional() }).nullable(),
);
const serviceSchema = z.object({
  environment: z.record(z.string(), z.string()).default({}),
  networks: z
    .union([
      networkSchema,
      z
        .array(z.string())
        .transform((names) =>
          networkSchema.parse(Object.fromEntries(names.map((name) => [name, {}]))),
        ),
    ])
    .default({}),
  ports: z.array(z.string()).default([]),
  mem_limit: z.string().optional(),
  read_only: z.boolean().optional(),
  cap_drop: z.array(z.string()).optional(),
  volumes: z.unknown().optional(),
});
const definitionSchema = z.object({
  services: z.record(z.string(), serviceSchema),
  networks: z.record(z.string(), z.object({ internal: z.boolean().optional() })).default({}),
});

const read = async (file: string) => definitionSchema.parse(parse(await readDefinition(file)));
const readService = async (file: string, name: string) =>
  serviceSchema.parse((await read(file)).services[name]);

// What the role of the database, the credential of the storage and a restoration really allow is in bootstrap.test.ts and
// restore.test.ts, because both need all services.
describe("The content management in production", () => {
  it("runs with 640 MB, without rights and without data of its own", async () => {
    const cms = await readService("cms.yaml", "cms");
    expect(cms.mem_limit).toBe("640m");
    expect(cms.read_only).toBe(true);
    expect(cms.cap_drop).toEqual(["ALL"]);
    expect(cms.volumes).toBeUndefined();
    expect(cms.ports).toEqual(["127.0.0.1:18085:3003"]);
  });

  it("only uses the role of its own schema, also for its migrations", async () => {
    const services = [
      await readService("cms.yaml", "cms"),
      await readService("cms-migrations.yaml", "migrate"),
    ];
    for (const { environment } of services) {
      expect(environment["CMS_DATABASE_URL"]).toMatch(
        /^postgres:\/\/knit_cms:\$\{POSTGRES_CMS_PASSWORD\}@/,
      );
      expect(environment["ASSETS_ACCESS_KEY"]).toBe("${STORAGE_CMS_USER}");
      const names = JSON.stringify(environment);
      expect(names).not.toMatch(/POSTGRES_(?!CMS)|STORAGE_(?!CMS)|TICKET|GATEWAY|VALKEY/);
    }
  });

  it("reaches the listener of the API, which has no public route", async () => {
    const [cms, api, { networks }] = await Promise.all([
      readService("cms.yaml", "cms"),
      readService("api.yaml", "api"),
      read("api.yaml"),
    ]);
    const { INTERNAL_HOST: host, INTERNAL_PORT: port } = api.environment;
    expect(cms.environment["INTERNAL_API_URL"]).toBe(`http://${host}:${port}`);
    expect(api.networks["internal"]?.ipv4_address).toBe(host);
    expect(networks["internal"]?.internal).toBe(true);
    // The proxy only gets to the ports that are published here.
    expect(api.ports).toEqual([`127.0.0.1:18082:${api.environment["API_PORT"]}`]);
    expect(port).not.toBe(api.environment["API_PORT"]);
  });

  it("signs with a key of which the API only has the other half", async () => {
    const cms = await readService("cms.yaml", "cms");
    const api = await readService("api.yaml", "api");
    const keyId = cms.environment["ADMIN_PROOF_KEY_ID"];
    expect(api.environment["ADMIN_PROOF_PUBLIC_KEYS"]).toBe(
      `{"${keyId}":"\${ADMIN_PROOF_PUBLIC_KEY}"}`,
    );
    expect(JSON.stringify(api.environment)).not.toContain("ADMIN_PROOF_PRIVATE_KEY");
  });

  it("has an address that no other service has", async () => {
    const files = await readdir(new URL("../../../infrastructure/stacks/", import.meta.url));
    const definitions = await Promise.all(files.map(read));
    const addresses = definitions
      .flatMap(({ services }) => Object.values(services))
      .flatMap(({ networks }) => Object.values(networks))
      .flatMap((network) => network?.ipv4_address ?? []);
    expect(addresses).toContain("10.87.10.14");
    expect(new Set(addresses).size).toBe(addresses.length);
  });
});
