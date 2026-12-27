import { z } from "zod";

import { APPLICATION_NAMES, type ApplicationName } from "./inventory.ts";

const commitSchema = z.string().regex(/^[\da-f]{40}$/, "Must be a full commit");
const applicationSchema = z.object({
  commit: commitSchema,
  image: z
    .string()
    .regex(/^ghcr\.io\/mkots\/knit-arcade-[a-z-]+@sha256:[\da-f]{64}$/, "Must name a digest"),
});
const releaseSchema = z.object({
  version: z.string().regex(/^v\d+\.\d+\.\d+$/, "Must be a version such as v1.2.0"),
  commit: commitSchema,
  applications: z.object({
    api: applicationSchema,
    // Releases from before an optional application do not have it, and can still be deployed.
    "game-server": applicationSchema.optional(),
    cms: applicationSchema.optional(),
    web: applicationSchema,
    sandbox: applicationSchema,
    "memory-grid": applicationSchema.optional(),
    "meteor-rush": applicationSchema.optional(),
    "dungeon-run": applicationSchema.optional(),
    ui: applicationSchema,
    jobs: applicationSchema,
  } satisfies Record<ApplicationName, z.ZodType>),
});

/** The content of `release.json`, see the contract of the operations. */
export type Release = z.infer<typeof releaseSchema>;

export function parseRelease(content: string): Release {
  const parsed = releaseSchema.safeParse(JSON.parse(content));
  if (!parsed.success) {
    throw new Error(`The manifest is not valid\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

/** The applications that a release has, in the order of their deployment. */
export function findApplications({ applications }: Pick<Release, "applications">) {
  return APPLICATION_NAMES.filter((name) => applications[name] !== undefined);
}

interface AffectedOptions {
  readonly before: Release | undefined;
  /** Says if an application changed since a commit, or `undefined` if that cannot be determined. */
  readonly hasChanged: (
    application: ApplicationName,
    since: string,
  ) => Promise<boolean | undefined>;
}

/** Selects the applications to build. Each one is compared with the commit of its own image. */
// [impl:production-infrastructure/fr-024#2]
export async function findAffected({
  before,
  hasChanged,
}: AffectedOptions): Promise<ApplicationName[]> {
  if (before === undefined) return [...APPLICATION_NAMES];
  const { applications } = before;
  const answers = await Promise.all(
    APPLICATION_NAMES.map(async (name) => {
      const entry = applications[name];
      return entry === undefined || hasChanged(name, entry.commit);
    }),
  );
  if (answers.includes(undefined)) return [...APPLICATION_NAMES];
  return APPLICATION_NAMES.filter((_, index) => answers[index]);
}
