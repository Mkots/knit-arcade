import type { EditorialPage } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

import type { Locale } from "../../pictures.ts";
import { describePage, findPageTargets } from "./describe.ts";
import { readPublishedPage } from "./entries.ts";
import { findDestinations, type TargetSources } from "./targets.ts";

/** The published page at an address. A draft and a withdrawn page are the same as none. */
export async function readPage(
  tx: Database,
  { slug, locale }: { readonly slug: string; readonly locale: Locale },
  { mediaUrl, ...sources }: TargetSources & { readonly mediaUrl: string },
): Promise<EditorialPage | undefined> {
  const page = await readPublishedPage(tx, slug);
  if (page === undefined) return undefined;
  const { document, updatedAt } = page;
  const find = await findDestinations(tx, sources, findPageTargets(document, locale));
  return describePage(document, updatedAt, { locale, mediaUrl, find });
}
