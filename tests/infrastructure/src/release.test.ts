import {
  createPier,
  deploy,
  findAffected,
  parseRelease,
  type Release,
  renderDefinitions,
} from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";

const entry = (digit: string) => ({
  commit: digit.repeat(40),
  image: `ghcr.io/mkots/knit-arcade-api@sha256:${digit.repeat(64)}`,
});
const release: Release = {
  version: "v1.0.0",
  commit: "a".repeat(40),
  applications: {
    api: entry("1"),
    "game-server": entry("6"),
    cms: entry("8"),
    web: entry("2"),
    sandbox: entry("3"),
    "memory-grid": entry("7"),
    "meteor-rush": entry("8"),
    "dungeon-run": entry("9"),
    ui: entry("4"),
    jobs: entry("5"),
  },
};

describe("The affected applications", () => {
  // [test:production-infrastructure/fr-024#2]
  it("are those that changed since the commit of their own image", async () => {
    const asked: string[] = [];
    const affected = await findAffected({
      before: release,
      hasChanged: async (application, since) => {
        asked.push(`${application} ${since.slice(0, 1)}`);
        return application === "web";
      },
    });
    expect(affected).toEqual(["web"]);
    expect(asked).toEqual([
      "api 1",
      "game-server 6",
      "cms 8",
      "web 2",
      "sandbox 3",
      "memory-grid 7",
      "meteor-rush 8",
      "dungeon-run 9",
      "ui 4",
      "jobs 5",
    ]);
  });

  it("are all of them if the release before or one answer is unknown", async () => {
    const all = [
      "api",
      "game-server",
      "cms",
      "web",
      "sandbox",
      "memory-grid",
      "meteor-rush",
      "dungeon-run",
      "ui",
      "jobs",
    ];
    expect(await findAffected({ before: undefined, hasChanged: async () => false })).toEqual(all);
    expect(
      await findAffected({
        before: release,
        hasChanged: async (name) => (name === "ui" ? undefined : false),
      }),
    ).toEqual(all);
  });
});

describe("A release from before the Game Server", () => {
  const { "game-server": _, ...applications } = release.applications;
  const old: Release = { ...release, applications };

  it("is still valid, and the next release builds the Game Server", async () => {
    expect(parseRelease(JSON.stringify(old))).toEqual(old);
    expect(await findAffected({ before: old, hasChanged: async () => false })).toEqual([
      "game-server",
    ]);
  });

  it("has the definitions of its own applications, and refuses to deploy the other one", async () => {
    const paths = (await renderDefinitions(old)).map(({ path }) => path);
    expect(paths).toContain("knit-arcade-api/docker-compose.yml");
    expect(paths.join()).not.toContain("game-server");
    const pier = createPier({
      url: "https://pier.example",
      token: "token",
      fetch: () => Promise.reject(new Error("Pier was asked")),
    });
    await expect(
      deploy({ pier, release: old, applications: ["game-server"], mask: () => {} }),
    ).rejects.toThrow("v1.0.0 has no game-server");
  });
});

describe("The manifest of a release", () => {
  it("is read back as it was written", () => {
    expect(parseRelease(JSON.stringify(release))).toEqual(release);
  });

  it.each([
    ["a tag instead of a digest", { ...entry("1"), image: "ghcr.io/mkots/knit-arcade-api:v1" }],
    ["another registry", { ...entry("1"), image: `example.com/api@sha256:${"1".repeat(64)}` }],
    ["a short commit", { ...entry("1"), commit: "1111111" }],
    ["no entry for an application", undefined],
  ])("is refused with %s", (_, api) => {
    const changed = { ...release, applications: { ...release.applications, api } };
    expect(() => parseRelease(JSON.stringify(changed))).toThrow("applications.api");
  });
});
