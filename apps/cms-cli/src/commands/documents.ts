import {
  describedKindSchema,
  documentKindsSchema,
  draftSchema,
  previewCreatedSchema,
} from "@knit-arcade/contracts";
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
  readKind,
  readPositive,
} from "../command.ts";
import { CliError } from "../errors.ts";
import { readJson } from "../files.ts";
import { toJson, toTable } from "../output.ts";

const KIND = "the kind, as `knit-cms kinds` names it, such as banners";
const FILE =
  "a JSON file with the document, or with the whole output of `doc get`, or - for the standard input";

const rowSchema = z.looseObject({ id: z.string(), version: z.int(), updatedAt: z.string() });
const documentSchema = z.record(z.string(), z.json());
/** The whole answer of `doc get`. */
const savedFileSchema = z.object({
  id: z.string().optional(),
  version: z.int().min(1),
  document: documentSchema,
});

type Draft = z.infer<typeof draftSchema>;

/** A command about one kind of document. */
function addKindCommand(parent: Command, name: string, description: string): Command {
  return addCommand(parent, name, description).argument("<kind>", KIND, readKind);
}

/** A command about one document. */
export function addDocumentCommand(parent: Command, name: string, description: string): Command {
  return addKindCommand(parent, name, description).argument(
    "<id>",
    "the identifier of the document",
    readId,
  );
}

export function addKinds(program: Command, { connect, report }: Context): void {
  addCommand(program, "kinds", "List the kinds of documents, and what the token may do").action(
    async () => {
      const answer = await (await connect()).read("/document-kinds", documentKindsSchema);
      report({
        value: answer,
        lines: toTable(
          ["NAME", "LABEL", "EDIT", "PUBLISH", "WITHDRAW", "PREVIEW", "ONLY DOCUMENT"],
          answer.kinds.map((kind) => [
            kind.name,
            kind.label,
            yes(kind.mayEdit),
            yes(kind.mayPublish),
            yes(kind.withdrawable),
            yes(kind.previewable),
            kind.single ?? "",
          ]),
        ),
      });
    },
  );
}

const yes = (value: boolean) => (value ? "yes" : "no");

// [impl:cms-cli/fr-009#1]
export function addDocumentCommands(doc: Command, context: Context): void {
  const { connect, report } = context;

  addKindCommand(doc, "fields", "Show the JSON Schema of a document of this kind").action(
    async (kind: string) => {
      const client = await connect();
      const answer = await client.read(`/document-kinds/${kind}`, describedKindSchema);
      report({ value: answer, lines: toJson(answer.schema, 2).split("\n") });
    },
  );

  addPaging(addKindCommand(doc, "list", "List the documents of a kind")).action(
    async (kind: string, options: Paging) => {
      report(await listDocuments(context, kind, options));
    },
  );

  addExamples(
    addDocumentCommand(
      doc,
      "get",
      "Read the draft of a document with its version, as JSON. The output can be changed and given to `doc update`",
    ),
    "knit-cms doc get banners 0198c1d2-7a5e-7c3b-9f10-2b6d4e8a1c35 > banner.json",
  ).action(async (kind: string, id: string) => {
    const draft = await (await connect()).read(`/${kind}/${id}/draft`, draftSchema);
    report({ value: draft, lines: toJson(draft, 2).split("\n") });
  });

  addExamples(
    addKindCommand(
      doc,
      "create",
      "Create a draft. Players do not see it before it is published",
    ).requiredOption("--file <path>", FILE),
    "knit-cms doc create banners --file banner.json",
    "generate-banner | knit-cms doc create banners --file - --json",
  ).action(async (kind: string, { file }: { file: string }) => {
    const { document } = readDocument(await readJson(context.environment, file), file);
    const client = await connect();
    const draft = await client.change({
      path: `/${kind}/draft`,
      body: { document },
      schema: draftSchema,
      look: `knit-cms doc list ${kind}`,
    });
    report({ value: draft, lines: describeSave(kind, draft) });
  });

  addExamples(
    addDocumentCommand(
      doc,
      "update",
      "Save a draft on top of a version. A field that is missing at the top level stays as it is, and null empties it. Players do not see it before it is published",
    )
      .requiredOption("--file <path>", FILE)
      .option(
        "--version <n>",
        "the version that the change is based on. Only needed if the file does not have it",
        readPositive,
      ),
    "knit-cms doc update banners 0198c1d2-7a5e-7c3b-9f10-2b6d4e8a1c35 --file banner.json --version 3",
  ).action(async (kind: string, id: string, { file, version }: UpdateOptions) => {
    const body = chooseBase(await readJson(context.environment, file), { id, file, version });
    const client = await connect();
    const draft = await client.change({
      path: `/${kind}/${id}/draft`,
      body,
      schema: draftSchema,
      look: `knit-cms doc get ${kind} ${id}`,
    });
    report({ value: draft, lines: describeSave(kind, draft) });
  });

  addDocumentCommand(doc, "preview", "Create an address that shows a draft as players would see it")
    .requiredOption("--version <n>", "the latest version of the draft", readPositive)
    .action(async (kind: string, id: string, { version }: { version: number }) => {
      const client = await connect();
      const preview = await client.change({
        path: `/${kind}/${id}/preview`,
        body: { version },
        schema: previewCreatedSchema,
        look: `knit-cms doc get ${kind} ${id}`,
      });
      report({ value: preview, lines: [preview.url, `Expires: ${preview.expiresAt}`] });
    });

  addKindCommand(
    doc,
    "take-over",
    "Create a draft for each document that players see and that is missing in the CMS",
  ).action(async (kind: string) => {
    const client = await connect();
    const answer = await client.change({
      path: `/${kind}/take-over`,
      schema: z.object({ takenOver: z.int() }),
      look: `knit-cms doc list ${kind}`,
    });
    report({ value: answer, lines: [`Taken over: ${answer.takenOver}`] });
  });
}

interface UpdateOptions {
  readonly file: string;
  readonly version?: number | undefined;
}

async function listDocuments({ connect }: Context, kind: string, { limit, page }: Paging) {
  const client = await connect();
  const { title } = await client.read(`/document-kinds/${kind}`, describedKindSchema);
  const answer = await client.read(
    `/${kind}?depth=0&limit=${limit}&page=${page}`,
    pageSchema(rowSchema),
  );
  const documents = answer.docs.map((row) => {
    const name = title === null ? undefined : row[title];
    return {
      id: row.id,
      title: typeof name === "string" ? name : null,
      version: row.version,
      savedAt: row.updatedAt,
    };
  });
  const value = {
    documents,
    page: answer.page,
    totalPages: answer.totalPages,
    total: answer.totalDocs,
  };
  return {
    value,
    lines: [
      ...toTable(
        ["ID", "VERSION", "SAVED", "TITLE"],
        documents.map((row) => [row.id, String(row.version), row.savedAt, row.title ?? ""]),
      ),
      describePage(value),
    ],
  };
}

/** A file has the document itself, or the whole answer of `doc get`. */
function readDocument(content: unknown, file: string): Partial<z.infer<typeof savedFileSchema>> {
  const saved = savedFileSchema.safeParse(content);
  if (saved.success) return saved.data;
  const document = documentSchema.safeParse(content);
  if (document.success) return { document: document.data };
  throw new CliError("invalid_input", `${file} has to contain a JSON object`);
}

function chooseBase(content: unknown, { id, file, version }: UpdateOptions & { id: string }) {
  const saved = readDocument(content, file);
  if (saved.id !== undefined && saved.id !== id)
    throw new CliError("invalid_input", `${file} is about another document, ${saved.id}`);
  const base = version ?? saved.version;
  if (base === undefined)
    throw new CliError(
      "invalid_input",
      "Say which version the change is based on: --version <n>, or a file with the output of `doc get`",
    );
  return { version: base, document: saved.document };
}

const describeSave = (kind: string, { id, version }: Draft) => [
  `Saved version ${version} of ${kind} ${id}. Players do not see it yet`,
];
