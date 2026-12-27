import { randomUUIDv7 } from "node:crypto";

import type { SessionReportErrorCode } from "@knit-arcade/contracts";
import type { Database } from "@knit-arcade/database";
import type { Logger } from "pino";

import { after } from "./rules.ts";
import { hasEnded, type LockedSession } from "./sessions.ts";

const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

export type ReportKind = "start" | "lease" | "result" | "failure";

/** The reasons against any report about a session, whatever it says. */
// [impl:game-sessions/fr-018#1]
export function findObjection(
  session: LockedSession,
  instanceId: string,
): SessionReportErrorCode | undefined {
  // The end that was recorded first is final.
  if (hasEnded(session)) return "session_closed";
  if (session.instance_id === null) return "not_started";
  return session.instance_id === instanceId.toLowerCase() ? undefined : "wrong_instance";
}

interface RefusedReport {
  readonly sessionId: string;
  readonly kind: ReportKind;
  readonly code: SessionReportErrorCode;
  readonly instanceId: string;
  readonly body: object;
}

/** Keeps the first report of its kind, so a server that repeats itself cannot fill the table. */
export async function recordRefused(
  { database, clock, logger }: Recording,
  { sessionId, kind, code, instanceId, body }: RefusedReport,
): Promise<void> {
  await database
    .insertInto("platform.game_session_report")
    .values({
      id: randomUUIDv7(),
      session_id: sessionId,
      kind,
      code,
      instance_id: instanceId,
      body: JSON.stringify(body),
      received_at: clock(),
    })
    .onConflict((conflict) =>
      conflict.columns(["session_id", "kind", "code", "instance_id"]).doNothing(),
    )
    .execute();
  // A result that breaks a rule is a defect of a game, and needs a person.
  const isAlarm = code === "invalid_result" || code === "idempotency_conflict";
  logger[isAlarm ? "error" : "info"]({ sessionId, kind, code }, "report refused");
}

interface Recording {
  readonly database: Database;
  readonly clock: () => Date;
  readonly logger: Logger;
}

export async function removeOldReports(database: Database, now: Date): Promise<void> {
  await database
    .deleteFrom("platform.game_session_report")
    .where("received_at", "<=", after(now, -KEEP_MS))
    .execute();
}
