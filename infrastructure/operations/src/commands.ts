import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { bootstrap } from "./bootstrap.ts";
import { buildImage, checkImage, hasChanged, pushImage } from "./build.ts";
import { deploy } from "./deploy.ts";
import { createTag, requireTag } from "./deployment-tag.ts";
import {
  attachRelease,
  confirmRelease,
  fetchRelease,
  findReleases,
  requireNewest,
} from "./github.ts";
import { APPLICATION_NAMES, type ApplicationName } from "./inventory.ts";
import { createNetwork } from "./network.ts";
import { createPier, type Pier } from "./pier.ts";
import { findAffected, findApplications, parseRelease } from "./release.ts";
import { rotate } from "./rotate.ts";
import type { Run } from "./run.ts";
import { readSettings } from "./settings.ts";
import { checkProduction } from "./smoke.ts";
import { readUploadToken, uploadMaps } from "./source-maps.ts";
import { readStatus } from "./status.ts";
import { backUp, readVisits, restore } from "./tasks.ts";
import { validate } from "./validate.ts";
import { describeVisits } from "./web-vitals.ts";

export class UsageError extends Error {
  override name = "UsageError";
}

export interface Context {
  readonly run: Run;
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly isInGitHub: boolean;
  readonly report: (line: string) => void;
  /** Hides a value in all later output. */
  readonly mask: (value: string) => void;
  /** Hands a value to the next steps of the workflow. */
  readonly output: (name: string, value: string) => Promise<void>;
}

/** A new certificate and the first backup need a moment. */
const PATIENCE_MS = 5 * 60_000;

type Action = (context: Context) => Promise<void>;

interface Command {
  readonly usage: string;
  /** Throws a `UsageError` for wrong words, before anything is started anywhere. */
  readonly prepare: (words: readonly string[]) => Action;
}

/** These need the token of Pier, which only GitHub has. */
const REMOTE: Readonly<Record<string, Command>> = {
  status: { usage: "", prepare: expectNothing(showStatus) },
  bootstrap: { usage: "", prepare: expectNothing(provision) },
  deploy: { usage: "<version> [<application>...]", prepare: prepareDeployment },
  rollback: { usage: "<application> <version>", prepare: prepareRollback },
  backup: {
    usage: "",
    prepare: expectNothing(async (context) => context.report(await backUp(connect(context)))),
  },
  restore: { usage: "<backup> --target isolated|production", prepare: prepareRestoration },
  rotate: { usage: "<credential>", prepare: prepareRotation },
  smoke: { usage: "", prepare: expectNothing(checkFromOutside) },
  "web-vitals": { usage: "", prepare: expectNothing(showVisits) },
};

const LOCAL: Readonly<Record<string, Command>> = {
  validate: { usage: "", prepare: expectNothing(({ run, report }) => validate(run, report)) },
};

/** The steps of the workflow for a release. */
const STEPS: Readonly<Record<string, Command>> = {
  "release-plan": { usage: "<version>", prepare: preparePlan },
  "release-build": {
    usage: "<application> <commit> <images directory> <maps directory>",
    prepare: prepareBuild,
  },
  "release-confirm": { usage: "<version>", prepare: prepareConfirmation },
  "release-maps": { usage: "<maps directory>", prepare: prepareMaps },
  "release-attach": { usage: "<version> <commit> <directory>", prepare: prepareManifest },
};

/** Runs an operation here if it can run here, and asks GitHub to run it otherwise. */
export async function execute(words: readonly string[], context: Context): Promise<void> {
  const [name = "", ...rest] = words;
  const command = find(REMOTE, name) ?? find(LOCAL, name) ?? find(STEPS, name);
  if (command === undefined) {
    const names = Object.keys({ ...REMOTE, ...LOCAL });
    throw new UsageError(`Unknown operation. Use one of ${names.join(", ")}`);
  }
  const action = prepare(name, command, rest);
  if (find(REMOTE, name) === undefined || context.isInGitHub) await action(context);
  else await dispatch(name, rest, context);
}

function prepare(name: string, command: Command, words: readonly string[]): Action {
  try {
    // GitHub gets one text, so a word must not look like several.
    if (words.some((word) => !/^[\w.:/-]+$/.test(word)))
      throw new UsageError("Unexpected character");
    return command.prepare(words);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    const usage = `Usage: pnpm infra:${name} ${command.usage}`.trimEnd();
    throw new UsageError(`${error.message}\n${usage}`, { cause: error });
  }
}

function find(commands: Readonly<Record<string, Command>>, name: string): Command | undefined {
  return Object.hasOwn(commands, name) ? commands[name] : undefined;
}

async function dispatch(
  operation: string,
  words: readonly string[],
  { run, report }: Context,
): Promise<void> {
  await run("gh", [
    "workflow",
    "run",
    "operations.yml",
    "--ref=main",
    `--raw-field=operation=${operation}`,
    `--raw-field=arguments=${words.join(" ")}`,
  ]);
  report("Started in GitHub Actions. Follow it with: gh run watch");
}

function connect({ environment, mask }: Context): Pier {
  const settings = readSettings(environment);
  mask(settings.token);
  return createPier(settings);
}

function expectNothing(action: Action): Command["prepare"] {
  return (words) => {
    expectWords(words, 0);
    return action;
  };
}

function expectWords(words: readonly string[], minimum: number, maximum = minimum): void {
  if (words.length < minimum) throw new UsageError("Something is missing");
  if (words.length > maximum) throw new UsageError("There is too much");
}

function parseApplication(name: string): ApplicationName {
  const application = APPLICATION_NAMES.find((candidate) => candidate === name);
  if (application === undefined) {
    throw new UsageError(`${name} is not one of ${APPLICATION_NAMES.join(", ")}`);
  }
  return application;
}

function parseVersion(version: string): string {
  if (/^v\d+\.\d+\.\d+$/.test(version)) return version;
  throw new UsageError(`${version} is not a version such as v1.2.0`);
}

async function showStatus(context: Context): Promise<void> {
  const { lines, problems } = await readStatus(connect(context));
  for (const line of lines) context.report(line);
  if (problems.length > 0) throw new Error(`\nNot healthy\n${problems.join("\n")}`);
}

async function showVisits(context: Context): Promise<void> {
  for (const line of describeVisits(await readVisits(connect(context)))) context.report(line);
}

/** Looks at the public addresses and at the state that only Pier knows, and then uses the platform in a browser. */
async function checkFromOutside(context: Context): Promise<void> {
  const { run, report } = context;
  const pier = connect(context);
  const state = {
    name: "services and backups",
    run: async () => (await readStatus(pier)).problems.join(", ") || undefined,
  };
  const failed = await checkProduction({
    network: createNetwork(),
    others: [state],
    report,
    patienceMs: PATIENCE_MS,
  });
  if (failed.length > 0) throw new Error(`Production has a problem: ${failed.join(", ")}`);
  await run("pnpm", ["--filter=@knit-arcade/production-tests", "run", "check"]);
  report("ok      platform in a browser");
}

async function provision(context: Context): Promise<void> {
  const { mask, report } = context;
  await bootstrap({ pier: connect(context), resolve: createNetwork().resolve, mask, report });
}

function prepareDeployment(words: readonly string[]): Action {
  expectWords(words, 1, 1 + APPLICATION_NAMES.length);
  const [version = "", ...names] = words;
  const applications = names.length > 0 ? names.map(parseApplication) : undefined;
  return createDeployment(parseVersion(version), applications);
}

// [impl:production-infrastructure/fr-028#1]
function prepareRollback(words: readonly string[]): Action {
  expectWords(words, 2);
  const [name = "", version = ""] = words;
  return createDeployment(parseVersion(version), [parseApplication(name)]);
}

function createDeployment(version: string, applications?: readonly ApplicationName[]): Action {
  return async (context) => {
    const { run, mask, report } = context;
    const release = await fetchRelease(version, run);
    await requireTag(version, run);
    const selection = applications === undefined ? {} : { applications };
    const deployments = await deploy({ pier: connect(context), release, ...selection, mask });
    for (const { application, commit, image, time, result, reason = "" } of deployments) {
      report(
        `${time} ${application} ${version} ${commit} ${image}: ${result}\n${reason}`.trimEnd(),
      );
    }
    if (deployments.some(({ reason }) => reason !== undefined)) {
      throw new Error("The deployment failed. Applications after the failure were not changed");
    }
  };
}

function prepareRestoration(words: readonly string[]): Action {
  expectWords(words, 3);
  const [backup = "", option, target] = words;
  if (option !== "--target" || (target !== "isolated" && target !== "production")) {
    throw new UsageError("Say where to restore the backup");
  }
  return async (context) =>
    context.report(await restore({ pier: connect(context), backup, target }));
}

function prepareRotation(words: readonly string[]): Action {
  expectWords(words, 1);
  const [credential = ""] = words;
  return async (context) => {
    const stacks = await rotate({ pier: connect(context), credential, mask: context.mask });
    context.report(`${credential} is replaced in ${stacks.join(", ")}`);
  };
}

/** Decides what to build. A release that has its manifest already is only deployed again. */
function preparePlan(words: readonly string[]): Action {
  expectWords(words, 1);
  const version = parseVersion(words[0] ?? "");
  return async ({ run, output, report }) => {
    const commit = await confirmRelease(version, run);
    const { isBuilt, before } = await findReleases(version, run);
    const affected = isBuilt
      ? []
      : await findAffected({ before, hasChanged: (name, since) => hasChanged(name, since, run) });
    report(`${version} is ${commit}, build: ${affected.join(", ") || "nothing"}`);
    await output("commit", commit);
    await output("applications", JSON.stringify(affected));
    await output("is-built", String(isBuilt));
  };
}

/** Asks right before the deployment, because a newer release can have been faster. */
function prepareConfirmation(words: readonly string[]): Action {
  expectWords(words, 1);
  const version = parseVersion(words[0] ?? "");
  return ({ run }) => requireNewest(version, run);
}

function prepareBuild(words: readonly string[]): Action {
  expectWords(words, 4);
  const [name = "", commit = "", directory = "", maps = ""] = words;
  const application = parseApplication(name);
  return async ({ run }) => {
    const image = await buildImage(application, { commit, maps, run });
    await checkImage(image, commit, run);
    const entry = await pushImage(image, commit, run);
    await writeFile(join(directory, `${application}.json`), JSON.stringify(entry));
  };
}

function prepareMaps(words: readonly string[]): Action {
  expectWords(words, 1);
  const [directory = ""] = words;
  return async (context) => {
    const { run, mask, report } = context;
    const token = await readUploadToken(connect(context), mask);
    const applications = await uploadMaps({ directory, token, run });
    report(`Source maps: ${applications.join(", ") || "none"}`);
  };
}

/** Joins the new images with those of the release before, creates the deployment tag, and attaches the manifest. */
function prepareManifest(words: readonly string[]): Action {
  expectWords(words, 3);
  const [name = "", commit = "", directory = ""] = words;
  const version = parseVersion(name);
  return async ({ run, report }) => {
    const { before } = await findReleases(version, run);
    const built = await readEntries(directory);
    const applications = { ...before?.applications, ...built };
    const content = JSON.stringify({ version, commit, applications }, undefined, 2);
    // Refuses an incomplete manifest, for example after a build was lost.
    const release = parseRelease(content);
    const known = findApplications(release);
    const missing = APPLICATION_NAMES.filter((application) => !known.includes(application));
    if (missing.length > 0) throw new Error(`The release has no ${missing.join(", ")}`);
    await writeFile("release.json", content);
    // The manifest says that the release is complete, so it comes last.
    await createTag(release, run);
    await attachRelease("release.json", version, run);
    report(content);
  };
}

async function readEntries(directory: string): Promise<Record<string, unknown>> {
  const files = await readdir(directory);
  const entries = files.map(async (file) => {
    const entry: unknown = JSON.parse(await readFile(join(directory, file), "utf8"));
    return [file.replace(/\.json$/, ""), entry] as const;
  });
  return Object.fromEntries(await Promise.all(entries));
}
