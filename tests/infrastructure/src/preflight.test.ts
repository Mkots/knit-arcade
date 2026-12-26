import {
  backUp,
  bootstrap,
  createPier,
  deploy,
  type Pier,
  PierError,
  readSettings,
  type Release,
  restore,
  updateStack,
} from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";

const GIGABYTE = 1024 ** 3;
const SERVER = "192.0.2.1";

interface State {
  readonly version?: string;
  readonly status?: number;
  readonly free?: number;
  readonly memory?: number;
  readonly docker?: boolean;
}

/** A Pier that answers questions about the server, and records everything else as a change. */
function createStub({
  version = "1.10.0",
  status = 200,
  free = 50,
  memory = 6,
  docker = true,
}: State = {}) {
  const changes: string[] = [];
  const answers: Record<string, unknown> = {
    "/api/v1/health": { version, docker },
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
    const { pier, changes } = createStub({ version: "2.0.0", free: 4, memory: 1, docker: false });
    const wrong = new Map([
      ["api.knit-arcade.win", []],
      ["ui.knit-arcade.win", ["192.0.2.9"]],
    ]);
    const failure = await readFailure(
      bootstrap({ pier, resolve: async (name) => wrong.get(name) ?? [SERVER], ...silent }),
    );

    expect(failure).toContain("Pier has the version 2.0.0");
    expect(failure).toContain("Docker does not answer");
    expect(failure).toContain("Only 4.0 GB (4 percent) of the disk are free");
    expect(failure).toMatch(/Only 1024 MB of memory are free, the new services need \d{4} MB/);
    expect(failure).toContain("api.knit-arcade.win does not lead to the server");
    expect(failure).toContain("ui.knit-arcade.win does not lead to the server");
    expect(failure).not.toContain("s3.knit-arcade.win");
    expect(changes).toEqual([]);
  });
});

describe("A change without an answer", () => {
  it("is not followed by a second one, and does not count as complete", async () => {
    const changes: unknown[] = [];
    const stack = { id: "1", name: "web", status: "running", yaml: "services: {}\n" };
    const pier = createPier({
      url: "https://pier.example",
      token: "secret-token",
      fetch: async ({ pathname }, { method, body = "" }) => {
        if (method === "PUT") {
          changes.push(JSON.parse(body));
          throw new Error("The connection was closed");
        }
        const answers: Record<string, unknown> = {
          "/api/v1/stacks": [stack],
          "/api/v1/stacks/1": stack,
        };
        return Response.json(answers[pathname] ?? {});
      },
    });
    const update = await updateStack(pier, "web", "services: { web: {} }\n");
    expect(update).toMatchObject({
      status: "unknown",
      reason: expect.stringContaining("may still be running"),
    });
    // Pier remembers this one, and without a mark the next deployment sends it again.
    expect(changes).toEqual([{ yaml: "services: { web: {} }\n", redeploy: true }]);
  });
});

const start = (pier: Pier) =>
  restore({ pier, backup: "2027-01-31T02-15-00Z", target: "production" });

describe("A restoration", () => {
  const JOBS = 'services:\n  schedule:\n    image: "jobs:1"\n';
  /** A Pier with every stack, in which some changes fail. */
  const createStacks = (fails: (id: string, yaml: string) => number | undefined) => {
    const names = ["data", "errors", "migrations", "api", "jobs"];
    const stacks = new Map(
      names.map((name) => [name, name === "jobs" ? JOBS : `# ${name}\nservices: {}\n`]),
    );
    const describeStack = (id: string) => ({
      id,
      name: `knit-arcade-${id}`,
      status: "running",
      yaml: stacks.get(id) ?? "",
    });
    const { pier } = createStub();
    const replaceStack = async (id: string, yaml: string) => {
      const status = fails(id, yaml);
      if (status === 0) throw new PierError("Pier does not answer");
      if (status !== undefined) throw new PierError(`Pier answered ${status}`, status);
      stacks.set(id, yaml);
    };
    const stub: Pier = {
      ...pier,
      findStack: async (name) => names.map(describeStack).find((stack) => stack.name === name),
      readEnvironment: async () => ({}),
      readLogs: async () => ["{}"],
      replaceStack,
      storeStack: async (id, yaml) => void stacks.set(id, yaml),
    };
    const isStopped = (id: string) => stacks.get(id)?.includes("placeholder:") ?? false;
    return { stub, isStopped };
  };
  it("starts everything again if stopping fails, and names the cause", async () => {
    const { stub, isStopped } = createStacks((id, yaml) =>
      id === "errors" && yaml.includes("placeholder:") ? 500 : undefined,
    );
    await expect(start(stub)).rejects.toThrow("Pier answered 500");
    expect(["errors", "migrations", "api"].filter(isStopped)).toEqual([]);
  });

  it("starts the API although the error tracking does not come back", async () => {
    const { stub, isStopped } = createStacks((id, yaml) =>
      id === "errors" && !yaml.includes("placeholder:") ? 500 : undefined,
    );
    await expect(start(stub)).rejects.toThrow("knit-arcade-errors: Pier answered 500");
    expect(["errors", "migrations", "api"].filter(isStopped)).toEqual(["errors"]);
  });

  it("keeps the data alone while nobody knows whether it still runs", async () => {
    const { stub, isStopped } = createStacks((id, yaml) =>
      id === "jobs" && yaml.includes("- production") ? 0 : undefined,
    );
    await expect(start(stub)).rejects.toThrow("may still be running");
    expect(["errors", "migrations", "api"].filter(isStopped)).toHaveLength(3);
  });
});

describe("Before a deployment", () => {
  // [test:production-infrastructure/fr-039#1]
  it("stops with 9 percent of the disk free, and names the free space", async () => {
    const { pier, changes } = createStub({ free: 9 });
    const failure = await readFailure(deploy({ pier, release, ...silent }));
    expect(failure).toContain("Only 9.0 GB (9 percent) of the disk are free");
    expect(changes).toEqual([]);

    const refused = await readFailure(backUp(pier));
    expect(refused).toContain("Only 9.0 GB (9 percent) of the disk are free");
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
