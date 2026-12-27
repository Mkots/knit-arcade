import type {
  Banner,
  BannerDocument,
  EditorialPage,
  PageDocument,
  Promotion,
  PromotionDocument,
  Target,
} from "@knit-arcade/contracts";

import { createPictures, type Locale } from "../../pictures.ts";
import type { FindDestination } from "./targets.ts";

/** How content looks from outside. */
export interface Presentation {
  readonly locale: Locale;
  /** The public address in front of the path of a picture. */
  readonly mediaUrl: string;
  readonly find: FindDestination;
}

/** Everything about an announcement that is not about its pictures. Who gets it, and why, stays inside. */
const describeAnnouncement = (
  id: string,
  { title, text, target }: Pick<BannerDocument, "title" | "text" | "target">,
  { locale, find }: Presentation,
) => ({
  id,
  title: title[locale],
  text: text[locale],
  // Only a preview can have a target without an address.
  target: { kind: target.kind, path: find(target)?.path ?? "/" },
});

export function describeBanner(
  id: string,
  document: BannerDocument,
  presentation: Presentation,
): Banner {
  const { locale, mediaUrl } = presentation;
  const showPicture = createPictures(mediaUrl, locale);
  const { button, pictures } = document;
  return {
    ...describeAnnouncement(id, document, presentation),
    button: button[locale],
    pictures: { phone: showPicture(pictures.phone), desktop: showPicture(pictures.desktop) },
  };
}

export function describePromotion(
  id: string,
  document: PromotionDocument,
  presentation: Presentation,
): Promotion {
  const { locale, mediaUrl } = presentation;
  return {
    ...describeAnnouncement(id, document, presentation),
    picture: createPictures(mediaUrl, locale)(document.picture),
  };
}

type Block = PageDocument["blocks"]["en"][number];
type Content = Extract<Block, { kind: "paragraph" }>["content"];

export function describePage(
  { slug, title, description, blocks }: PageDocument,
  updatedAt: Date,
  { locale, mediaUrl, find }: Presentation,
): EditorialPage {
  const showPicture = createPictures(mediaUrl, locale);
  // A link to something that is not public any more stays, and leads to the answer of its page.
  const describeContent = (content: Content) =>
    content.map(({ target, ...piece }) => {
      const path = target === undefined ? undefined : find(target)?.path;
      return path === undefined ? piece : { ...piece, path };
    });
  return {
    slug,
    title: title[locale],
    description: description[locale],
    blocks: blocks[locale].map((block) => {
      if (block.kind === "picture") return { ...block, picture: showPicture(block.picture) };
      if (block.kind === "list") return { ...block, items: block.items.map(describeContent) };
      return { ...block, content: describeContent(block.content) };
    }),
    updatedAt: updatedAt.toISOString(),
  };
}

/** Every target in the text of a page. */
export function findPageTargets({ blocks }: PageDocument, locale: Locale): Target[] {
  return blocks[locale].flatMap((block) => {
    if (block.kind === "picture") return [];
    const contents = block.kind === "list" ? block.items : [block.content];
    return contents.flat().flatMap(({ target }) => target ?? []);
  });
}
