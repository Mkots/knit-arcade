import { execFile } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { createDatabase } from "@knit-arcade/database";
import { z } from "zod";

import { MEDIA, WEB } from "./addresses.ts";
import { CATALOG_SETTINGS, LISTED_GAME } from "./applications.ts";
import { describePicture, PICTURES } from "./media.ts";

const DAY_MS = 86_400_000;
const PAST_SESSIONS = 30;
const PROGRAM = fileURLToPath(
  new URL("../../../apps/api/src/apply-definitions.ts", import.meta.url),
);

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
  const { landscape, square } = PICTURES;
  return {
    gameId,
    title: english(title),
    shortDescription: english(`${title} is knitted by hand and takes about three minutes.`),
    description: english([SENTENCE, SENTENCE, SENTENCE].join("\n\n")),
    controls: english("Move with the arrow keys, or drag with a finger."),
    categoryId,
    position: 10 * (index + 1),
    cover: { landscape: describePicture(landscape), square: describePicture(square) },
    screenshots: Array.from({ length: 3 }, () => describePicture(landscape)),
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

const define = (kind: string, documents: readonly object[]) =>
  documents.map((document) => ({ kind, id: randomUUID(), version: 1, document }));
const repeat = (length: number, describe: (index: number) => object) =>
  Array.from({ length }, (_, index) => describe(index));

interface Visitor {
  /** The address of each route that has a parameter. */
  readonly paths: Readonly<Record<string, string>>;
  readonly cookie: string;
}

/** Publishes what a busy arcade shows, and leaves one signed-in player with a past. */
export async function prepareContent(databaseUrl: string): Promise<Visitor> {
  await publish(databaseUrl, [
    ...define("game-category", CATEGORIES),
    ...define("game", GAMES.map(describeGame)),
    ...define("banner", repeat(5, describeBanner)),
    ...define("promotion", repeat(6, describeTile)),
    ...define("item", repeat(12, describeItem)),
    ...define("page", [PAGE]),
  ]);
  const { email, nickname, cookie } = await registerPlayer();
  const sessionId = await storePastSessions(databaseUrl, email);
  return {
    cookie,
    paths: {
      "/games/$gameId": `/games/${GAME}`,
      "/pages/$slug": `/pages/${PAGE.slug}`,
      "/play/$gameId": `/play/${LISTED_GAME.id}`,
      "/players/$nickname": `/players/${nickname}`,
      "/sessions/$sessionId": `/sessions/${sessionId}`,
    },
  };
}

/** Publishes with the command for development. It fails if one of the definitions is refused. */
async function publish(databaseUrl: string, definitions: readonly object[]): Promise<void> {
  await using directory = await mkdtempDisposable(join(tmpdir(), "knit-arcade-definitions-"));
  const file = join(directory.path, "definitions.json");
  await writeFile(file, JSON.stringify(definitions));
  await promisify(execFile)(process.execPath, [PROGRAM, file], {
    env: { DATABASE_URL: databaseUrl, ...CATALOG_SETTINGS },
  });
}

async function registerPlayer() {
  const email = `purl-${randomUUID()}@example.com`;
  const answer = await fetch(new URL("/api/v1/auth/register", WEB), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      origin: WEB,
    },
    body: JSON.stringify({ email, password: `sheep ${randomUUID()}` }),
  });
  if (answer.status !== 201) throw new Error(`The registration was answered with ${answer.status}`);
  const { nickname } = z.object({ nickname: z.string() }).parse(await answer.json());
  const cookie = answer.headers
    .getSetCookie()
    .map((line) => line.split(";")[0] ?? "")
    .join("; ");
  return { email, nickname, cookie };
}

/** Sessions of the last weeks, so that the lists of the player are as long as they get on one page. */
async function storePastSessions(databaseUrl: string, email: string): Promise<string> {
  await using database = createDatabase({ url: databaseUrl, onError: () => {} });
  const { id: accountId } = await database
    .selectFrom("platform.account")
    .select("id")
    .where("email_key", "=", email)
    .executeTakeFirstOrThrow();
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
