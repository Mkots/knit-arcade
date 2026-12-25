import { bootstrap, createPier, deploy, readSettings, type Release } from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";

const GIGABYTE = 1024 ** 3;
const SERVER = "192.0.2.1";

interface State {
  readonly version?: string;
  readonly status?: number;
  readonly free?: number;
  readonly memory?: number;
}

/** A Pier that answers questions about the server, and records everything else as a change. */
function createStub({ version = "1.9.0", status = 200, free = 50, memory = 6 }: State = {}) {
  const changes: string[] = [];
  const answers: Record<string, unknown> = {
    "/api/v1/health": { version, docker: true },
    "/api/v1/stacks": [],
    "/api/v1/system/metrics": {
      memory_total: 8 * GIGABYTE,
      memory_used: (8 - memory) * GIGABYTE,
      disks: [{ mount: "/", total: 100 * GIGABYTE, available: free * GIGABYTE }],
    },
  };
  const pier = createPier({
    url: "https://pier.example",
    token: "secret-token",
    fetch: async ({ pathname }, { method }) => {
      if (method !== "GET") changes.push(`${method} ${pathname}`);
      return Response.json(answers[pathname] ?? {}, { status });
    },
  });
  return { pier, changes };
}

const entry = { commit: "0".repeat(40), image: "image" };
const release: Release = {
  version: "v1.0.0",
  commit: entry.commit,
  applications: { api: entry, web: entry, sandbox: entry, ui: entry, jobs: entry },
};
const silent = { mask: () => {}, report: () => {} };
const lead = async () => [SERVER];
const readFailure = (action: Promise<unknown>) => action.then(() => "", String);

describe("Before provisioning", () => {
  // [test:production-infrastructure/fr-002#1]
  it("names everything that the server lacks, and changes nothing", async () => {
    const { pier, changes } = createStub({ version: "2.0.0", free: 4, memory: 1 });
    const wrong = new Map([
      ["api.knit-arcade.win", []],
      ["ui.knit-arcade.win", ["192.0.2.9"]],
    ]);
    const failure = await readFailure(
      bootstrap({ pier, resolve: async (name) => wrong.get(name) ?? [SERVER], ...silent }),
    );

    expect(failure).toContain("Pier has the version 2.0.0");
    expect(failure).toContain("Only 4.0 GB (4 percent) of the disk are free");
    expect(failure).toMatch(/Only 1024 MB of memory are free, the new services need \d{4} MB/);
    expect(failure).toContain("api.knit-arcade.win does not lead to the server");
    expect(failure).toContain("ui.knit-arcade.win does not lead to the server");
    expect(failure).not.toContain("s3.knit-arcade.win");
    expect(changes).toEqual([]);
  });
});

describe("Before a deployment", () => {
  // [test:production-infrastructure/fr-039#1]
  it("stops with 9 percent of the disk free, and names the free space", async () => {
    const { pier, changes } = createStub({ free: 9 });
    const failure = await readFailure(deploy({ pier, release, ...silent }));
    expect(failure).toContain("Only 9.0 GB (9 percent) of the disk are free");
    expect(changes).toEqual([]);

    // With 10 percent, the next check is the one that stops it.
    const enough = await readFailure(deploy({ ...createStub({ free: 10 }), release, ...silent }));
    expect(enough).not.toContain("disk");
  });

  // [test:production-infrastructure/fr-005-pier#1]
  it("stops if Pier does not answer, and says so", async () => {
    const pier = createPier({ url: "http://127.0.0.1:9", token: "secret-token" });
    const failure = await readFailure(deploy({ pier, release, ...silent }));
    expect(failure).toContain("Pier does not answer");
    expect(failure).not.toContain("secret-token");
    expect(await readFailure(bootstrap({ pier, resolve: lead, ...silent }))).toContain(
      "Pier does not answer",
    );
  });

  it("names every setting that is missing or not valid, without a value", () => {
    expect(() => readSettings({ PIER_TOKEN: " " })).toThrow(
      "Missing or not valid: PIER_URL, PIER_TOKEN",
    );
    expect(() => readSettings({ PIER_URL: "no-address", PIER_TOKEN: "secret-token" })).toThrow(
      /^Missing or not valid: PIER_URL$/,
    );
  });
});
