import { type LobbyContent, MAX_BANNERS, MAX_PROMOTIONS } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";

import type { Locale } from "../../pictures.ts";
import { describeBanner, describePromotion } from "./describe.ts";
import { readAnnouncements } from "./entries.ts";
import { type LobbyVisitor, selectContent } from "./select-content.ts";
import { findDestinations, type TargetSources } from "./targets.ts";

interface LobbyQuestion {
  readonly visitor: LobbyVisitor;
  readonly locale: Locale;
  readonly instant: Date;
}

/** What is announced to one visitor now. */
export async function readLobby(
  tx: Database,
  { visitor, locale, instant }: LobbyQuestion,
  { mediaUrl, ...sources }: TargetSources & { readonly mediaUrl: string },
): Promise<LobbyContent> {
  const announcements = await readAnnouncements(tx, instant);
  const banners = selectContent(announcements.banners, visitor, instant);
  const promotions = selectContent(announcements.promotions, visitor, instant);
  // All candidates, so that the next one takes the place of one that leads nowhere.
  const targets = [...banners, ...promotions].map(({ document }) => document.target);
  const find = await findDestinations(tx, sources, targets);
  const isPublic = ({ document }: (typeof banners | typeof promotions)[number]) =>
    find(document.target)?.isPublic === true;
  const presentation = { locale, mediaUrl, find };
  return {
    viewer: visitor.kind,
    banners: banners
      .filter(isPublic)
      .slice(0, MAX_BANNERS)
      .map(({ id, document }) => describeBanner(id, document, presentation)),
    promotions: promotions
      .filter(isPublic)
      .slice(0, MAX_PROMOTIONS)
      .map(({ id, document }) => describePromotion(id, document, presentation)),
  };
}
