import {
  questKindSchema,
  type QuestKind,
  questTemplateDocumentSchema,
  type Reason,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { sql } from "kysely";
import { z } from "zod";

import {
  type Applied,
  createPermanentKind,
  type Definition,
  type DefinitionKind,
  parseDocument,
} from "../administration/index.ts";
import { DEFAULT_TEMPLATES } from "./default-templates.ts";
import { readTemplates, type StoredTemplate } from "./store.ts";

/** Possible for every player with a history. Fewer than three of them could leave a difficulty without a quest. */
const BASIC_KINDS: readonly QuestKind[] = [
  "play_sessions",
  "total_performance",
  "reach_performance",
  "favourite_game",
];
const MIN_BASIC_KINDS = 3;

const NAMES_GAME: ReadonlySet<QuestKind> = new Set([
  "reach_performance",
  "favourite_game",
  "rare_game",
]);

/** The form is checked by the module itself, so that one answer names wrong fields and broken rules together. */
const anyDocumentSchema = z.record(z.string(), z.json());
type AnyDocument = z.infer<typeof anyDocumentSchema>;

/** The fields that rules look at. One that has a wrong form is missing here, and the form says why. */
const ruledSchema = z.object({
  kind: questKindSchema.optional().catch(undefined),
  enabled: z.boolean().optional().catch(undefined),
  text: z.record(z.string(), z.string().catch("")).catch({}),
});
type RuledFields = z.infer<typeof ruledSchema>;

/** The kind `quest-template`: the text of a kind of quests, and whether new quests may have it. */
export function createQuestTemplateKind({
  clock,
}: {
  readonly clock: () => Date;
}): DefinitionKind<AnyDocument> {
  return createPermanentKind({
    kind: "quest-template",
    schema: anyDocumentSchema,
    apply: (tx, definition) => applyTemplate(tx, definition, clock),
    shipped: DEFAULT_TEMPLATES,
  });
}

/** Accepts a version as a whole, or says everything that is wrong with it. */
// [impl:daily-quests/fr-019#1]
async function applyTemplate(
  tx: Transaction,
  { id, version, document }: Definition<AnyDocument>,
  clock: () => Date,
): Promise<Applied> {
  // Two definitions could switch off the last kinds at the same time. Readers do not wait for this lock.
  await sql`lock table platform.quest_template in share row exclusive mode`.execute(tx);
  const parsed = parseDocument(questTemplateDocumentSchema, document);
  const ruled = ruledSchema.parse(document);
  const templates = await readTemplates(tx);
  const reasons = [
    ...(parsed.status === "refused" ? parsed.reasons : []),
    ...checkKind(ruled, id, templates),
    ...checkSwitch(ruled, templates),
    ...checkText(ruled),
  ];
  if (parsed.status === "refused" || reasons.length > 0) return { status: "refused", reasons };
  const { kind, enabled, text } = parsed.document;
  const row = { version, enabled, text: JSON.stringify(text), updated_at: clock() };
  await tx
    .insertInto("platform.quest_template")
    .values({ id, kind, ...row })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
  return { status: "accepted" };
}

type Templates = readonly StoredTemplate[];

function checkKind({ kind }: RuledFields, id: string, templates: Templates): Reason[] {
  if (kind === undefined) return [];
  const own = templates.find((template) => template.id === id);
  if (own !== undefined && own.kind !== kind) {
    const message = `The kind was fixed as ${own.kind}`;
    return [{ field: "kind", code: "not_changeable", message }];
  }
  if (!templates.some((template) => template.kind === kind && template.id !== id)) return [];
  return [{ field: "kind", code: "not_unique", message: "Another template has this kind" }];
}

/** A kind without a template counts as switched on, so the first ones can come one after the other. */
function checkSwitch({ kind, enabled }: RuledFields, templates: Templates): Reason[] {
  if (kind === undefined || enabled !== false || !BASIC_KINDS.includes(kind)) return [];
  const disabled = new Set([
    kind,
    ...templates.filter((template) => !template.enabled).map((template) => template.kind),
  ]);
  const left = BASIC_KINDS.filter((each) => !disabled.has(each));
  if (left.length >= MIN_BASIC_KINDS) return [];
  const message = `At least ${MIN_BASIC_KINDS} of ${BASIC_KINDS.join(", ")} have to stay on`;
  return [{ field: "enabled", code: "too_few_kinds", message }];
}

function checkText({ kind, text }: RuledFields): Reason[] {
  if (kind === undefined) return [];
  const needed = NAMES_GAME.has(kind) ? ["{target}", "{game}"] : ["{target}"];
  return Object.entries(text).flatMap(([language, value]) => {
    // The form says already that it is missing.
    if (value.trim() === "") return [];
    const field = `text.${language}`;
    const found: readonly string[] = value.match(/\{[^{}]*\}/g) ?? [];
    const refuse = (code: string, message: string): Reason => ({ field, code, message });
    const missing = needed.filter((placeholder) => !found.includes(placeholder));
    const surplus = found.filter(
      (placeholder, index) => !needed.includes(placeholder) || found.indexOf(placeholder) !== index,
    );
    return missing
      .map((placeholder) => refuse("placeholder_missing", `The text needs ${placeholder}`))
      .concat(
        Array.from(new Set(surplus), (placeholder) =>
          refuse("placeholder_unknown", `The text has no place for this ${placeholder}`),
        ),
      );
  });
}
