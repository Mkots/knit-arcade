import { expect, it } from "vitest";

import { findProof, nameProof } from "./reuse.ts";

const NOW = new Date("2030-01-31T12:00:00Z");
const tested = { repository: "a/b", head: "1".repeat(40), tree: "2".repeat(40), image: "ubuntu24" };
const run = {
  id: 7,
  event: "pull_request",
  conclusion: "success",
  head_sha: tested.head,
  html_url: "https://example.com/7",
  head_repository: { full_name: "a/b" },
};
const artifact = { name: nameProof(tested), expired: false, created_at: "2030-01-31T10:00:00Z" };

const ask = (changes: { run?: object; artifact?: object } = {}) =>
  findProof(
    tested,
    async (path) =>
      path.includes("/artifacts?")
        ? { artifacts: [{ ...artifact, ...changes.artifact }] }
        : { workflow_runs: [{ ...run, ...changes.run }] },
    NOW,
  );

// [test:fast-verification/fr-012#1]
it("The same content that a pull request verified completely is not verified again", async () => {
  expect(await ask()).toBe(run.html_url);
});

// [test:fast-verification/fr-012-doubt#1]
it.each([
  ["another content", { artifact: { name: nameProof({ ...tested, tree: "3".repeat(40) }) } }],
  ["another kind of runner", { artifact: { name: nameProof({ ...tested, image: "ubuntu26" }) } }],
  ["only the draft", { artifact: { name: "results-unit and contract" } }],
  ["it more than a day ago", { artifact: { created_at: "2030-01-30T11:59:00Z" } }],
  ["it, and the proof is gone", { artifact: { expired: true } }],
  ["it without success", { run: { conclusion: "failure" } }],
  ["it and is still running", { run: { conclusion: null } }],
  ["another commit", { run: { head_sha: "4".repeat(40) } }],
  ["a push", { run: { event: "push" } }],
  ["it in a copy of the repository", { run: { head_repository: { full_name: "c/b" } } }],
  ["it in a copy that is gone", { run: { head_repository: null } }],
])("Everything runs again if a run verified %s", async (_, changes) => {
  expect(await ask(changes)).toBeUndefined();
});
