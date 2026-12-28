import { z } from "zod";

/** Older results say less about today, because the runners and the services around them change. */
const LONGEST_AGE_MS = 24 * 60 * 60 * 1000;

const runsSchema = z.object({
  workflow_runs: z.array(
    z.object({
      id: z.int(),
      event: z.string(),
      conclusion: z.string().nullable(),
      head_sha: z.string(),
      html_url: z.string(),
      head_repository: z.object({ full_name: z.string() }).nullable(),
    }),
  ),
});
const artifactsSchema = z.object({
  artifacts: z.array(
    z.object({ name: z.string(), expired: z.boolean(), created_at: z.coerce.date() }),
  ),
});

interface Tested {
  readonly repository: string;
  /** The last commit of the pull request. */
  readonly head: string;
  /** The content of the candidate of the merge, or of the commit on main. */
  readonly tree: string;
  /** The kind of runner, such as `ubuntu24`. */
  readonly image: string;
}

/** The name of what a pull request leaves after everything has passed. It says what was tested, and where. */
export const nameProof = ({ tree, image }: Pick<Tested, "tree" | "image">): string =>
  `full-verification-${tree}-${image}`;

/**
 * Finds the run that verified exactly this content completely for the pull request. The same tree means the same sources, the same
 * dependencies and the same workflow. Every doubt gives nothing, and then everything runs again.
 */
// [impl:fast-verification/fr-012#1]
export async function findProof(
  tested: Tested,
  request: (path: string) => Promise<unknown>,
  now = new Date(),
): Promise<string | undefined> {
  const { repository, head } = tested;
  const query = `event=pull_request&status=success&head_sha=${head}&per_page=20`;
  const path = `repos/${repository}/actions`;
  const { workflow_runs: runs } = runsSchema.parse(
    await request(`${path}/workflows/ci.yml/runs?${query}`),
  );
  for (const run of runs) {
    // The answer decides, and not the question.
    if (run.event !== "pull_request" || run.conclusion !== "success") continue;
    if (run.head_sha !== head || run.head_repository?.full_name !== repository) continue;
    const { artifacts } = artifactsSchema.parse(
      // oxlint-disable-next-line no-await-in-loop -- Mostly, the first one fits.
      await request(`${path}/runs/${run.id}/artifacts?per_page=100`),
    );
    const isProven = artifacts.some(
      ({ name, expired, created_at: created }) =>
        name === nameProof(tested) &&
        !expired &&
        now.getTime() - created.getTime() <= LONGEST_AGE_MS,
    );
    if (isProven) return run.html_url;
  }
  return undefined;
}
