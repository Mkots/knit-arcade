import type { Site } from "@knit-arcade/contracts";
import type { Transaction } from "@knit-arcade/database";

import { createPictures, type Locale } from "../../pictures.ts";
import { siteSettings } from "../administration/index.ts";
import { readPublishedPages } from "./entries.ts";

/** The season that is running, with its name in every language. */
interface RunningSeason {
  readonly id: string;
  readonly name: Readonly<Record<Locale, string>> | null;
  readonly theme: string;
  readonly endsAt: Date;
}

export type ReadSeason = (tx: Transaction, instant: Date) => Promise<RunningSeason>;

interface SiteSources {
  readonly mediaUrl: string;
  readonly runningSeason: ReadSeason;
}

/** What every page may show. It is the same for all visitors. */
// [impl:lobby-content/fr-021#1]
export async function readSite(
  tx: Transaction,
  { locale, instant }: { readonly locale: Locale; readonly instant: Date },
  { mediaUrl, runningSeason }: SiteSources,
): Promise<Site> {
  const { notice, contactEmail, sharePicture } = await siteSettings(tx);
  const { id, name, theme, endsAt } = await runningSeason(tx, instant);
  const pages = await readPublishedPages(tx);
  return {
    notice: notice?.[locale] ?? null,
    contactAddress: contactEmail,
    shareImage: sharePicture && createPictures(mediaUrl, locale)(sharePicture),
    season: { id, name: name?.[locale] ?? null, theme, endsAt: endsAt.toISOString() },
    pages: pages.map(({ document: { slug, title }, updatedAt }) => ({
      slug,
      title: title[locale],
      updatedAt: updatedAt.toISOString(),
    })),
  };
}
