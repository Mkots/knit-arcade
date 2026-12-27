import { randomUUID } from "node:crypto";

import { z } from "zod";

interface RegisteredPlayer {
  readonly email: string;
  readonly nickname: string;
  /** The session as a browser sends it back. */
  readonly cookie: string;
}

/** Registers a player as the page does. An address can only register a few, so many of them need several. */
export async function registerPlayer(
  web: string,
  forwardedFor?: string,
): Promise<RegisteredPlayer> {
  const email = `purl-${randomUUID()}@example.com`;
  const answer = await fetch(new URL("/api/v1/auth/register", web), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      origin: web,
      ...(forwardedFor === undefined ? {} : { "x-forwarded-for": forwardedFor }),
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
