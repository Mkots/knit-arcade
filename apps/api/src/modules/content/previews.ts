import { createHash } from "node:crypto";

import {
  bannerDocumentSchema,
  pageDocumentSchema,
  type Preview,
  promotionDocumentSchema,
  type Target,
} from "@knit-arcade/contracts";
import type { Database, Transaction } from "@knit-arcade/database";

import type { Locale } from "../../pictures.ts";
import type { Definition, PreviewResult } from "../administration/index.ts";
import { describeBanner, describePage, describePromotion, findPageTargets } from "./describe.ts";
import type { ContentKind } from "./entries.ts";
import { findDestinations, type TargetSources } from "./targets.ts";

const LIFETIME_MS = 10 * 60 * 1000;
const TOKEN_BYTES = 32;

export interface PreviewDependencies {
  readonly clock: () => Date;
  readonly random: (bytes: number) => Buffer;
  readonly webOrigin: string;
}

/** Keeps one version of a draft for 10 minutes. Whoever has the link can see it, and nobody can guess it. */
// [impl:lobby-content/fr-020#1]
export async function storePreview(
  tx: Transaction,
  { id, version, document, actor }: Definition<object>,
  { kind, clock, random, webOrigin }: PreviewDependencies & { readonly kind: ContentKind },
): Promise<PreviewResult> {
  if (actor === null) throw new Error("A preview without an administrator");
  const now = clock();
  await deleteExpiredPreviews(tx, now);
  const token = random(TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(now.getTime() + LIFETIME_MS);
  await tx
    .insertInto("platform.content_preview")
    .values({
      token_hash: hashToken(token),
      kind,
      document_id: id,
      version,
      document: JSON.stringify(document),
      created_by: actor.administratorId,
      expires_at: expiresAt,
    })
    .execute();
  return { status: "created", url: `${webOrigin}/preview/${token}`, expiresAt };
}

export async function deleteExpiredPreviews(database: Database, now: Date): Promise<void> {
  await database.deleteFrom("platform.content_preview").where("expires_at", "<=", now).execute();
}

interface PreviewQuestion {
  readonly token: string;
  readonly locale: Locale;
  readonly instant: Date;
}

/** The draft behind a link, as visitors would see it, although its conditions are not met. */
export async function readPreview(
  tx: Database,
  { token, locale, instant }: PreviewQuestion,
  { mediaUrl, ...sources }: TargetSources & { readonly mediaUrl: string },
): Promise<Preview | undefined> {
  const row = await tx
    .selectFrom("platform.content_preview")
    .select(["kind", "document_id", "document", "expires_at"])
    .where("token_hash", "=", hashToken(token))
    .where("expires_at", ">", instant)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const { kind, document_id: id, document, expires_at: expires } = row;
  const expiresAt = expires.toISOString();
  const present = async (targets: readonly Target[]) => ({
    locale,
    mediaUrl,
    find: await findDestinations(tx, sources, targets),
  });

  if (kind === "banner") {
    const banner = bannerDocumentSchema.parse(document);
    const content = describeBanner(id, banner, await present([banner.target]));
    return { kind, expiresAt, content };
  }
  if (kind === "promotion") {
    const promotion = promotionDocumentSchema.parse(document);
    const content = describePromotion(id, promotion, await present([promotion.target]));
    return { kind, expiresAt, content };
  }
  const page = pageDocumentSchema.parse(document);
  const presentation = await present(findPageTargets(page, locale));
  return { kind: "page", expiresAt, content: describePage(page, instant, presentation) };
}

const hashToken = (token: string): Buffer => createHash("sha256").update(token).digest();
