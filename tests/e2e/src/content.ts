import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { createContent } from "@knit-arcade/api/content";
import { DATABASE_FILE, SANDBOX, WEB } from "@knit-arcade/browser/addresses";
import { publish } from "@knit-arcade/browser/games";
import type { Banner, LobbyContent, Site } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { pino } from "pino";

type ContentKind = "banner" | "promotion" | "page";

const picture = (name: string, width: number, height: number) => ({
  path: `public/cms/${name}.webp`,
  type: "image/webp",
  width,
  height,
  bytes: 1000,
  alt: null,
});

const conditions = {
  target: { kind: "place", id: "games" },
  audience: "everybody",
  priority: 50,
};

export const describeBanner = (title: string, change: object = {}) => ({
  title: { en: title },
  text: { en: `The text of ${title}.` },
  button: { en: "Look at it" },
  pictures: { phone: picture("phone", 800, 600), desktop: picture("desktop", 1920, 640) },
  ...conditions,
  ...change,
});

export const describeTile = (title: string, change: object = {}) => ({
  title: { en: title },
  text: { en: `The text of ${title}.` },
  picture: picture("tile", 600, 400),
  ...conditions,
  ...change,
});

export const describePage = (slug: string, title: string, text: string) => ({
  slug,
  title: { en: title },
  description: { en: `What ${title} is about.` },
  blocks: { en: [{ kind: "paragraph", content: [{ text }] }] },
});

/** Publishes content for one test, and withdraws it afterwards, because all tests share the platform. */
export async function publishContent(...entries: { kind: ContentKind; document: object }[]) {
  const published = entries.map(({ kind, document }) => ({ kind, id: randomUUID(), document }));
  await publish(...published.map((entry) => Object.assign(entry, { version: 1 })));
  return {
    [Symbol.asyncDispose]: () =>
      publish(...published.map(({ kind, id }) => ({ kind, id, version: 2, document: null }))),
  };
}

/** Hands a draft over as the platform gets it from the CMS, and returns the address of its preview. */
export async function createPreview(kind: ContentKind, draft: object): Promise<string> {
  const database = createDatabase({
    url: await readFile(DATABASE_FILE, "utf8"),
    onError: () => {},
  });
  const { kinds } = createContent({
    database,
    logger: pino({ level: "silent" }),
    clock: () => new Date(),
    random: randomBytes,
    webOrigin: WEB,
    mediaUrl: `${SANDBOX}/media`,
    gameTitles: () => Promise.resolve(new Map()),
    openTournaments: () => Promise.resolve(new Set()),
    readLevel: () => Promise.resolve(1),
    runningSeason: () => Promise.reject(new Error("No preview needs the season")),
  });
  const found = kinds.find((one) => one.kind === kind);
  if (found === undefined) throw new Error(`The kind ${kind} does not exist`);
  const definition = {
    kind,
    id: randomUUID(),
    version: 1,
    document: found.schema.parse(draft),
    actor: { administratorId: randomUUID(), name: "Mara" },
  };
  try {
    const result = await database
      .transaction()
      .execute((tx) => found.createPreview?.(tx, definition) ?? Promise.resolve(undefined));
    if (result?.status !== "created") throw new Error("The draft was refused");
    return result.url;
  } finally {
    await database.destroy();
  }
}

// Answers of a stand-in for the Platform API.

const publicPicture = (name: string, width: number, height: number) => ({
  url: `${SANDBOX}/media/public/cms/${name}.webp`,
  width,
  height,
  alt: null,
});

const answerBanner = (title: string): Banner => ({
  id: randomUUID(),
  title,
  text: `The text of ${title}.`,
  button: "Look at it",
  pictures: {
    phone: publicPicture("phone", 800, 600),
    desktop: publicPicture("desktop", 1920, 640),
  },
  target: { kind: "place", path: "/games" },
});

const answerTile = (title: string): LobbyContent["promotions"][number] => ({
  id: randomUUID(),
  title,
  text: `The text of ${title}.`,
  picture: publicPicture("tile", 600, 400),
  target: { kind: "place", path: "/rewards" },
});

const site: Site = {
  notice: null,
  contactAddress: null,
  shareImage: null,
  season: { id: "2027-01", name: null, theme: "classic", endsAt: "2027-02-01T00:00:00.000Z" },
  pages: [],
};

export const answerSite = (...pages: readonly [slug: string, title: string][]): Site => ({
  ...site,
  pages: pages.map(([slug, title]) => ({ slug, title, updatedAt: "2027-01-10T09:00:00.000Z" })),
});

const game = {
  id: "yarn-chase",
  title: "Yarn Chase",
  shortDescription: "A ball of yarn runs away.",
  categoryId: "arcade",
  cover: {
    landscape: {
      ...publicPicture("landscape", 1200, 675),
      small: {
        url: `${SANDBOX}/media/public/cms/landscape-640x360.webp`,
        width: 640,
        height: 360,
      },
    },
    square: publicPicture("square", 600, 600),
  },
  updatedAt: "2027-01-10T09:00:00.000Z",
};

/** A lobby with everything that a guest can see today. */
export const answerLobby = (banners: string[], tiles: string[] = []) => ({
  "/v1/lobby": {
    viewer: "guest",
    banners: banners.map(answerBanner),
    promotions: tiles.map(answerTile),
  } satisfies LobbyContent,
  "/v1/games": { games: [game], categories: [{ id: "arcade", name: "Arcade" }] },
  "/v1/site": answerSite(),
});
