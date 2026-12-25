import { glob } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { read, root } from "./repository.ts";

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

const versionsSchema = z.record(z.string(), z.string());
const manifestSchema = z.object({
  engines: z.object({ runtime: z.object({ name: z.string(), version: z.string() }) }).optional(),
  packageManager: z.string().optional(),
  dependencies: versionsSchema.default({}),
  devDependencies: versionsSchema.default({}),
  optionalDependencies: versionsSchema.default({}),
});

async function readManifest(path: string): Promise<z.infer<typeof manifestSchema>> {
  return manifestSchema.parse(JSON.parse(await read(path)));
}

async function readPinnedTool(name: string): Promise<string | undefined> {
  return new RegExp(`^${name} = "(.+)"$`, "m").exec(await read("mise.toml"))?.[1];
}

// [test:engineering-foundation/fr-001#1]
describe("The toolchain", () => {
  it("has one version of Node.js", async () => {
    const node = await readPinnedTool("node");
    expect(node).toMatch(EXACT_VERSION);
    expect((await readManifest("package.json")).engines?.runtime).toEqual({
      name: "node",
      version: node,
    });
  });

  it("has one version of pnpm", async () => {
    const pnpm = await readPinnedTool("pnpm");
    expect(pnpm).toMatch(EXACT_VERSION);
    expect((await readManifest("package.json")).packageManager).toBe(`pnpm@${pnpm}`);
  });

  it("has an exact version of every dependency in the catalog", async () => {
    const { catalog } = z
      .object({ catalog: versionsSchema })
      .parse(parse(await read("pnpm-workspace.yaml")));
    expect(Object.keys(catalog)).not.toHaveLength(0);
    for (const [name, version] of Object.entries(catalog)) {
      expect(version, name).toMatch(EXACT_VERSION);
    }
  });

  it("lets packages only use the catalog and each other", async () => {
    const paths = await Array.fromAsync(
      glob(["package.json", "{apps,games,packages,tests}/*/package.json"], { cwd: root }),
    );
    expect(paths.length).toBeGreaterThan(1);
    for (const path of paths) {
      const manifest = await readManifest(path);
      const versions = {
        ...manifest.dependencies,
        ...manifest.devDependencies,
        ...manifest.optionalDependencies,
      };
      for (const [name, version] of Object.entries(versions)) {
        expect(["catalog:", "workspace:*"], `${name} in ${path}`).toContain(version);
      }
    }
  });

  it("pins the images of the local services", async () => {
    const { services } = z
      .object({ services: z.record(z.string(), z.object({ image: z.string() })) })
      .parse(parse(await read("compose.yaml")));
    for (const [name, { image }] of Object.entries(services)) {
      expect(image, name).toMatch(/:\d+\.\d+(\.\d+)?-alpine$/);
    }
  });
});
