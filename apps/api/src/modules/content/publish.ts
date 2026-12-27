import { MAX_PAGES, type PageDocument, type Reason } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";
import { z } from "zod";

import type { Applied, Definition } from "../administration/index.ts";
import type { ContentKind } from "./entries.ts";
import type { Conditions } from "./select-content.ts";

const ACCEPTED: Applied = { status: "accepted" };

/** The columns of an entry that depend on its kind. */
interface Columns {
  readonly slug: string | null;
  readonly starts_at: Date | null;
  readonly ends_at: Date | null;
}

type Entry = Omit<Definition<object>, "kind"> & { readonly kind: ContentKind };

/** Accepts or withdraws a banner or a promo tile, whose document was checked before. */
export async function applyAnnouncement(
  tx: Transaction,
  { document, ...definition }: Omit<Entry, "document"> & { readonly document: Conditions | null },
  at: Date,
): Promise<Applied> {
  if (document === null) return withdraw(tx, definition, at);
  const { startsAt, endsAt } = document;
  await store(
    tx,
    { ...definition, document },
    {
      slug: null,
      starts_at: startsAt === null ? null : new Date(startsAt),
      ends_at: endsAt === null ? null : new Date(endsAt),
    },
    at,
  );
  return ACCEPTED;
}

/** Accepts or withdraws a page. Its address stays the same for ever, and belongs to one published page at a time. */
// [impl:lobby-content/fr-015#1]
export async function applyPage(
  tx: Transaction,
  { document, ...definition }: Omit<Entry, "document"> & { readonly document: PageDocument | null },
  at: Date,
): Promise<Applied> {
  if (document === null) return withdraw(tx, definition, at);
  const reasons = await checkAddress(tx, definition.id, document.slug);
  if (reasons.length > 0) return { status: "refused", reasons };
  try {
    await store(
      tx,
      { ...definition, document },
      { slug: document.slug, starts_at: null, ends_at: null },
      at,
    );
  } catch (error) {
    // Another page was published at the same time. The caller undoes everything since its savepoint.
    if (!isTaken(error)) throw error;
    return { status: "refused", reasons: [taken(document.slug)] };
  }
  return ACCEPTED;
}

/** Everything that is wrong with the address of a page. */
export async function checkAddress(tx: Transaction, id: string, slug: string): Promise<Reason[]> {
  const rows = await tx
    .selectFrom("platform.content_entry")
    .select(["id", "slug", "state"])
    .where("kind", "=", "page")
    .where((where) =>
      where.or([
        where("id", "=", id),
        where.and([where("slug", "=", slug), where("state", "=", "published")]),
      ]),
    )
    .execute();
  const own = rows.find((row) => row.id === id);
  const reasons: Reason[] = [];
  if (own !== undefined && own.slug !== slug) {
    const message = `This page was accepted with the address ${own.slug}`;
    reasons.push({ field: "slug", code: "not_changeable", message });
  }
  if (rows.some((row) => row.id !== id)) reasons.push(taken(slug));
  if (own?.state !== "published" && (await countPages(tx)) >= MAX_PAGES) {
    const message = `At most ${MAX_PAGES} pages can be published`;
    reasons.push({ field: "", code: "limit_reached", message });
  }
  return reasons;
}

const taken = (slug: string): Reason => ({
  field: "slug",
  code: "not_unique",
  message: `Another published page has the address ${slug}`,
});

const isTaken = (error: unknown): boolean =>
  z.object({ constraint: z.literal("content_entry_published_slug") }).safeParse(error).success;

async function countPages(tx: Transaction): Promise<number> {
  const { count } = await tx
    .selectFrom("platform.content_entry")
    .select(({ fn }) => fn.countAll<string>().as("count"))
    .where("kind", "=", "page")
    .where("state", "=", "published")
    .executeTakeFirstOrThrow();
  return Number(count);
}

async function store(
  tx: Transaction,
  { kind, id, version, document, actor }: Entry,
  columns: Columns,
  at: Date,
): Promise<void> {
  const row = {
    version,
    state: "published",
    document: JSON.stringify(document),
    ...columns,
    published_by: actor?.administratorId ?? null,
    updated_at: at,
  };
  await tx
    .insertInto("platform.content_entry")
    .values({ kind, id, ...row, first_published_at: at })
    .onConflict((conflict) => conflict.columns(["kind", "id"]).doUpdateSet(row))
    .execute();
}

/** Keeps the document. The withdrawal of something that was never accepted changes nothing. */
async function withdraw(
  tx: Transaction,
  { kind, id, version, actor }: Omit<Entry, "document">,
  at: Date,
): Promise<Applied> {
  await tx
    .updateTable("platform.content_entry")
    .set({
      version,
      state: "withdrawn",
      published_by: actor?.administratorId ?? null,
      updated_at: at,
    })
    .where("kind", "=", kind)
    .where("id", "=", id)
    .execute();
  return ACCEPTED;
}
