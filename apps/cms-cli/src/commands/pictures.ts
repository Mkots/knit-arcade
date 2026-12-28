import { resolve } from "node:path";

import type { Command } from "commander";
import { z } from "zod";

import {
  addCommand,
  addExamples,
  addPaging,
  type Context,
  describePage,
  pageSchema,
  type Paging,
  readId,
} from "../command.ts";
import type { Time } from "../environment.ts";
import { CliError } from "../errors.ts";
import { describeFailure, explainFailure, toTable } from "../output.ts";
import { readManifest, uploadAll } from "../pictures/manifest.ts";
import { type Description, type Picture, readPicture, rowSchema } from "../pictures/picture.ts";
import { type PictureFile, uploadPicture } from "../pictures/upload.ts";

const ID = "the identifier of the picture";

interface DescriptionOptions {
  readonly alt?: string;
  readonly decorative?: true;
}

export function addPictureCommands(program: Command, context: Context, time: Time): void {
  const picture = addCommand(program, "picture", "Upload and manage pictures for documents");
  addUpload(picture, context, time);
  addReading(picture, context);
  addChanges(picture, context);
}

function addUpload(picture: Command, { environment, connect, report }: Context, time: Time): void {
  addExamples(
    addDescription(
      addCommand(
        picture,
        "upload",
        'Upload one picture, or several with --manifest. A document names it by its identifier: { "id": "…" }',
      ).argument("[file]", "a JPEG, PNG, WebP or AVIF file"),
    ).option(
      "--manifest <path>",
      "a JSON list of pictures, each with `file`, relative to the list, and with `alt` or `decorative`",
    ),
    'knit-cms picture upload cover.webp --alt "A sheep on a meadow"',
    "knit-cms picture upload pattern.png --decorative",
    "knit-cms picture upload --manifest pictures.json",
    'cat pictures.json\n  [{ "file": "cover.webp", "alt": "A sheep on a meadow" }, { "file": "pattern.png", "decorative": true }]',
  ).action(
    async (
      file: string | undefined,
      { manifest, ...options }: DescriptionOptions & { readonly manifest?: string },
    ) => {
      if (manifest === undefined) {
        if (file === undefined)
          throw new CliError("invalid_input", "Give the file of a picture, or --manifest <path>");
        const description = readDescription(options);
        const uploaded = await uploadPicture(await connect(), time, {
          path: resolve(environment.workingDirectory, file),
          name: file,
          description,
        });
        report({ value: uploaded, lines: describePicture(uploaded) });
        return;
      }
      if (file !== undefined || options.alt !== undefined || options.decorative !== undefined)
        throw new CliError(
          "invalid_input",
          "With --manifest, the files and their texts are only in the list",
        );
      const files = await readManifest(environment, manifest);
      report(describeResults(files, await uploadAll(await connect(), time, files)));
    },
  );
}

function describeResults(files: readonly PictureFile[], outcomes: readonly (Picture | CliError)[]) {
  const results = files.map(({ name }, index) => ({ file: name, outcome: outcomes[index] }));
  const failure = outcomes.find((outcome) => outcome instanceof CliError);
  const answer = {
    value: {
      results: results.map(({ file, outcome }) =>
        outcome instanceof CliError
          ? { file, error: describeFailure(outcome) }
          : { file, picture: outcome },
      ),
    },
    lines: results.flatMap(({ file, outcome }) => {
      if (outcome === undefined) return [];
      if (!(outcome instanceof CliError)) return [`${file}: ${outcome.id} ${outcome.url}`];
      return explainFailure(outcome).map((line, index) =>
        index === 0 ? `${file}: ${line}` : line,
      );
    }),
  };
  return failure === undefined ? answer : { ...answer, failure };
}

// [impl:cms-cli/fr-014#1]
function addReading(picture: Command, { connect, report }: Context): void {
  addPaging(addCommand(picture, "list", "List the pictures")).action(
    async ({ limit, page }: Paging) => {
      const client = await connect();
      const answer = await client.read(
        `/pictures?depth=0&limit=${limit}&page=${page}`,
        pageSchema(rowSchema),
      );
      const value = {
        pictures: answer.docs.map((row) => readPicture(row, client.origin)),
        page: answer.page,
        totalPages: answer.totalPages,
        total: answer.totalDocs,
      };
      report({
        value,
        lines: [
          ...toTable(
            ["ID", "PIXELS", "BYTES", "TYPE", "TEXT ALTERNATIVE"],
            value.pictures.map((row) => [
              row.id,
              `${row.width}x${row.height}`,
              String(row.bytes),
              row.type,
              describeAlt(row),
            ]),
          ),
          describePage(value),
        ],
      });
    },
  );

  addCommand(picture, "get", "Show one picture")
    .argument("<id>", ID, readId)
    .action(async (id: string) => {
      const client = await connect();
      const row = await client.read(`/pictures/${id}?depth=0`, rowSchema);
      const found = readPicture(row, client.origin);
      report({ value: found, lines: describePicture(found) });
    });
}

function addChanges(picture: Command, { connect, report }: Context): void {
  addDescription(
    addCommand(
      picture,
      "update",
      "Change the text alternative, or mark a picture as decorative. The file itself never changes",
    ).argument("<id>", ID, readId),
  ).action(async (id: string, options: DescriptionOptions) => {
    const description = readDescription(options);
    const client = await connect();
    const { doc } = await client.change({
      method: "PATCH",
      path: `/pictures/${id}?depth=0`,
      // Both, because the other one would stay as it is.
      body: { alt: description.alt ?? null, decorative: description.decorative ?? false },
      schema: z.object({ doc: rowSchema }),
      look: `knit-cms picture get ${id}`,
    });
    const changed = readPicture(doc, client.origin);
    report({ value: changed, lines: describePicture(changed) });
  });

  addCommand(picture, "delete", "Delete a picture that no player sees")
    .argument("<id>", ID, readId)
    .action(async (id: string) => {
      const client = await connect();
      await client.change({
        method: "DELETE",
        path: `/pictures/${id}?depth=0`,
        schema: z.looseObject({}),
        look: `knit-cms picture get ${id}`,
      });
      report({ value: { deleted: id }, lines: [`Deleted picture ${id}`] });
    });
}

function addDescription(command: Command): Command {
  return command
    .option("--alt <text>", "what the picture shows, for people who do not see it")
    .option("--decorative", "it is only decoration, without a meaning");
}

function readDescription({ alt, decorative }: DescriptionOptions): Description {
  const text = alt?.trim();
  if (decorative === true && text === undefined) return { decorative };
  if (decorative === undefined && text) return { alt: text };
  throw new CliError(
    "invalid_input",
    "Give either --alt with what the picture shows, or --decorative if it has no meaning",
  );
}

const describeAlt = ({ alt, decorative }: Picture) => (decorative ? "(decorative)" : (alt ?? ""));

function describePicture(picture: Picture): string[] {
  const { id, url, width, height, bytes, type } = picture;
  return [
    `Picture:          ${id}`,
    `Address:          ${url}`,
    `Size:             ${width}x${height} pixels, ${bytes} bytes, ${type}`,
    `Text alternative: ${describeAlt(picture)}`,
  ];
}
