import { readFile } from "node:fs/promises";

import { getValkeyUrl, startValkey } from "@knit-arcade/test-services";
import { Valkey } from "iovalkey";
import { expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";

const composeSchema = z.object({
  services: z.record(
    z.string(),
    z.object({
      image: z.string(),
      ports: z.array(z.string()),
      healthcheck: z.object({ test: z.array(z.string()) }),
    }),
  ),
});

// [test:engineering-foundation/fr-002#1]
it("defines both stores with health checks, and keeps nothing of Valkey on disk", async () => {
  const file = new URL("../../../compose.yaml", import.meta.url);
  const { services } = composeSchema.parse(parse(await readFile(file, "utf8")));
  expect(Object.keys(services).toSorted()).toEqual(["postgres", "valkey"]);
  for (const { image, ports } of Object.values(services)) {
    expect(image).toMatch(/:\d+\.\d+/);
    expect(ports.every((port) => port.startsWith("127.0.0.1:"))).toBe(true);
  }

  const container = await startValkey();
  const before = new Valkey(getValkeyUrl(container));
  expect(await before.config("GET", "save")).toEqual(["save", ""]);
  expect(await before.config("GET", "appendonly")).toEqual(["appendonly", "no"]);
  await before.set("cached", "value");
  before.disconnect();

  await container.restart();
  const after = new Valkey(getValkeyUrl(container));
  expect(await after.get("cached")).toBeNull();
  after.disconnect();
  await container.stop();
});
