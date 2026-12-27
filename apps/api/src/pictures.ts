import type { GameDocument, LOCALES, PublicPicture } from "@knit-arcade/contracts";

/** A language of the platform. */
export type Locale = (typeof LOCALES)[number];

/** Turns a picture of a document into the one that a browser gets. */
export function createPictures(mediaUrl: string, locale: Locale) {
  return ({ path, width, height, alt }: GameDocument["cover"]["square"]): PublicPicture => ({
    url: new URL(path, `${mediaUrl}/`).href,
    width,
    height,
    alt: alt?.[locale] ?? null,
  });
}
