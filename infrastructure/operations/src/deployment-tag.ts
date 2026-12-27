import { z } from "zod";

import { APPLICATIONS, insertImage, readDefinition } from "./inventory.ts";
import { Refusal } from "./refusal.ts";
import { findApplications, type Release } from "./release.ts";
import type { Run } from "./run.ts";

/** Where Pier reads the definitions of the applications. It has no login, so the repository has to be public. */
export const REPOSITORY = "https://github.com/Mkots/knit-arcade.git";
const PREFIX = "deploy/";
/** The tags that the panel of Pier offers for a deployment. */
export const TAG_PATTERN = `${PREFIX}v*`;
/** The name of the definition in the directory of its stack. */
export const DEFINITION = "docker-compose.yml";

const API = "repos/{owner}/{repo}/git";
const referencesSchema = z.array(z.object({ ref: z.string() }));

export const nameTag = (version: string) => `${PREFIX}${version}`;

/** The files of a deployment tag: each stack of each application, with the images of the release. */
export function renderDefinitions(release: Pick<Release, "applications">) {
  return Promise.all(
    findApplications(release).flatMap((application) =>
      APPLICATIONS[application].map(async ({ name, file }) => ({
        path: `${name}/${DEFINITION}`,
        content: insertImage(
          await readDefinition(file),
          release.applications[application]?.image ?? "",
        ),
      })),
    ),
  );
}

/**
 * Creates the tag that Pier deploys. The images are built after the tag of the release exists, so that one cannot name them.
 * Only for a release without a manifest: nothing was deployed from its tag yet, so one of an interrupted run is replaced.
 */
// [impl:production-infrastructure/fr-041#1]
export async function createTag(release: Release, run: Run): Promise<void> {
  const files = await renderDefinitions(release);
  const tree = await create("trees", run, {
    tree: files.map(({ path, content }) => ({ path, content, mode: "100644", type: "blob" })),
  });
  // After the commit of the release, this one would delete the workflows, which the token of a workflow may not do.
  const commit = await create("commits", run, {
    message: `Deploy ${release.version}\n\nRelease commit: ${release.commit}`,
    tree,
    parents: [],
  });
  const ref = `tags/${nameTag(release.version)}`;
  if (await hasTag(release.version, run)) {
    const fields = [`--raw-field=sha=${commit}`, "--field=force=true"];
    await run("gh", ["api", "--method=PATCH", `${API}/refs/${ref}`, ...fields]);
  } else {
    const fields = [`--raw-field=ref=refs/${ref}`, `--raw-field=sha=${commit}`];
    await run("gh", ["api", "--method=POST", `${API}/refs`, ...fields]);
  }
}

/** Refuses a release that Pier cannot deploy, before anything changes. */
export async function requireTag(version: string, run: Run): Promise<void> {
  if (await hasTag(version, run)) return;
  throw new Refusal(`${version} has no tag ${nameTag(version)}, so Pier cannot deploy it`);
}

async function hasTag(version: string, run: Run): Promise<boolean> {
  const tag = `tags/${nameTag(version)}`;
  // The answer also has longer names that start in the same way.
  const answer = await run("gh", ["api", `${API}/matching-refs/${tag}`]);
  return referencesSchema.parse(JSON.parse(answer)).some(({ ref }) => ref === `refs/${tag}`);
}

/** Creates an object of Git, and returns its hash. */
function create(kind: "trees" | "commits", run: Run, body: unknown): Promise<string> {
  const options = ["api", "--method=POST", `${API}/${kind}`, "--input=-", "--jq=.sha"];
  return run("gh", options, { input: JSON.stringify(body) });
}
