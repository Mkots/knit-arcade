import type { GameDocument, LOCALES, PublicPicture } from "@knit-arcade/contracts";

/** A language of the platform. */
export type Locale = (typeof LOCALES)[number];

type StoredFile = Pick<GameDocument["cover"]["square"], "path" | "width" | "height">;

/** Turns a picture of a document into the one that a browser gets. */
export function createPictures(mediaUrl: string, locale: Locale) {
  const locate = ({ path, width, height }: StoredFile) => ({
    url: new URL(path, `${mediaUrl}/`).href,
    width,
    height,
  });
  return ({ alt, small, ...picture }: GameDocument["cover"]["square"]): PublicPicture => ({
    ...locate(picture),
    alt: alt?.[locale] ?? null,
    ...(small && { small: locate(small) }),
  });
}
