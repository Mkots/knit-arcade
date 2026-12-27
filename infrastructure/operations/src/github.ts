import { z } from "zod";

import { Refusal } from "./refusal.ts";
import { parseRelease, type Release } from "./release.ts";
import type { Run } from "./run.ts";

const MANIFEST = "release.json";
const checksSchema = z.array(z.object({ conclusion: z.string() }));
const releasesSchema = z.array(
  z.object({
    tag_name: z.string(),
    draft: z.boolean(),
    published_at: z.string().nullable(),
    assets: z.array(z.object({ name: z.string() })),
  }),
);

/** Refuses a release that was not checked on the main branch, and returns the commit of one that was. */
// [impl:production-infrastructure/fr-025#2]
export async function confirmRelease(version: string, run: Run): Promise<string> {
  const commit = await run("git", ["rev-parse", "--verify", `refs/tags/${version}^{commit}`]);
  const branches = await run("git", ["branch", "--remotes", "--contains", commit]);
  if (!branches.split("\n").some((branch) => branch.trim() === "origin/main")) {
    throw new Refusal(`The commit ${commit} of ${version} is not on main`);
  }
  const state = await readChecks(commit, run);
  if (state !== "success") {
    throw new Refusal(`The checks of the commit ${commit} have to pass first, they are ${state}`);
  }
  return commit;
}

/** Says how the workflow CI ended for a commit on main. This is `missing` if it did not run there. */
export async function readChecks(commit: string, run: Run): Promise<string> {
  const answer = await run("gh", [
    "run",
    "list",
    "--workflow=ci.yml",
    "--branch=main",
    "--event=push",
    `--commit=${commit}`,
    "--json=conclusion",
  ]);
  const [latest] = checksSchema.parse(JSON.parse(answer));
  return latest === undefined ? "missing" : latest.conclusion || "still running";
}

/** Reads the manifest that belongs to a release. */
export async function fetchRelease(version: string, run: Run): Promise<Release> {
  const options = ["release", "download", version, `--pattern=${MANIFEST}`, "--output=-"];
  const release = parseRelease(await run("gh", options));
  if (release.version !== version) throw new Refusal(`The manifest of ${version} is not its own`);
  return release;
}

/** Finds the manifest of this release if it was built before, and of the one that was published before it. */
export async function findReleases(version: string, run: Run) {
  const { published, built } = await listReleases(version, run);
  const before = built.find(({ time }) => time < published);
  return {
    isBuilt: built.some(({ name }) => name === version),
    before: before && (await fetchRelease(before.name, run)),
  };
}

/** Refuses to go back by accident, for example if somebody starts the workflow of an old release again. */
export async function requireNewest(version: string, run: Run): Promise<void> {
  const { published, built } = await listReleases(version, run);
  const [newest] = built;
  if (newest === undefined || newest.time <= published) return;
  throw new Refusal(`${newest.name} is newer than ${version}. Use pnpm infra:deploy to go back`);
}

/** The releases that have a manifest, the newest first, and the time when this one was published. */
async function listReleases(version: string, run: Run) {
  const answer = await run("gh", ["api", "repos/{owner}/{repo}/releases?per_page=100"]);
  const releases = releasesSchema
    .parse(JSON.parse(answer))
    .filter(({ draft }) => !draft)
    .map(({ tag_name, published_at, assets }) => ({
      name: tag_name,
      // All times of GitHub have the same format, so they can be compared as texts.
      time: published_at ?? "",
      isBuilt: assets.some(({ name }) => name === MANIFEST),
    }))
    .toSorted((a, b) => b.time.localeCompare(a.time));
  const published = releases.find(({ name }) => name === version)?.time;
  if (published === undefined) throw new Refusal(`${version} is not published on GitHub`);
  return { published, built: releases.filter(({ isBuilt }) => isBuilt) };
}

/** GitHub refuses a second file with the same name, so a manifest is never replaced. */
export async function attachRelease(file: string, version: string, run: Run): Promise<void> {
  await run("gh", ["release", "upload", version, file]);
}
