import type { GameDocument, PublicPicture } from "@knit-arcade/contracts";

import type { Locale } from "./read-catalog.ts";

/** Turns a picture of a document into the one that a browser gets. */
export function createPictures(mediaUrl: string, locale: Locale) {
  return ({ path, width, height, alt }: GameDocument["cover"]["square"]): PublicPicture => ({
    url: new URL(path, `${mediaUrl}/`).href,
    width,
    height,
    alt: alt?.[locale] ?? null,
  });
}
