import { randomBytes, randomUUID } from "node:crypto";

import { createDatabase, type Database } from "@knit-arcade/database";
import { define, publishDefinitions } from "@knit-arcade/test-services/definitions";
import { registerPlayer } from "@knit-arcade/test-services/players";

import { MEDIA, WEB } from "./addresses.ts";
import { CATALOG_SETTINGS, LISTED_GAME } from "./applications.ts";
import { describeTournaments, fillCompetition } from "./competition.ts";
import { describePicture, PICTURES } from "./media.ts";

const DAY_MS = 86_400_000;
const PAST_SESSIONS = 30;
const GAMES = [
  { gameId: "meteor-rush", title: "Meteor Rush", categoryId: "arcade" },
  { gameId: "memory-grid", title: "Memory Grid", categoryId: "puzzles" },
  { gameId: "dungeon-run", title: "Dungeon Run", categoryId: "adventure" },
] as const;
const [{ gameId: GAME }] = GAMES;

const SENTENCE =
  "Purl knits a new row every day, and whoever finds a dropped stitch may keep the yarn for the next scarf.";
const english = (en: string) => ({ en });

function describeGame({ gameId, title, categoryId }: (typeof GAMES)[number], index: number) {
  const { landscape, landscapeSmall, square } = PICTURES;
  return {
    gameId,
    title: english(title),
    shortDescription: english(`${title} is knitted by hand and takes about three minutes.`),
    description: english([SENTENCE, SENTENCE, SENTENCE].join("\n\n")),
    controls: english("Move with the arrow keys, or drag with a finger."),
    categoryId,
    position: 10 * (index + 1),
    cover: {
      landscape: describePicture(landscape, landscapeSmall),
      square: describePicture(square),
    },
    screenshots: Array.from({ length: 3 }, () => describePicture(landscape, landscapeSmall)),
    entryUrl: `${MEDIA}/game/`,
    protocolVersions: [1],
    capabilities: ["play", "purchases", "progress", "preferences"],
    module: { id: gameId, major: 1 },
    maxScore: 1000,
    minDurationSeconds: 0,
    inputs: ["keyboard", "mouse", "touch"],
    state: "published",
  };
}

const target = { kind: "place", id: "games" };
const conditions = { target, audience: "everybody", priority: 50 };

const describeBanner = (index: number) => ({
  title: english(`Banner ${index + 1} of the arcade`),
  text: english("Three new patterns wait for you until Sunday."),
  button: english("Look at it"),
  pictures: {
    phone: describePicture(PICTURES.bannerPhone),
    desktop: describePicture(PICTURES.bannerDesktop),
  },
  ...conditions,
});

const describeTile = (index: number) => ({
  title: english(`Promotion ${index + 1}`),
  text: english("A short text about it."),
  picture: describePicture(PICTURES.tile),
  ...conditions,
});

const describeItem = (index: number) => ({
  type: "avatar",
  rarity: "common",
  origin: "shop",
  name: english(`Woolly friend ${index + 1}`),
  description: english("Knitted from what was left of a scarf."),
  picture: { ...describePicture(PICTURES.item), alt: english("A small animal of wool") },
  saleStartsAt: new Date(Date.now() - DAY_MS).toISOString(),
  saleEndsAt: null,
});

const PAGE = {
  slug: "about",
  title: english("About Knit Arcade"),
  description: english("What Knit Arcade is, and why its beads are not money."),
  blocks: {
    en: Array.from({ length: 12 }, () => ({ kind: "paragraph", content: [{ text: SENTENCE }] })),
  },
};

const CATEGORIES = [
  { categoryId: "arcade", name: english("Arcade"), position: 10 },
  { categoryId: "puzzles", name: english("Puzzles"), position: 20 },
  { categoryId: "adventure", name: english("Adventure"), position: 30 },
];

const repeat = (length: number, describe: (index: number) => object) =>
  Array.from({ length }, (_, index) => describe(index));

interface Visitor {
  /** The address of each route that has a parameter. */
  readonly paths: Readonly<Record<string, string>>;
  readonly cookie: string;
}

/** Publishes what a busy arcade shows, and leaves one signed-in player with a past. */
export async function prepareContent(databaseUrl: string): Promise<Visitor> {
  await publishDefinitions(databaseUrl, CATALOG_SETTINGS, [
    ...define("game-category", CATEGORIES),
    ...define("game", GAMES.map(describeGame)),
    ...define("banner", repeat(5, describeBanner)),
    ...define("promotion", repeat(6, describeTile)),
    ...define("item", repeat(12, describeItem)),
    ...define("page", [PAGE]),
    ...define(
      "tournament",
      describeTournaments([GAME], describePicture(PICTURES.landscape, PICTURES.landscapeSmall)),
    ),
  ]);
  const { email, nickname, cookie } = await registerPlayer(WEB);
  await using database = createDatabase({ url: databaseUrl, onError: () => {} });
  const { id: accountId } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email)
    .executeTakeFirstOrThrow();
  const sessionId = await storePastSessions(database, accountId);
  const tournamentId = await fillCompetition(database, { accountId, gameId: GAME });
  return {
    cookie,
    paths: {
      "/games/$gameId": `/games/${GAME}`,
      "/pages/$slug": `/pages/${PAGE.slug}`,
      "/play/$gameId": `/play/${LISTED_GAME.id}`,
      "/players/$nickname": `/players/${nickname}`,
      "/sessions/$sessionId": `/sessions/${sessionId}`,
      "/tournaments/$tournamentId": `/tournaments/${tournamentId}`,
    },
  };
}

/** Sessions of the last weeks, so that the lists of the player are as long as they get on one page. */
async function storePastSessions(database: Database, accountId: string): Promise<string> {
  const sessions = Array.from({ length: PAST_SESSIONS }, (_, index) => {
    const chargedAt = Date.now() - (index + 1) * 0.5 * DAY_MS;
    const after = (seconds: number): Date => new Date(chargedAt + seconds * 1000);
    return {
      id: randomUUID(),
      account_id: accountId,
      start_key: randomUUID(),
      requested: JSON.stringify({ gameId: GAME, stake: 10, tournamentId: null }),
      game_id: GAME,
      definition_version: 1,
      module_id: GAME,
      module_major: 1,
      max_score: 1000,
      min_duration_seconds: 0,
      stake: 10,
      charged_at: after(0),
      started_at: after(1),
      instance_id: randomUUID(),
      module_version: "1.0.0",
      lease_until: after(150),
      ended_at: after(120),
      state: "settled" as const,
      result_id: randomUUID(),
      result_digest: randomBytes(32),
      outcome: "completed" as const,
      score: 480,
      performance: 720,
      continues_applied: 0,
      duration_ms: 119_000,
      metrics: "{}",
      spend: 10,
      payout: 12,
      effects: "{}",
    };
  });
  await database.insertInto("platform.game_session").values(sessions).execute();
  const [latest] = sessions;
  if (latest === undefined) throw new Error("There is no past session");
  return latest.id;
}
