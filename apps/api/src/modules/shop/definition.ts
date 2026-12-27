import {
  type ItemDocument,
  itemDocumentSchema,
  itemOriginSchema,
  itemRaritySchema,
  itemTypeSchema,
  type Reason,
} from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import type { Logger } from "pino";
import { z } from "zod";

import {
  type Applied,
  type Definition,
  type DefinitionKind,
  parseDocument,
} from "../administration/index.ts";
import { isShippedPath } from "./items.ts";
import { DEFAULT_ITEMS, PLATFORM_ITEMS } from "./platform-items.ts";

const FIXED = ["type", "rarity", "origin"] as const;
type FixedFields = Pick<ItemDocument, (typeof FIXED)[number]>;

/** The form is checked by the module itself, so that one answer names wrong fields and broken rules together. */
const anyDocumentSchema = z.record(z.string(), z.json());
type AnyDocument = z.infer<typeof anyDocumentSchema>;

const { picture: pictureSchema, saleStartsAt, saleEndsAt } = itemDocumentSchema.shape;

/** The fields that rules look at. One that has a wrong form is missing here, and the form says why. */
const ruledSchema = z.object({
  type: itemTypeSchema.optional().catch(undefined),
  rarity: itemRaritySchema.optional().catch(undefined),
  origin: itemOriginSchema.optional().catch(undefined),
  picture: z
    .object({
      path: pictureSchema.shape.path.optional().catch(undefined),
      width: pictureSchema.shape.width.optional().catch(undefined),
      height: pictureSchema.shape.height.optional().catch(undefined),
    })
    .catch({}),
  saleStartsAt: saleStartsAt.optional().catch(undefined),
  saleEndsAt: saleEndsAt.optional().catch(undefined),
});
type RuledFields = z.infer<typeof ruledSchema>;

/** The kind `item`. It only uses the transaction that it gets. */
export function createItemKind({
  clock,
  logger,
}: {
  readonly clock: () => Date;
  readonly logger: Logger;
}): DefinitionKind<AnyDocument> {
  return {
    kind: "item",
    schema: anyDocumentSchema,
    withdrawable: true,
    shipped: PLATFORM_ITEMS,
    async applyDefinition(tx, definition) {
      const applied = await applyItem(tx, definition, clock);
      if (applied.status === "refused") {
        const fields = applied.reasons.map(({ field }) => field);
        logger.warn({ item: definition.id, fields }, "item definition refused");
      }
      return applied;
    },
  };
}

/** Accepts a version as a whole, or says everything that is wrong with it. The order of versions is checked before. */
// [impl:shop/fr-014#1]
async function applyItem(
  tx: Transaction,
  { id, document, actor }: Definition<AnyDocument | null>,
  clock: () => Date,
): Promise<Applied> {
  const before = await tx
    .selectFrom("platform.item")
    .select(["type", "rarity", "origin"])
    .where("id", "=", id)
    .forUpdate()
    .executeTakeFirst();
  if (document === null) return withdrawItem(tx, { id, origin: before?.origin, at: clock() });

  const parsed = parseDocument(itemDocumentSchema, document);
  const ruled = ruledSchema.parse(document);
  const reasons = [
    ...(parsed.status === "refused" ? parsed.reasons : []),
    ...(before === undefined
      ? checkNewOrigin(ruled, { id, isShipped: actor === null })
      : checkFixedFields(ruled, before)),
    ...checkPath(ruled, id),
    ...checkSize(ruled),
    ...checkSale(ruled),
  ];
  if (parsed.status === "refused" || reasons.length > 0) return { status: "refused", reasons };
  await storeItem(tx, { id, document: parsed.document, at: clock() });
  return { status: "accepted" };
}

const refuse = (field: string, code: string, message: string): Applied => ({
  status: "refused",
  reasons: [{ field, code, message }],
});

async function withdrawItem(
  tx: Transaction,
  {
    id,
    origin,
    at,
  }: { readonly id: string; readonly origin: string | undefined; readonly at: Date },
): Promise<Applied> {
  if (origin === undefined) {
    return refuse("", "unknown_reference", "This item was never accepted");
  }
  if (origin === "starter") {
    return refuse("", "withdrawal_not_possible", "Every player owns this item from the beginning");
  }
  await tx
    .updateTable("platform.item")
    .set({ state: "withdrawn", accepted_at: at })
    .where("id", "=", id)
    .execute();
  return { status: "accepted" };
}

/** Players paid for these fields. */
function checkFixedFields(
  document: RuledFields,
  before: Readonly<Record<keyof FixedFields, string>>,
): Reason[] {
  return FIXED.flatMap((field) => {
    const value = document[field];
    if (value === undefined || value === before[field]) return [];
    const message = `The ${field} was fixed as ${before[field]}`;
    return [{ field, code: "not_changeable", message }];
  });
}

/** The starter set only comes with the platform. */
function checkNewOrigin(
  { origin }: RuledFields,
  { id, isShipped }: { readonly id: string; readonly isShipped: boolean },
): Reason[] {
  if (origin !== "starter") return [];
  if (isShipped && findShipped(id)?.document.origin === "starter") return [];
  return [{ field: "origin", code: "not_in_list", message: "The starter set cannot grow" }];
}

/** An administrator can change the text of a shipped item alone. Its picture belongs to no other item. */
function checkPath({ picture: { path } }: RuledFields, id: string): Reason[] {
  if (path === undefined || !isShippedPath(path)) return [];
  if (findShipped(id)?.document.picture.path === path) return [];
  const message = "This picture came with another item of the platform";
  return [{ field: "picture.path", code: "invalid", message }];
}

const findShipped = (id: string) => PLATFORM_ITEMS.find((item) => item.id === id);

const SIZES = {
  avatar: { minWidth: 256, ratio: 1 },
  frame: { minWidth: 256, ratio: 1 },
  background: { minWidth: 1200, ratio: 3 },
} as const;

function checkSize({ type, picture: { width, height } }: RuledFields): Reason[] {
  if (type === undefined || width === undefined) return [];
  const { minWidth, ratio } = SIZES[type];
  const reasons: Reason[] = [];
  const add = (field: string, message: string): void => {
    reasons.push({ field, code: "out_of_range", message });
  };
  if (width < minWidth) add("picture.width", `Must be at least ${minWidth}`);
  if (height !== undefined && width !== height * ratio) {
    const message = ratio === 1 ? "Must be as high as wide" : `Must be 1/${ratio} of the width`;
    add("picture.height", message);
  }
  return reasons;
}

function checkSale({ origin, saleStartsAt: start, saleEndsAt: end }: RuledFields): Reason[] {
  if (origin === undefined) return [];
  if (origin !== "shop") {
    const message = "This item is never for sale";
    return Object.entries({ saleStartsAt: start, saleEndsAt: end }).flatMap(([field, value]) =>
      (value ?? null) === null ? [] : [{ field, code: "invalid", message }],
    );
  }
  if (start === null) {
    const message = "An item for sale needs the start of its sale";
    return [{ field: "saleStartsAt", code: "required", message }];
  }
  // One of them may have a wrong form, or there is no end.
  if (!start || !end || new Date(end) > new Date(start)) return [];
  const message = "Must be after the start of the sale";
  return [{ field: "saleEndsAt", code: "out_of_range", message }];
}

async function storeItem(
  tx: Transaction,
  { id, document, at }: { readonly id: string; readonly document: ItemDocument; readonly at: Date },
): Promise<void> {
  const { type, rarity, origin, name, description, picture } = document;
  const row = {
    state: "published",
    name: JSON.stringify(name),
    description: JSON.stringify(description),
    picture: JSON.stringify(picture),
    sale_starts_at: document.saleStartsAt,
    sale_ends_at: document.saleEndsAt,
    accepted_at: at,
  };
  const isDefault = DEFAULT_ITEMS[type] === id;
  await tx
    .insertInto("platform.item")
    .values({ id, type, rarity, origin, is_default: isDefault, ...row })
    .onConflict((conflict) => conflict.column("id").doUpdateSet(row))
    .execute();
}
