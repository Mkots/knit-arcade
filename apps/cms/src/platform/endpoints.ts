import {
  adminTransactionsSchema,
  arcadePartSchema,
  errorEnvelopeSchema,
  type Permission,
  type Reason,
  reasonSchema,
} from "@knit-arcade/contracts";
import { type Endpoint, Forbidden, type PayloadRequest } from "payload";
import { z } from "zod";

import { ADMINISTRATORS } from "../administrators/administrators.ts";
import { actorOf } from "../administrators/permissions.ts";
import { writeAuditEntry } from "../audit/collection.ts";
import type { Delivery } from "../publications/deliver.ts";
import type { AdminAnswer } from "./client.ts";

const TARGET_IDS = { player: z.uuid(), tournament: z.uuid(), part: arcadePartSchema } as const;

interface Route {
  /** The same below `/api/platform` of the CMS and below `/admin` of the platform. */
  readonly path: string;
  /** Without one, every administrator may ask. */
  readonly needs?: Permission;
  readonly target?: keyof typeof TARGET_IDS;
}

interface Command extends Required<Route> {
  readonly name: string;
}

const QUERIES: readonly Route[] = [
  { path: "/players/:id/transactions", needs: "wallets.read", target: "player" },
  { path: "/players/:id/sessions", needs: "sessions.read", target: "player" },
  { path: "/switches" },
  { path: "/audit", needs: "audit.read" },
];

const COMMANDS: readonly Command[] = [
  { name: "block", path: "/players/:id/block", needs: "players.block", target: "player" },
  { name: "unblock", path: "/players/:id/unblock", needs: "players.block", target: "player" },
  { name: "adjust", path: "/players/:id/adjustments", needs: "wallets.adjust", target: "player" },
  {
    name: "cancel",
    path: "/tournaments/:id/cancel",
    needs: "tournaments.cancel",
    target: "tournament",
  },
  { name: "switch", path: "/switches/:id", needs: "switches.change", target: "part" },
];

/**
 * What the views of the panel ask the platform and command it, below `/api/platform`. The browser never gets a proof. Each
 * request is checked here and again by the platform.
 */
export function createPlatformEndpoints({ platform, clock }: Delivery): Endpoint[] {
  const search: Endpoint = {
    path: "/platform/players/search",
    method: "post",
    handler: async (req) => {
      const actor = actorOf(req);
      if (!actor.permissions.includes("players.read")) throw new Forbidden(req.t);
      const body = await readText(req);
      return respond(await platform.ask({ method: "POST", path: "/players/search", body }, actor));
    },
  };

  const queries = QUERIES.map((route): Endpoint => ({
    path: `/platform${route.path}`,
    method: "get",
    handler: async (req) => {
      const actor = actorOf(req);
      const { needs } = route;
      if (needs !== undefined && !actor.permissions.includes(needs)) throw new Forbidden(req.t);
      const path = fillPath(route, req);
      if (path === undefined) return refuse(404, "This does not exist");
      const query = new URLSearchParams(req.searchParams).toString();
      const answer = await platform.ask(
        { method: "GET", path: query === "" ? path : `${path}?${query}` },
        actor,
      );
      return respond(route.path.endsWith("/transactions") ? await addNames(req, answer) : answer);
    },
  }));

  const commands = COMMANDS.map((command): Endpoint => ({
    path: `/platform${command.path}`,
    method: "post",
    handler: async (req) => {
      const actor = actorOf(req);
      const path = fillPath(command, req);
      if (!actor.permissions.includes(command.needs)) {
        await writeAuditEntry(req, {
          at: clock(),
          administrator: actor,
          action: "command.refused",
          targetType: command.target,
          targetId: path === undefined ? null : readTarget(req),
          result: "forbidden",
          details: { command: command.name },
        });
        throw new Forbidden(req.t);
      }
      if (path === undefined) return refuse(404, "This does not exist");
      const key = z.uuid().safeParse(req.headers.get("idempotency-key"));
      if (!key.success) return refuse(400, "The command has no key");
      const request = { method: "POST", path, idempotencyKey: key.data } as const;
      return respond(await platform.ask({ ...request, body: await readText(req) }, actor));
    },
  }));

  return [search, ...queries, ...commands];
}

const readText = async (req: PayloadRequest) => (await req.text?.()) ?? "";
const readTarget = (req: PayloadRequest) => String(req.routeParams?.["id"]);

/** The path with the identifier of the request, or nothing if this cannot be one. */
function fillPath({ path, target }: Route, req: PayloadRequest): string | undefined {
  if (target === undefined) return path;
  const id = TARGET_IDS[target].safeParse(readTarget(req));
  return id.success ? path.replace(":id", id.data) : undefined;
}

/** The platform knows administrators by their identifier only. Those who acted are never deleted here. */
async function addNames(req: PayloadRequest, answer: AdminAnswer): Promise<AdminAnswer> {
  if (answer.status === "unknown" || answer.httpStatus !== 200) return answer;
  const page = adminTransactionsSchema.parse(answer.body);
  const ids = page.entries.flatMap(({ administratorId }) => administratorId ?? []);
  const { docs } = await req.payload.find({
    overrideAccess: true,
    collection: ADMINISTRATORS,
    where: { id: { in: [...new Set(ids)] } },
    select: { name: true },
    depth: 0,
    pagination: false,
  });
  const administrators = Object.fromEntries(docs.map(({ id, name }) => [id, name]));
  return { ...answer, body: { ...page, administrators } };
}

const reasonsSchema = z.object({ reasons: z.array(reasonSchema) });

/** Passes an answer on, and a refusal in the form that Payload uses for its own. */
function respond(answer: AdminAnswer): Response {
  if (answer.status === "unknown") return refuse(503, "The platform does not answer");
  const { httpStatus, body } = answer;
  if (httpStatus < 300) return Response.json(body);
  const { message, details } = errorEnvelopeSchema.parse(body).error;
  const reasons = reasonsSchema.safeParse(details).data?.reasons ?? [];
  return refuse(httpStatus, [message, ...reasons.map(describeReason)].join(". "));
}

const describeReason = ({ field, message }: Reason) =>
  field === "" ? message : `${field}: ${message}`;

function refuse(status: number, message: string): Response {
  return Response.json({ errors: [{ message }] }, { status });
}
