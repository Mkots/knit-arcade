import { randomBytes } from "node:crypto";

import { createAchievementKind } from "@knit-arcade/api/achievements";
import { type DefinitionKind, settingsKind } from "@knit-arcade/api/administration";
import { createContentKinds } from "@knit-arcade/api/content";
import { createQuestTemplateKind } from "@knit-arcade/api/daily-quests";
import { createCalendarKind } from "@knit-arcade/api/daily-rewards";
import { createCatalogKinds } from "@knit-arcade/api/game-catalog";
import { createLevelTrackKind } from "@knit-arcade/api/progression";
import { createSeasonKind } from "@knit-arcade/api/seasons";
import { createItemKind } from "@knit-arcade/api/shop";
import { createTournamentKind } from "@knit-arcade/api/tournaments";
import { documentKinds } from "@knit-arcade/cms";
import { ITEM_LEVELS } from "@knit-arcade/contracts";
import { pino } from "pino";

import { describeBanner, describePage, describeTile } from "./content-support.ts";
import { describeGame, GAME_ORIGIN, PLATFORM_ORIGIN } from "./game-catalog-support.ts";
import { newId } from "./platform-stand-ins.ts";
import { describeItem } from "./shop-support.ts";

/** The start of a day in UTC, so many days from now. */
export const utcDay = (days: number): string => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return new Date(today.getTime() + days * 86_400_000).toISOString();
};
const levelTrackId = newId();
/** Accepted before all tests. Tracks refer to them. */
export const itemIds = ITEM_LEVELS.map(newId);
export const spareItemId = newId();

interface Example {
  /** A complete document, which is in force before the CMS knows it. */
  readonly inForce: object;
  /** Values of the form that can be published, and other ones. */
  readonly first: object;
  readonly second: object;
  /** A complete document beside it, for a kind that does not allow the same one twice. */
  readonly other?: object;
}

const everyBlock = [
  { kind: "heading", level: 2, content: [{ text: "Beads" }] },
  {
    kind: "paragraph",
    content: [
      { text: "They are " },
      { text: "no", bold: true, italic: true },
      { text: " money. See the " },
      { text: "games", target: { kind: "place", id: "games" } },
      { text: " and the " },
      { text: "code", bold: true, href: "https://github.com/Mkots/knit-arcade" },
    ],
  },
  { kind: "heading", level: 3, content: [{ text: "More" }] },
  { kind: "list", ordered: false, items: [[{ text: "One" }], [{ text: "Two", italic: true }]] },
  { kind: "list", ordered: true, items: [[{ text: "First" }]] },
  { kind: "picture", picture: { ...describeTile("any").picture, alt: { en: "Wool" } } },
];

/** One for each kind that the CMS offers. A category goes before the game that refers to it. */
const examples: Readonly<Record<string, Example>> = {
  settings: {
    inForce: { contactEmail: null, sharePicture: null, notice: { en: "From before" } },
    first: { contactEmail: "help@knit-arcade.test" },
    second: { notice: "Hello" },
  },
  achievements: {
    inForce: {
      title: { en: "From before" },
      description: { en: "Finish games." },
      picture: null,
      sortOrder: 10,
      metric: "settled_sessions",
      gameId: null,
      minimumPerformance: null,
      period: { kind: "permanent" },
      thresholds: { bronze: 10, silver: 100, gold: 500 },
    },
    first: { title: "Busy needles" },
    second: { sortOrder: 20 },
  },
  items: {
    inForce: describeItem(),
    first: { name: "Pocket Badger", saleEndsAt: "2027-06-01T10:30:00.000Z" },
    second: { description: "Keeps a spare thread.", saleEndsAt: null },
  },
  banners: {
    inForce: describeBanner("From before", {
      target: { kind: "game", id: "memory-grid" },
      audience: "players",
      levels: { from: 10, to: 20 },
      startsAt: "2027-03-05T00:00:00.000Z",
      endsAt: null,
    }),
    first: { title: "Meteor weekend", endsAt: "2027-03-08T00:00:00.000Z" },
    second: { audience: "guests", levels: { from: null, to: null }, priority: 90 },
  },
  promotions: {
    inForce: describeTile("From before", { levels: null, startsAt: null, endsAt: null }),
    first: { title: "New hats" },
    second: { target: { kind: "page", identifier: "01986f2e-0d5c-7b1a-9f53-3f1f4d5a7c10" } },
  },
  pages: {
    inForce: describePage("about", "From before", { blocks: { en: everyBlock } }),
    first: { title: "About us" },
    second: { description: "What the arcade is" },
  },
  // The level track of a season is fixed as soon as it starts, so this one never does.
  seasons: {
    inForce: {
      seasonId: "2999-02",
      name: { en: "From before" },
      description: { en: "The coldest month of the workshop." },
      theme: "winter",
      levelTrackId,
    },
    first: { name: "Frost and Fibre", theme: "classic" },
    second: { description: "", levelTrackId: "" },
  },
  "level-tracks": {
    inForce: {
      title: "From before",
      items: ITEM_LEVELS.map((level, index) => ({ level, itemId: itemIds[index] })),
    },
    first: { title: "Winter 2027" },
    second: { items: { level60: spareItemId } },
  },
  tournaments: {
    inForce: {
      name: { en: "From before" },
      description: null,
      picture: null,
      kind: "daily",
      gameIds: ["memory-grid"],
      startsAt: utcDay(10),
      endsAt: utcDay(11),
      entryBeads: 100,
    },
    first: { name: "Pairs in a row", gameIds: ["meteor-rush", "memory-grid"] },
    second: { kind: "free", endsAt: utcDay(20), entryBeads: 50 },
  },
  "quest-templates": {
    inForce: { kind: "different_games", enabled: true, text: { en: "Finish {target} games" } },
    first: { text: "Finish {target} different games" },
    second: { enabled: false },
    other: { kind: "play_sessions", enabled: true, text: { en: "Finish {target} games" } },
  },
  calendars: {
    inForce: {
      month: "2027-01",
      title: { en: "From before" },
      description: { en: "A warm start into the year." },
      picture: { ...describeTile("any").picture, alt: null },
      days: [
        { day: 1, text: { en: "A new thread" }, picture: null },
        { day: 31, text: null, picture: { ...describeTile("any").picture, alt: null } },
      ],
    },
    first: { title: "Winter Wool" },
    second: { month: "2027-02", days: [{ entry: { day: 28, text: "The last thread" } }] },
  },
  "game-categories": {
    inForce: { categoryId: "arcade", name: { en: "From before" }, position: 10 },
    first: { name: "Quick games" },
    second: { position: 20 },
  },
  games: {
    inForce: describeGame("from-before", { screenshots: [describeGame("any").cover.landscape] }),
    first: { title: "Meteor Rush", maxScore: 9000, inputs: ["touch"] },
    second: { state: "hidden", capabilities: [], module: { identifier: "from-before", major: 2 } },
  },
};

export const readExample = (slug: string): Example => {
  const example = examples[slug];
  if (example === undefined) throw new Error(`Add an example for ${slug}`);
  return example;
};
export const kinds = documentKinds.toSorted(
  (one, other) => Number(one.kind === "game") - Number(other.kind === "game"),
);

/** Every kind with the rules that the platform really has. What other modules would know is fixed. */
export const createPlatformKinds = (): DefinitionKind[] => [
  settingsKind,
  createAchievementKind({
    clock: () => new Date(),
    logger: pino({ level: "silent" }),
    games: {
      hasGame: (_tx, id) => Promise.resolve(id === "memory-grid"),
      publishedGames: () => Promise.resolve([]),
    },
  }),
  createCalendarKind({ clock: () => new Date() }),
  createQuestTemplateKind({ clock: () => new Date() }),
  createLevelTrackKind({ clock: () => new Date() }),
  createTournamentKind({
    clock: () => new Date(),
    publishedGames: () => Promise.resolve([{ id: "memory-grid" }, { id: "meteor-rush" }]),
  }),
  createSeasonKind({
    clock: () => new Date(),
    levelTracks: { exists: (_tx, id) => Promise.resolve(id === levelTrackId) },
  }),
  createItemKind({ clock: () => new Date(), logger: pino({ level: "silent" }) }),
  ...createContentKinds({
    clock: () => new Date(),
    random: randomBytes,
    webOrigin: PLATFORM_ORIGIN,
  }),
  ...createCatalogKinds({
    clock: () => new Date(),
    origins: { trusted: [GAME_ORIGIN], platform: PLATFORM_ORIGIN },
  }),
];
