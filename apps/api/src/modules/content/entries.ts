import {
  type BannerDocument,
  bannerDocumentSchema,
  MAX_PAGES,
  type PageDocument,
  pageDocumentSchema,
  type PromotionDocument,
  promotionDocumentSchema,
} from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

export type ContentKind = "banner" | "promotion" | "page";

interface Announcements {
  readonly banners: readonly { readonly id: string; readonly document: BannerDocument }[];
  readonly promotions: readonly { readonly id: string; readonly document: PromotionDocument }[];
}

/** All announcements whose time has come, for whomever they are meant. */
export async function readAnnouncements(tx: Database, instant: Date): Promise<Announcements> {
  const rows = await tx
    .selectFrom("platform.content_entry")
    .select(["kind", "id", "document"])
    .where("state", "=", "published")
    .where("kind", "in", ["banner", "promotion"])
    .where((where) => where.or([where("ends_at", "is", null), where("ends_at", ">", instant)]))
    .where((where) => where.or([where("starts_at", "is", null), where("starts_at", "<=", instant)]))
    .execute();
  const ofKind = (kind: ContentKind) => rows.filter((row) => row.kind === kind);
  return {
    banners: ofKind("banner").map(({ id, document }) => ({
      id,
      document: bannerDocumentSchema.parse(document),
    })),
    promotions: ofKind("promotion").map(({ id, document }) => ({
      id,
      document: promotionDocumentSchema.parse(document),
    })),
  };
}

interface PublishedPage {
  readonly document: PageDocument;
  readonly updatedAt: Date;
}

/** The page in force at an address. */
export async function readPublishedPage(
  tx: Database,
  slug: string,
): Promise<PublishedPage | undefined> {
  const row = await tx
    .selectFrom("platform.content_entry")
    .select(["document", "updated_at"])
    .where("kind", "=", "page")
    .where("state", "=", "published")
    .where("slug", "=", slug)
    .executeTakeFirst();
  return row && { document: pageDocumentSchema.parse(row.document), updatedAt: row.updated_at };
}

export async function readPublishedPages(tx: Database): Promise<PublishedPage[]> {
  const rows = await tx
    .selectFrom("platform.content_entry")
    .select(["document", "updated_at"])
    .where("kind", "=", "page")
    .where("state", "=", "published")
    .orderBy("slug")
    .limit(MAX_PAGES)
    .execute();
  return rows.map(({ document, updated_at: updatedAt }) => ({
    document: pageDocumentSchema.parse(document),
    updatedAt,
  }));
}
