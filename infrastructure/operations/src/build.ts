import { resolve } from "node:path";

import { z } from "zod";

import type { ApplicationName } from "./inventory.ts";
import type { Release } from "./release.ts";
import type { Run } from "./run.ts";

interface Recipe {
  /** The package in the workspace. Turborepo knows what it depends on. */
  readonly workspace: string;
  readonly dockerfile: string;
  readonly context: string;
  readonly options?: readonly string[];
  /** What the image has besides the package. */
  readonly files?: readonly string[];
  /** For the build outside of the image. Without it, the Dockerfile builds the package. */
  readonly environment?: Readonly<Record<string, string>>;
  /** Where the build has source maps: in a stage of the Dockerfile, or in a directory of the package. */
  readonly maps?: { readonly stage: string } | { readonly directory: string };
}

const SCRIPTS = "infrastructure/docker";
const staticOptions = (application: string) => [
  `--build-context=scripts=${SCRIPTS}`,
  `--build-arg=APPLICATION=${application}`,
];

const RECIPES: Readonly<Record<ApplicationName, Recipe>> = {
  api: {
    workspace: "@knit-arcade/api",
    dockerfile: "application.Dockerfile",
    context: ".",
    options: ["--target=api"],
  },
  "game-server": {
    workspace: "@knit-arcade/game-server",
    dockerfile: "application.Dockerfile",
    context: ".",
    options: ["--target=game-server"],
  },
  cms: {
    workspace: "@knit-arcade/cms",
    dockerfile: "application.Dockerfile",
    context: ".",
    options: ["--target=cms"],
  },
  web: {
    workspace: "@knit-arcade/web",
    dockerfile: "application.Dockerfile",
    context: ".",
    options: ["--target=web"],
    files: ["infrastructure/games/production.json", `${SCRIPTS}/take-maps.sh`],
    maps: { stage: "maps" },
  },
  sandbox: {
    workspace: "@knit-arcade/game-sandbox",
    dockerfile: "static.Dockerfile",
    context: "apps/game-sandbox/dist",
    options: staticOptions("sandbox"),
    files: [`${SCRIPTS}/publish.sh`, `${SCRIPTS}/take-maps.sh`],
    maps: { directory: "dist/assets" },
    environment: { VITE_TRUSTED_HOST_ORIGINS: "https://knit-arcade.win" },
  },
  "memory-grid": {
    workspace: "@knit-arcade/memory-grid",
    dockerfile: "static.Dockerfile",
    context: "games/memory-grid/dist",
    options: staticOptions("memory-grid"),
    files: [`${SCRIPTS}/publish.sh`],
    environment: { VITE_TRUSTED_HOST_ORIGINS: "https://knit-arcade.win" },
  },
  "meteor-rush": {
    workspace: "@knit-arcade/meteor-rush",
    dockerfile: "static.Dockerfile",
    context: "games/meteor-rush/dist",
    options: staticOptions("meteor-rush"),
    files: [`${SCRIPTS}/publish.sh`],
    environment: { VITE_TRUSTED_HOST_ORIGINS: "https://knit-arcade.win" },
  },
  "dungeon-run": {
    workspace: "@knit-arcade/dungeon-run",
    dockerfile: "static.Dockerfile",
    context: "games/dungeon-run/dist",
    options: staticOptions("dungeon-run"),
    files: [`${SCRIPTS}/publish.sh`],
    environment: { VITE_TRUSTED_HOST_ORIGINS: "https://knit-arcade.win" },
  },
  ui: {
    workspace: "@knit-arcade/ui",
    dockerfile: "static.Dockerfile",
    context: "packages/ui/dist",
    options: staticOptions("ui"),
    files: [`${SCRIPTS}/publish.sh`],
    environment: {},
  },
  jobs: {
    workspace: "@knit-arcade/jobs",
    dockerfile: "jobs.Dockerfile",
    context: "infrastructure/jobs/dist",
    environment: {},
  },
};

const planSchema = z.object({ packages: z.array(z.string()) });

/** Compares the checkout with an earlier commit. Returns `undefined` if that is not possible. */
export async function hasChanged(
  application: ApplicationName,
  since: string,
  run: Run,
): Promise<boolean | undefined> {
  const { workspace, dockerfile, files = [] } = RECIPES[application];
  const others = [`${SCRIPTS}/${dockerfile}`, `${SCRIPTS}/${dockerfile}.dockerignore`, ...files];
  try {
    // This file is the rest of the recipe.
    const paths = [...others, "infrastructure/operations/src/build.ts"];
    if (await run("git", ["diff", "--name-only", since, "HEAD", "--", ...paths])) return true;
    const filter = `--filter=${workspace}...[${since}]`;
    const answer = await run("pnpm", ["exec", "turbo", "run", "build", filter, "--dry=json"]);
    return planSchema.parse(JSON.parse(answer)).packages.length > 0;
  } catch {
    return undefined;
  }
}

/** Shows what BuildKit thinks of the Dockerfile, without building it. */
export async function checkRecipe(application: ApplicationName, run: Run): Promise<void> {
  const { dockerfile, options = [] } = RECIPES[application];
  await run("docker", ["build", "--check", `--file=${SCRIPTS}/${dockerfile}`, ...options, "."]);
}

/**
 * Builds the image of an application for the server, and returns its local name. The source maps go to a directory next to
 * it, because anyone can download an image.
 */
export async function buildImage(
  application: ApplicationName,
  { commit, maps, run }: { readonly commit: string; readonly maps: string; readonly run: Run },
): Promise<string> {
  const { workspace, dockerfile, context, options = [], ...recipe } = RECIPES[application];
  const target = resolve(maps, application);
  if (recipe.environment !== undefined) {
    const build = ["exec", "turbo", "run", "build", `--filter=${workspace}`];
    // Only what gets an identifier for its source maps needs new names, see the settings of its build.
    const release = recipe.maps === undefined ? {} : { VITE_RELEASE: commit };
    await run("pnpm", build, { environment: { ...recipe.environment, ...release } });
  }
  if (recipe.maps !== undefined && "directory" in recipe.maps) {
    const script = ["exec", "sh", resolve(SCRIPTS, "take-maps.sh")];
    await run("pnpm", [`--filter=${workspace}`, ...script, recipe.maps.directory, target]);
  }
  const image = `ghcr.io/mkots/knit-arcade-${application}:${commit}`;
  await run("docker", [
    "build",
    "--load",
    "--platform=linux/amd64",
    `--file=${SCRIPTS}/${dockerfile}`,
    `--build-arg=COMMIT=${commit}`,
    `--tag=${image}`,
    ...options,
    context,
  ]);
  if (recipe.maps !== undefined && "stage" in recipe.maps) {
    const stage = [`--target=${recipe.maps.stage}`, `--output=type=local,dest=${target}`];
    await run("docker", ["build", `--file=${SCRIPTS}/${dockerfile}`, ...stage, context]);
  }
  return image;
}

const configSchema = z.object({
  // Docker leaves out what the image does not say.
  User: z.string().default(""),
  Labels: z.record(z.string(), z.string()).nullish(),
});

/** What must not be in an image, because anyone can download it. */
const FORBIDDEN = [
  { reason: "a file with settings", pattern: /\/\.env[^/]*$/ },
  { reason: "the history", pattern: /\/\.git\// },
  { reason: "a source map", pattern: /^\/(?!.*\/node_modules\/).*\.map$/ },
  { reason: "a development tool", pattern: /\/node_modules\/(typescript|vite|vitest|turbo)\// },
];

/** Returns a sentence for each kind of file that must not be in an image. */
export const findForbidden = (files: readonly string[]): string[] =>
  FORBIDDEN.flatMap(({ reason, pattern }) => {
    const found = files.find((file) => pattern.test(file));
    return found === undefined ? [] : [`It has ${reason}: ${found}`];
  });

/** Tests the content of a built image. No image that fails is published. */
// [impl:production-infrastructure/fr-009#1]
export async function checkImage(image: string, commit: string, run: Run): Promise<void> {
  const inspect = ["image", "inspect", "--format={{json .Config}}", image];
  const { User, Labels } = configSchema.parse(JSON.parse(await run("docker", inspect)));
  const problems: string[] = [];
  if (!/^[1-9]\d*:[1-9]\d*$/.test(User)) problems.push(`It runs as "${User}"`);
  if (Labels?.["org.opencontainers.image.revision"] !== commit) problems.push("It has no commit");

  const find = ["/", "-xdev", "-type", "f", "-not", "-path", "/proc/*"];
  const container = ["run", "--rm", "--network=none", "--user=0", "--entrypoint=find", image];
  const files = (await run("docker", [...container, ...find])).split("\n");
  problems.push(...findForbidden(files));
  if (problems.length > 0) throw new Error(`${image}\n${problems.join("\n")}`);
}

/** Publishes the image that was tested, and returns the entry of the manifest with its digest. */
export async function pushImage(
  image: string,
  commit: string,
  run: Run,
): Promise<Release["applications"]["api"]> {
  const push = () => run("docker", ["push", "--quiet", image]);
  // GHCR creates a package during its first push, and refuses the rest of that push.
  await push().catch(push);
  const digests = await run("docker", [
    "image",
    "inspect",
    "--format={{json .RepoDigests}}",
    image,
  ]);
  const [repository] = image.split(":");
  const digest = z
    .array(z.string())
    .parse(JSON.parse(digests))
    .find((entry) => entry.startsWith(`${repository}@`));
  if (digest === undefined) throw new Error(`${image} has no digest after it was published`);
  return { commit, image: digest };
}
