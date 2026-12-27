import { cp, mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { expect, it } from "vitest";
import { z } from "zod";

import { root, runTool } from "./repository.ts";

const reportSchema = z.object({
  diagnostics: z.array(
    z.object({
      code: z.string(),
      filename: z.string(),
      labels: z.array(z.object({ span: z.object({ line: z.number() }) })),
    }),
  ),
});

/** Where the linter finds a text with the configuration of this repository. */
async function findTexts(path: string, content: string): Promise<string[]> {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-texts-"));
  await cp(join(root, ".oxlintrc.json"), join(directory.path, ".oxlintrc.json"));
  await mkdir(dirname(join(directory.path, path)), { recursive: true });
  await writeFile(join(directory.path, path), content);
  const { output } = await runTool("oxlint", ["--format=json", path], directory.path);
  return reportSchema
    .parse(JSON.parse(output))
    .diagnostics.filter(({ code }) => /jsx-(?:no-literals|curly-brace-presence)/.test(code))
    .map(({ filename, labels }) => `${filename}:${labels[0]?.span.line}`);
}

const page = (content: string): string =>
  `export function Page() {\n  return (\n    <p className="font-bold">${content}</p>\n  );\n}\n`;

// [test:app-shell/fr-019-literal#1]
it.each([
  ["apps/web/src/routes/planted.tsx", "Welcome"],
  ["apps/web/src/features/planted/planted.tsx", '{"Welcome"}'],
  ["packages/ui/src/planted.tsx", "Welcome"],
])(
  "A text that is written directly into a page fails the check: %s with %s",
  async (path, text) => {
    expect(await findTexts(path, page(text))).toEqual([`${path}:3`]);
    expect(await findTexts(path, page("{texts.welcome}"))).toEqual([]);
  },
);

it("lets the catalog of the components have texts of its own", async () => {
  expect(await findTexts("packages/ui/src/planted.stories.tsx", page("Welcome"))).toEqual([]);
});
