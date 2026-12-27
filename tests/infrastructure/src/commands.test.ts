import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import {
  type ApplicationName,
  checkImage,
  type Context,
  execute,
  hasChanged,
  run,
  type Run,
} from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

const ALPINE =
  "alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f";
const NAMES = [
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
] as const satisfies ApplicationName[];
const digest = (digit: string) => digit.repeat(64);

/** Records what an operation does. GitHub answers what the test says. */
function createContext(runner: Run, isInGitHub = true) {
  const outputs = new Map<string, string>();
  const reports: string[] = [];
  const context: Context = {
    run: runner,
    environment: {},
    isInGitHub,
    report: (line) => void reports.push(line),
    mask: () => {},
    output: async (name, value) => void outputs.set(name, value),
  };
  return { context, outputs, reports };
}

/** Has the tags, and names each new object of Git after its kind. */
function answerGit(
  path: string,
  { tags, bodies }: { readonly tags: readonly string[]; readonly bodies: unknown[] },
  input?: string,
): string {
  if (path.includes("matching-refs")) {
    return JSON.stringify(tags.map((tag) => ({ ref: `refs/tags/${tag}` })));
  }
  if (input !== undefined) bodies.push(JSON.parse(input));
  return path.split("/").at(-1) ?? "";
}

const refuse: Run = (program) => Promise.reject(new Error(`${program} was started`));
const describePackage = (name: string, dependencies = {}) =>
  JSON.stringify({ name: `@knit-arcade/${name}`, scripts: { build: "true" }, dependencies });

const createManifest = (version: string, from: string) =>
  JSON.stringify({
    version,
    commit: from,
    applications: Object.fromEntries(
      NAMES.map((name) => [
        name,
        { commit: from, image: `ghcr.io/mkots/knit-arcade-${name}@sha256:${digest("a")}` },
      ]),
    ),
  });

describe("The commands", () => {
  it.each([
    [[], "Unknown operation"],
    [["deploy"], "Something is missing"],
    [["deploy", "main"], "main is not a version"],
    [["deploy", "v1.0.0", "game"], "game is not one of"],
    [["deploy", "v1.0.0", "api;id"], "Unexpected character"],
    [["restore", "2027-01-31T02-15-00Z"], "Something is missing"],
    [["restore", "2027-01-31T02-15-00Z", "--target", "live"], "Say where"],
    [["status", "now"], "There is too much"],
  ])("refuse %j before anything is started", async (words, message) => {
    await expect(execute(words, createContext(refuse).context)).rejects.toThrow(message);
    await expect(execute(words, createContext(refuse, false).context)).rejects.toThrow(message);
  });

  it("ask GitHub to change production, because only GitHub has the token", async () => {
    const calls: string[][] = [];
    const record: Run = async (program, options) => {
      calls.push([program, ...options]);
      return "";
    };
    await execute(["rollback", "web", "v1.2.0"], createContext(record, false).context);
    expect(calls).toEqual([
      [
        "gh",
        "workflow",
        "run",
        "operations.yml",
        "--ref=main",
        "--raw-field=operation=rollback",
        "--raw-field=arguments=web v1.2.0",
      ],
    ]);
  });
});

describe("A release", () => {
  let repository: string;
  let checked = "";
  let outside = "";
  const git = (...options: string[]) =>
    run("git", ["-C", repository, "-c", "commit.gpgsign=false", ...options]);
  const commit = async (files: Record<string, string>) => {
    for (const [path, content] of Object.entries(files)) {
      const file = join(repository, path);
      /* oxlint-disable eslint/no-await-in-loop -- a few small files */
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, content);
      /* oxlint-enable eslint/no-await-in-loop */
    }
    await git("add", "--all");
    await git("commit", "--quiet", "--no-verify", "--message=change");
    return git("rev-parse", "HEAD");
  };
  beforeAll(async () => {
    repository = await mkdtemp(join(tmpdir(), "knit-release-"));
    await run("git", ["init", "--quiet", "--initial-branch=main", repository]);
    await git("config", "user.name", "Test");
    await git("config", "user.email", "test@example.com");
    checked = await commit({
      "package.json": JSON.stringify({ name: "root", packageManager: "pnpm@12.30.1" }),
      "pnpm-workspace.yaml": "packages: [packages/*]\n",
      "pnpm-lock.yaml":
        "lockfileVersion: '9.0'\nimporters:\n  .: {}\n  packages/api: {}\n  packages/database: {}\n  packages/web: {}\n",
      "turbo.json": JSON.stringify({ tasks: { build: {} } }),
      "packages/api/package.json": describePackage("api", {
        "@knit-arcade/database": "workspace:*",
      }),
      "packages/database/package.json": describePackage("database"),
      "packages/web/package.json": describePackage("web"),
    });
    await git("tag", "v1.0.0");
    await git("update-ref", "refs/remotes/origin/main", "HEAD");
    await git("checkout", "--quiet", "-b", "other");
    outside = await commit({ "other.txt": "not reviewed" });
    await git("tag", "v1.0.1");
    await git("checkout", "--quiet", "main");
  });
  afterAll(() => rm(repository, { recursive: true }));

  interface GitHub {
    readonly conclusion?: string;
    readonly releases?: readonly { version: string; manifest?: string }[];
    readonly tags?: readonly string[];
    /** Collects what is sent to create objects of Git. */
    readonly bodies?: unknown[];
  }
  /** Uses Git and Turborepo in the repository of the test, and answers for GitHub. */
  const createRun = (
    { conclusion, releases, tags = [], bodies = [] }: GitHub,
    calls: string[] = [],
  ): Run => {
    // The newest first. A release that is built is published, but has no manifest yet.
    const published = releases ?? [{ version: "v1.0.0" }];
    return async (program, options, settings) => {
      calls.push([program, ...options].join(" "));
      if (program === "git") return run("git", ["-C", repository, ...options], settings);
      if (program === "pnpm") return run("pnpm", [...options, `--cwd=${repository}`], settings);
      if (program !== "gh") throw new Error(`${program} is not expected`);
      if (options[0] === "run") {
        return JSON.stringify(conclusion === undefined ? [] : [{ conclusion }]);
      }
      const path = options.find((option) => option.startsWith("repos/{owner}/{repo}/git/"));
      if (path !== undefined) return answerGit(path, { tags, bodies }, settings?.input);
      if (options[0] === "api") {
        return JSON.stringify(
          published.map(({ version, manifest }, index) => ({
            tag_name: version,
            draft: false,
            published_at: `2027-01-0${9 - index}T00:00:00Z`,
            assets: manifest === undefined ? [] : [{ name: "release.json" }],
          })),
        );
      }
      if (options[1] === "download") {
        return published.find(({ version }) => version === options[2])?.manifest ?? "";
      }
      return "";
    };
  };
  const check = (since: string) =>
    Promise.all([hasChanged("api", since, createRun({})), hasChanged("web", since, createRun({}))]);

  // [test:production-infrastructure/fr-025#2]
  it("is built from a checked commit of main, and names each image by its digest", async () => {
    const asked: string[] = [];
    const { context, outputs } = createContext(createRun({ conclusion: "success" }, asked));
    await execute(["release-plan", "v1.0.0"], context);
    const question = asked.find((call) => call.startsWith("gh run list")) ?? "";
    // The checks of this commit on the main branch, and not those of a pull request.
    expect(question.split(" ")).toEqual(
      expect.arrayContaining(["--branch=main", "--event=push", `--commit=${checked}`]),
    );
    expect(outputs.get("commit")).toBe(checked);
    expect(outputs.get("applications")).toBe(JSON.stringify(NAMES));

    // Only the web application was built again. The others keep the image of the release before.
    const directory = await mkdtemp(join(tmpdir(), "knit-images-"));
    const web = { commit: outside, image: `ghcr.io/mkots/knit-arcade-web@sha256:${digest("b")}` };
    await writeFile(join(directory, "web.json"), JSON.stringify(web));
    const calls: string[] = [];
    const releases = [
      // Published later, so its images do not belong into this release.
      { version: "v1.0.2", manifest: createManifest("v1.0.2", "e".repeat(40)) },
      { version: "v1.0.1" },
      { version: "v1.0.0", manifest: createManifest("v1.0.0", checked) },
    ];
    const { context: second, reports } = createContext(createRun({ releases }, calls));
    const before = process.cwd();
    process.chdir(directory);
    try {
      await execute(["release-attach", "v1.0.1", outside, directory], second);
      expect(await readFile("release.json", "utf8")).toBe(reports[0]);
    } finally {
      process.chdir(before);
    }
    const manifest: unknown = JSON.parse(reports[0] ?? "");
    expect(manifest).toMatchObject({
      version: "v1.0.1",
      commit: outside,
      applications: {
        web,
        api: {
          commit: checked,
          image: `ghcr.io/mkots/knit-arcade-api@sha256:${digest("a")}`,
        },
      },
    });
    expect(calls.at(-1)).toBe("gh release upload v1.0.1 release.json");
  });

  // [test:production-infrastructure/fr-041-tag#1]
  it("gets a tag with every definition and its images, before it counts as complete", async () => {
    const directory = await mkdtemp(join(tmpdir(), "knit-images-"));
    const releases = [
      { version: "v1.0.1" },
      { version: "v1.0.0", manifest: createManifest("v1.0.0", checked) },
    ];
    const attach = async (tags: string[]) => {
      const calls: string[] = [];
      const bodies: unknown[] = [];
      const { context } = createContext(createRun({ releases, tags, bodies }, calls));
      const before = process.cwd();
      process.chdir(directory);
      try {
        await rm("release.json", { force: true });
        await execute(["release-attach", "v1.0.1", checked, directory], context);
      } finally {
        process.chdir(before);
      }
      return { bodies, last: calls.slice(-2) };
    };
    // A longer name is another tag.
    const { bodies, last } = await attach(["deploy/v1.0.10"]);
    const [tree, commitBody] = bodies;
    const { tree: files } = z
      .object({ tree: z.array(z.object({ path: z.string(), content: z.string() })) })
      .parse(tree);
    expect(files.map(({ path }) => path).toSorted()).toEqual(
      [
        "api",
        "cms-migrations",
        "cms",
        "dungeon-run",
        "game-server",
        "jobs",
        "memory-grid",
        "meteor-rush",
        "migrations",
        "sandbox",
        "ui",
        "web",
      ].map((name) => `knit-arcade-${name}/docker-compose.yml`),
    );
    for (const { path, content } of files) {
      expect(content, path).not.toContain("{{image}}");
      expect(content, path).toContain(`@sha256:${digest("a")}`);
    }
    expect(commitBody).toMatchObject({
      tree: "trees",
      parents: [],
      message: expect.stringContaining(checked),
    });
    const create = "gh api --method=POST repos/{owner}/{repo}/git/refs";
    expect(last).toEqual([
      `${create} --raw-field=ref=refs/tags/deploy/v1.0.1 --raw-field=sha=commits`,
      "gh release upload v1.0.1 release.json",
    ]);
    // An earlier run stopped between the tag and the manifest, so its images are not those of this one.
    const again = await attach(["deploy/v1.0.1"]);
    expect(again.last[0]).toContain("--method=PATCH");
    await rm(directory, { recursive: true });
  });

  it("is not deployed without a tag for Pier", async () => {
    const releases = [{ version: "v1.0.0", manifest: createManifest("v1.0.0", checked) }];
    const { context } = createContext(createRun({ releases, tags: ["deploy/v1.0.01"] }));
    await expect(execute(["deploy", "v1.0.0"], context)).rejects.toThrow(
      "v1.0.0 has no tag deploy/v1.0.0",
    );
  });

  // [test:production-infrastructure/fr-025-refused#2]
  it("is refused outside of main, or without passed checks, before anything is built", async () => {
    const calls: string[] = [];
    const { context, outputs } = createContext(createRun({ conclusion: "success" }, calls));
    await expect(execute(["release-plan", "v1.0.1"], context)).rejects.toThrow(
      `The commit ${outside} of v1.0.1 is not on main`,
    );
    for (const conclusion of ["failure", "", undefined]) {
      const unchecked = createContext(
        createRun(conclusion === undefined ? {} : { conclusion }, calls),
      );
      // oxlint-disable-next-line eslint/no-await-in-loop -- one case after the other
      await expect(execute(["release-plan", "v1.0.0"], unchecked.context)).rejects.toThrow(
        "have to pass first",
      );
    }
    expect(outputs.size).toBe(0);
    expect(calls.filter((call) => /docker|upload/.test(call))).toEqual([]);
  });

  it("is not built a second time if its manifest exists", async () => {
    const manifest = createManifest("v1.0.0", checked);
    const releases = [{ version: "v1.0.0", manifest }];
    const { context, outputs } = createContext(createRun({ conclusion: "success", releases }));
    await execute(["release-plan", "v1.0.0"], context);
    expect(Object.fromEntries(outputs)).toMatchObject({ applications: "[]", "is-built": "true" });
  });

  it("is not deployed by its workflow if a newer one exists", async () => {
    const releases = ["v1.0.1", "v1.0.0"].map((version) => ({
      version,
      manifest: createManifest(version, checked),
    }));
    const { context } = createContext(createRun({ releases }));
    await expect(execute(["release-confirm", "v1.0.1"], context)).resolves.toBeUndefined();
    await expect(execute(["release-confirm", "v1.0.0"], context)).rejects.toThrow(
      "v1.0.1 is newer than v1.0.0",
    );
  });

  it("finds changes in a package, in what it depends on, and in the files of its image", async () => {
    expect(await check(checked)).toEqual([false, false]);
    const database = await commit({ "packages/database/index.js": "changed" });
    expect(await check(checked)).toEqual([true, false]);
    await commit({ "infrastructure/games/production.json": "[]" });
    expect(await check(database)).toEqual([false, true]);
    // The commit is not in the history, for example after a force push.
    expect(await check("1".repeat(40))).toEqual([undefined, undefined]);
  });
});

describe("The build of an image", () => {
  const commit = "c".repeat(40);
  /** A Docker whose image runs as this user. */
  const createDocker = (user: string, calls: string[]): Run => {
    return async (program, options) => {
      const call = [program, ...options].join(" ");
      calls.push(call);
      if (call.includes("{{json .Config}}")) {
        const Labels = { "org.opencontainers.image.revision": commit };
        return JSON.stringify({ User: user, Labels });
      }
      if (!call.includes("{{json .RepoDigests}}")) return "";
      return JSON.stringify([`ghcr.io/mkots/knit-arcade-api@sha256:${digest("d")}`]);
    };
  };

  /** A registry that refuses the first images. */
  const createRegistry = (refusals: number, calls: string[]): Run => {
    const docker = createDocker("1000:1000", calls);
    return async (program, options, settings) => {
      const answer = await docker(program, options, settings);
      const pushes = calls.filter((call) => call.startsWith("docker push")).length;
      if (options[0] === "push" && pushes <= refusals) throw new Error("denied");
      return answer;
    };
  };

  it("publishes only what passed the inspection, and names what it published", async () => {
    const directory = await mkdtemp(join(tmpdir(), "knit-images-"));
    const words = ["release-build", "api", commit, directory, directory];
    const refused: string[] = [];
    const root = createContext(createDocker("", refused)).context;
    await expect(execute(words, root)).rejects.toThrow('It runs as ""');
    expect(refused.filter((call) => call.startsWith("docker push"))).toEqual([]);

    const calls: string[] = [];
    await execute(words, createContext(createDocker("1000:1000", calls)).context);
    const image = `ghcr.io/mkots/knit-arcade-api:${commit}`;
    expect(calls.filter((call) => call.startsWith("docker push"))).toEqual([
      `docker push --quiet ${image}`,
    ]);
    expect(JSON.parse(await readFile(join(directory, "api.json"), "utf8"))).toEqual({
      commit,
      image: `ghcr.io/mkots/knit-arcade-api@sha256:${digest("d")}`,
    });
    await rm(directory, { recursive: true });
  });

  it("publishes an image again if the registry has refused it once, and not more often", async () => {
    const directory = await mkdtemp(join(tmpdir(), "knit-images-"));
    const words = ["release-build", "api", commit, directory, directory];
    const once = createContext(createRegistry(1, [])).context;
    await expect(execute(words, once)).resolves.toBeUndefined();
    const calls: string[] = [];
    const always = createContext(createRegistry(9, calls)).context;
    await expect(execute(words, always)).rejects.toThrow("denied");
    expect(calls.filter((call) => call.startsWith("docker push"))).toHaveLength(2);
    await rm(directory, { recursive: true });
  });
});

describe("The validation", () => {
  it.each(["compose", "--check", "rhysd/actionlint"])("fails if %s refuses", async (word) => {
    const runner: Run = async (_, options) => {
      if (options.some((option) => option.startsWith(word))) throw new Error("Not valid");
      return "";
    };
    await expect(execute(["validate"], createContext(runner).context)).rejects.toThrow("Not valid");
  });
});

describe("A program that an operation runs", () => {
  it("may end before it has read its input, and its result decides", async () => {
    // More than a pipe holds, so that writing it always fails.
    const input = "x".repeat(4 * 1024 ** 2);
    await expect(run("true", [], { input })).resolves.toBe("");
    await expect(run("false", [], { input })).rejects.toThrow("false");
  });
});

describe("The content of an image", () => {
  const commit = "c".repeat(40);
  const build = async (name: string, instructions: string) => {
    const image = `knit-arcade-test-content:${name}`;
    const dockerfile = `FROM ${ALPINE}\nLABEL org.opencontainers.image.revision=${commit}\n${instructions}\n`;
    await run("docker", ["build", "--quiet", "--load", `--tag=${image}`, "-"], {
      input: dockerfile,
    });
    return image;
  };
  afterAll(() =>
    run("docker", ["image", "rm", "knit-arcade-test-content:good", "knit-arcade-test-content:bad"]),
  );

  it("is refused with settings, source maps, tools or the rights of root", async () => {
    const good = await build(
      "good",
      "RUN mkdir -p /app/node_modules/zod && touch /app/node_modules/zod/index.js.map /app/main.js\nUSER 1000:1000",
    );
    await expect(checkImage(good, commit, run)).resolves.toBeUndefined();
    await expect(checkImage(good, "d".repeat(40), run)).rejects.toThrow("It has no commit");

    const bad = await build(
      "bad",
      "RUN mkdir -p /app/node_modules/vite && touch /app/.env.local /app/main.js.map /app/node_modules/vite/index.js",
    );
    const checked = checkImage(bad, commit, run);
    await expect(checked).rejects.toThrow('It runs as ""');
    await expect(checked).rejects.toThrow("/app/.env.local");
    await expect(checked).rejects.toThrow("/app/main.js.map");
    await expect(checked).rejects.toThrow("/app/node_modules/vite/index.js");
  });
});
