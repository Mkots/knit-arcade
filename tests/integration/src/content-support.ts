import { randomBytes } from "node:crypto";

import { settingsKind } from "@knit-arcade/api/administration";
import { createApp } from "@knit-arcade/api/app";
import { createContent } from "@knit-arcade/api/content";
import { createSeasonKind, runningSeason } from "@knit-arcade/api/seasons";
import { errorEnvelopeSchema, reasonSchema, SETTINGS_ID } from "@knit-arcade/contracts";
import { createDatabase } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { pino } from "pino";
import { z } from "zod";

import { createCaller, createProofs, newId, startPlatform } from "./platform-stand-ins.ts";

const GATEWAY_KEY = "test-gateway-key-".padEnd(32, "x");
const WEB_ORIGIN = "https://knit-arcade.example";
/** The header that stands for the sign-in session of a player, with their level. */
const LEVEL_HEADER = "x-test-level";

const picture = (width: number, height: number) => ({
  path: "public/cms/wool.webp",
  type: "image/webp",
  width,
  height,
  bytes: 48_213,
  alt: null,
});

const conditions = {
  target: { kind: "place", id: "games" },
  audience: "everybody",
  priority: 50,
};

export const describeBanner = (title: string, change: object = {}) => ({
  title: { en: title },
  text: { en: "One sky full of buttons." },
  button: { en: "Play" },
  pictures: { phone: picture(800, 600), desktop: picture(1920, 640) },
  ...conditions,
  ...change,
});

export const describeTile = (title: string, change: object = {}) => ({
  title: { en: title },
  text: { en: "New hats are here." },
  picture: picture(600, 400),
  ...conditions,
  ...change,
});

export const describePage = (slug: string, title: string, change: object = {}) => ({
  slug,
  title: { en: title },
  description: { en: `About ${title}` },
  blocks: { en: [{ kind: "paragraph", content: [{ text: `The text of ${title}` }] }] },
  ...change,
});

const refusalSchema = z.object({ reasons: z.array(reasonSchema) });

/** The code of an answer of the internal interface, followed by its reasons as field and code. */
function describeAnswer({ status, body }: { status: number; body: unknown }): string[] {
  if (status < 300) return ["accepted"];
  const { code, details } = errorEnvelopeSchema.parse(body).error;
  const { data } = refusalSchema.safeParse(details);
  return [code, ...(data?.reasons ?? []).map((reason) => `${reason.field} ${reason.code}`)];
}

/** The content with a database of its own, the receiver of publications, and stand-ins for what other modules know. */
export async function startContent() {
  await using stack = new AsyncDisposableStack();
  const postgres = await startPostgres();
  stack.defer(async () => {
    await postgres.stop();
  });
  const databaseUrl = postgres.getConnectionUri();
  await migrate(databaseUrl);
  const database = createDatabase({ url: databaseUrl, onError: () => {} });
  stack.defer(() => database.destroy());

  let now = new Date("2027-01-10T12:00:00.000Z");
  const clock = () => now;
  const offeredGames = new Set<string>();
  const openTournaments = new Set<string>();
  const logger = pino({ level: "silent" });
  const content = createContent({
    database,
    logger,
    clock,
    random: randomBytes,
    webOrigin: WEB_ORIGIN,
    mediaUrl: "https://assets.example/media",
    gameTitles: (_tx, ids) =>
      Promise.resolve(new Map(ids.map((id) => [id, { offered: offeredGames.has(id) }]))),
    openTournaments: (_tx, ids) =>
      Promise.resolve(new Set(ids.filter((id) => openTournaments.has(id)))),
    readLevel: (_tx, level) =>
      level === "unknown" ? Promise.reject(new Error("no level")) : Promise.resolve(Number(level)),
    runningSeason,
  });

  const app = createApp({
    logger,
    webOrigin: WEB_ORIGIN,
    probes: { database: () => Promise.resolve(), valkey: () => Promise.resolve() },
    reportError: () => {},
    platform: {
      gatewayKeys: [GATEWAY_KEY],
      authenticate: async (context, next) => {
        const accountId = context.req.header(LEVEL_HEADER);
        context.set(
          "player",
          accountId === undefined ? undefined : { accountId, tokenHash: Buffer.alloc(32) },
        );
        await next();
      },
      routes: [content.routes],
    },
  });

  const proofs = createProofs(clock);
  const levelTracks = { exists: () => Promise.resolve(false) };
  const kinds = [settingsKind, createSeasonKind({ clock, levelTracks }), ...content.kinds];
  const platform = stack.use(await startPlatform({ databaseUrl, kinds, proofs, clock }));
  const { send } = createCaller(platform.url, proofs);
  const publish = async (kind: string, id: string, version: number, document: object | null) =>
    describeAnswer(
      await send("PUT", `/internal/v1/content/${kind}/${id}/versions/${version}`, { document }),
    );

  const resources = stack.move();
  return {
    offeredGames,
    openTournaments,
    setNow: (instant: string) => {
      now = new Date(instant);
    },
    publish,
    publishSettings: (version: number, document: object) =>
      send("PUT", `/internal/v1/definitions/settings/${SETTINGS_ID}/versions/${version}`, {
        document,
      }),
    publishSeason: (document: object) =>
      send("PUT", `/internal/v1/definitions/season/${newId()}/versions/1`, { document }),
    /** Publishes something new, and returns its identifier. */
    add: async (kind: string, document: object): Promise<string> => {
      const id = newId();
      const answer = await publish(kind, id, 1, document);
      if (answer[0] !== "accepted") throw new Error(answer.join(", "));
      return id;
    },
    preview: (kind: string, id: string, document: object) =>
      send("POST", `/internal/v1/content/${kind}/${id}/previews`, { version: 1, document }),
    describeAnswer,
    get: async (path: string, headers: Record<string, string> = {}) => {
      const response = await app.request(`/v1${path}`, {
        headers: { "x-gateway-key": GATEWAY_KEY, ...headers },
      });
      const body: unknown = await response.json();
      return { status: response.status, headers: response.headers, body };
    },
    asPlayer: (level: number | "unknown") => ({ [LEVEL_HEADER]: String(level) }),
    countPreviews: async () => {
      const rows = await database
        .selectFrom("platform.content_preview")
        .select("document_id")
        .execute();
      return rows.length;
    },
    clear: async () => {
      offeredGames.clear();
      openTournaments.clear();
      await sql`
        truncate platform.definition, platform.season_definition, platform.content_entry, platform.content_preview
      `.execute(database);
    },
    [Symbol.asyncDispose]: () => resources[Symbol.asyncDispose](),
  };
}
