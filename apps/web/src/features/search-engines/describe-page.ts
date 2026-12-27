import type { Site } from "@knit-arcade/contracts";

import { shellTexts } from "../../texts/shell.ts";
import { addressIn, type Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";

const MAX_TITLE = 60;
const MAX_DESCRIPTION = 160;
/** The picture for shared links as long as the editors have not chosen one. */
const SHARE_PICTURE = { url: "/share.png", width: 1200, height: 630 };

type Picture = Pick<NonNullable<Site["shareImage"]>, "url" | "width" | "height" | "alt">;

interface PageContext {
  readonly language: Language;
  /** Where the platform is, as its settings say it. */
  readonly origin: string;
}

/** What a page is, in the words of https://schema.org. The parts that all pages have come from their other fields. */
export interface StructuredData {
  readonly type: "WebSite" | "WebPage" | "VideoGame";
  readonly updatedAt?: string;
  readonly details?: Readonly<Record<string, string | readonly string[]>>;
}

interface ListedPage {
  /** Without the language and without parameters. */
  readonly path: string;
  /** Without one, the page is the arcade itself. */
  readonly name?: string;
  readonly description: string;
  /** In place of the picture of all pages. */
  readonly picture?: Picture;
  readonly structured?: StructuredData;
}

type Meta = Readonly<Partial<Record<"title" | "name" | "property" | "content", string>>>;

/** Everything that search engines and shared links read, from one object, so that its parts always agree. */
// [impl:lobby-content/fr-018#1]
export function describeListedPage(
  { language, origin }: PageContext,
  { path, name, description: text, picture, structured }: ListedPage,
): {
  readonly meta: Meta[];
  readonly links: { readonly rel: string; readonly href: string }[];
  readonly scripts: { readonly type: string; readonly children: string }[];
} {
  const url = new URL(addressIn(language, path), origin).href;
  const title = describeTitle(language, name);
  const description = shorten(text, MAX_DESCRIPTION);
  const data = structured && {
    "@context": "https://schema.org",
    "@type": structured.type,
    name: name ?? title,
    description,
    url,
    inLanguage: language,
    ...(structured.updatedAt !== undefined && { dateModified: structured.updatedAt }),
    ...structured.details,
  };
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:url", content: url },
      { property: "og:title", content: name ?? title },
      { property: "og:description", content: description },
      ...(picture === undefined ? [] : describePicture(picture)),
    ],
    links: [{ rel: "canonical", href: url }],
    // Written so that no text can end the element.
    scripts:
      data === undefined
        ? []
        : [
            {
              type: "application/ld+json",
              children: JSON.stringify(data).replaceAll("<", String.raw`\u003c`),
            },
          ],
  };
}

/** What shared links of all pages have in common. A page with a picture of its own replaces the one of the editors. */
export function describeSharing(
  { language, origin }: PageContext,
  chosen: Site["shareImage"] | undefined,
): Meta[] {
  const { brand, sharePicture } = textsIn(shellTexts, language);
  const own = { ...SHARE_PICTURE, url: new URL(SHARE_PICTURE.url, origin).href, alt: sharePicture };
  return [
    { property: "og:site_name", content: brand },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
    ...describePicture(chosen ?? own),
  ];
}

const describePicture = ({ url, width, height, alt }: Picture): Meta[] => [
  { property: "og:image", content: url },
  { property: "og:image:width", content: String(width) },
  { property: "og:image:height", content: String(height) },
  // Always there, so that the text for another picture does not stay.
  { property: "og:image:alt", content: alt ?? "" },
];

/** With the name of the arcade, if there is room for it. */
function describeTitle(language: Language, name: string | undefined): string {
  const texts = textsIn(shellTexts, language);
  if (name === undefined) return texts.brand;
  const title = texts.title(name);
  return title.length <= MAX_TITLE ? title : shorten(name, MAX_TITLE);
}

const shorten = (text: string, max: number): string =>
  text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
