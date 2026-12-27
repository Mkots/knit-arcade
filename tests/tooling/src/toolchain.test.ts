import { glob } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

import { read, root } from "./repository.ts";

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;
const EXACT_PAYLOAD_VERSION = /^4\.\d+\.\d+(?:-beta\.\d+)?$/;
const EXACT_RELEASE = /^gh-release:[\w.-]+\/[\w.-]+@\d+\.\d+\.\d+$/;

const versionsSchema = z.record(z.string(), z.string());
const manifestSchema = z.object({
  engines: z
    .object({ runtime: z.object({ name: z.string(), version: z.string(), onFail: z.string() }) })
    .optional(),
  packageManager: z.string().optional(),
  dependencies: versionsSchema.default({}),
  devDependencies: versionsSchema.default({}),
  optionalDependencies: versionsSchema.default({}),
  dependenciesMeta: z.record(z.string(), z.object({ tool: z.boolean().optional() })).default({}),
});

async function readManifest(path: string): Promise<z.infer<typeof manifestSchema>> {
  return manifestSchema.parse(JSON.parse(await read(path)));
}

// [test:engineering-foundation/fr-001#1]
describe("The toolchain", () => {
  it("has one exact version of Node.js, which pnpm installs", async () => {
    const { engines } = await readManifest("package.json");
    expect(engines?.runtime).toEqual({
      name: "node",
      version: expect.stringMatching(EXACT_VERSION),
      onFail: "download",
    });
  });

  it("has one exact version of pnpm", async () => {
    const { packageManager } = await readManifest("package.json");
    expect(packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+$/);
  });

  it("names the versions of Node.js and pnpm nowhere else", async () => {
    const elsewhere = [
      "mise.toml",
      ".mise.toml",
      ".tool-versions",
      ".node-version",
      ".nvmrc",
      "{apps,games,infrastructure,packages,tests}/*/{.node-version,.nvmrc}",
    ];
    expect(await Array.fromAsync(glob(elsewhere, { cwd: root }))).toEqual([]);

    const paths = await Array.fromAsync(
      glob("{apps,games,infrastructure,packages,tests}/*/package.json", { cwd: root }),
    );
    for (const path of paths) {
      const { engines, packageManager } = await readManifest(path);
      expect({ engines, packageManager }, path).toEqual({});
    }
  });

  it("has an exact version of every dependency in the catalog", async () => {
    const { catalog } = z
      .object({ catalog: versionsSchema })
      .parse(parse(await read("pnpm-workspace.yaml")));
    expect(Object.keys(catalog)).not.toHaveLength(0);
    for (const [name, version] of Object.entries(catalog)) {
      // Payload 4 has no stable release yet. The research of feature 023 names the beta that passed its trial.
      const isPayload = name === "payload" || name.startsWith("@payloadcms/");
      expect(version, name).toMatch(isPayload ? EXACT_PAYLOAD_VERSION : EXACT_VERSION);
    }
  });

  it("lets packages only use the catalog, each other and exact releases of tools", async () => {
    const paths = await Array.fromAsync(
      glob(["package.json", "{apps,games,infrastructure,packages,tests}/*/package.json"], {
        cwd: root,
      }),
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
        const isTool = manifest.dependenciesMeta[name]?.tool === true;
        if (isTool && EXACT_RELEASE.test(version)) continue;
        expect(["catalog:", "workspace:*"], `${name} in ${path}`).toContain(version);
      }
    }
  });

  it("pins the images of the local services", async () => {
    const { services } = z
      .object({ services: z.record(z.string(), z.object({ image: z.string() })) })
      .parse(parse(await read("compose.yaml")));
    for (const [name, { image }] of Object.entries(services)) {
      expect(image, name).toMatch(/:(\d+\.\d+(\.\d+)?-alpine|v\d+\.\d+\.\d+)$/);
    }
  });
});
