import { createApp } from "@knit-arcade/api/app";
import { createGameCatalog } from "@knit-arcade/api/game-catalog";
import { errorEnvelopeSchema, type GameDocument, reasonSchema } from "@knit-arcade/contracts";
import { createDatabase, type Database, type Transaction } from "@knit-arcade/database";
import { migrate, startPostgres } from "@knit-arcade/test-services";
import { sql } from "kysely";
import { pino } from "pino";
import { z } from "zod";

import { createCaller, createProofs, newId, startPlatform } from "./platform-stand-ins.ts";

const GATEWAY_KEY = "test-gateway-key-".padEnd(32, "x");
export const PLATFORM_ORIGIN = "https://knit-arcade.example";
export const GAME_ORIGIN = "https://games.example";
/** The operator trusts the origin of the platform by mistake, which has to have no effect. */
const TRUSTED = [GAME_ORIGIN, "https://moved.example", PLATFORM_ORIGIN];

const picture = {
  path: "public/cms/cover.webp",
  width: 1200,
  height: 675,
  type: "image/webp",
  bytes: 48_213,
  alt: { en: "A ship made of wool" },
} as const;

/** A complete document, with the changes that a test needs. */
export function describeGame(gameId: string, change: Partial<GameDocument> = {}): GameDocument {
  return {
    gameId,
    title: { en: `The game ${gameId}` },
    shortDescription: { en: "Dodge the meteors." },
    description: { en: "Your ship is made of wool." },
    controls: { en: "Move with the arrow keys." },
    categoryId: "arcade",
    position: 10,
    cover: { landscape: picture, square: { ...picture, width: 600, height: 600, alt: null } },
    screenshots: [],
    entryUrl: `${GAME_ORIGIN}/${gameId}/`,
    protocolVersions: [1],
    capabilities: ["diagnostics"],
    module: { id: gameId, major: 1 },
    maxScore: 2400,
    minDurationSeconds: 115,
    inputs: ["keyboard"],
    state: "published",
    ...change,
  };
}

const refusalSchema = z.object({ reasons: z.array(reasonSchema) });

/** The code of an answer to a publication, followed by its reasons as field and code. */
function describeAnswer({ status, body }: { status: number; body: unknown }): string[] {
  if (status === 200) return ["accepted"];
  const { code, details } = errorEnvelopeSchema.parse(body).error;
  const { data } = refusalSchema.safeParse(details);
  return [code, ...(data?.reasons ?? []).map((reason) => `${reason.field} ${reason.code}`)];
}

interface DirectDefinition {
  readonly id: string;
  readonly version: number;
  readonly document: object;
}

/** The catalog with a database of its own, the receiver of publications, and the requests of the web application. */
export async function startCatalog() {
  const postgres = await startPostgres();
  const databaseUrl = postgres.getConnectionUri();
  await migrate(databaseUrl);
  const database = createDatabase({ url: databaseUrl, onError: () => {} });
  const logger = pino({ level: "silent" });
  let now = new Date("2027-01-10T09:00:00.000Z");
  const clock = () => now;

  /** The API after a start with these trusted origins. */
  const start = (trusted: readonly string[] = TRUSTED) => {
    const catalog = createGameCatalog({
      database,
      logger,
      clock,
      origins: { trusted, platform: PLATFORM_ORIGIN },
      mediaUrl: "https://assets.example/media",
    });
    const app = createApp({
      logger,
      webOrigin: PLATFORM_ORIGIN,
      probes: { database: () => Promise.resolve(), valkey: () => Promise.resolve() },
      reportError: () => {},
      platform: {
        gatewayKeys: [GATEWAY_KEY],
        authenticate: (_context, next) => next(),
        routes: [catalog.routes],
      },
    });
    const get = async (path: string) => {
      const headers = { "x-gateway-key": GATEWAY_KEY };
      const response = await app.request(`/v1${path}`, { headers });
      const body: unknown = await response.json();
      return { status: response.status, headers: response.headers, body };
    };
    return { catalog, get };
  };

  const api = start();
  const proofs = createProofs(() => new Date());
  const { kinds } = api.catalog;
  const platform = await startPlatform({ databaseUrl, kinds, proofs });
  const caller = createCaller(platform.url, proofs);
  const publish = async (kind: string, id: string, version: number, document: unknown) =>
    describeAnswer(await caller.publish(kind, id, version, document));

  return {
    ...api,
    start,
    database,
    databaseUrl,
    setNow: (instant: string) => {
      now = new Date(instant);
    },
    /** Sends a document as the CMS does. */
    publish,
    publishGame: (id: string, version: number, document: GameDocument) =>
      publish("game", id, version, document),
    /** Calls the module without the receiver, as a mistake elsewhere could. */
    apply: (tx: Transaction, name: "game" | "game-category", definition: DirectDefinition) => {
      const kind = kinds.find((candidate) => candidate.kind === name);
      if (kind === undefined) throw new Error(`The catalog does not accept the kind ${name}`);
      return kind.applyDefinition(tx, { kind: name, ...definition, actor: null });
    },
    /** Publishes a game with a document of its own, and returns the identifier of the document. */
    addGame: async (gameId: string, change?: Partial<GameDocument>): Promise<string> => {
      const id = newId();
      const answer = await publish("game", id, 1, describeGame(gameId, change));
      if (answer[0] !== "accepted") throw new Error(`${gameId}: ${answer.join(", ")}`);
      return id;
    },
    addCategory: async (categoryId: string, position = 10, name = `The ${categoryId}`) => {
      const id = newId();
      await publish("game-category", id, 1, { categoryId, name: { en: name }, position });
      return id;
    },
    inTransaction: <Result>(run: (tx: Transaction) => Promise<Result>) =>
      database.transaction().execute(run),
    clear: () => clearCatalog(database),
    [Symbol.asyncDispose]: async () => {
      await platform[Symbol.asyncDispose]();
      await database.destroy();
      await postgres.stop();
    },
  };
}

export type Catalog = Awaited<ReturnType<typeof startCatalog>>;

async function clearCatalog(database: Database): Promise<void> {
  await sql`
    truncate platform.definition, platform.game, platform.game_version, platform.game_category
  `.execute(database);
}
