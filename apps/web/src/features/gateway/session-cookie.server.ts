/** The prefix makes browsers refuse the cookie with a `Domain`, so no origin of a game ever gets it. */
const NAME = "__Host-knit_session";
const ATTRIBUTES = "Path=/; Secure; HttpOnly; SameSite=Lax";
/** The longest life of a session. Only the Platform API decides whether it is still valid. */
const MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

const TOKEN = /^[\w-]{43}$/;

/** The proof of the sign-in session, if the cookie is there and has the form of one. */
export function readSessionToken(cookies: string | null): string | undefined {
  const values = (cookies ?? "")
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${NAME}=`))
    .map((cookie) => cookie.slice(NAME.length + 1));
  return values.find((value) => TOKEN.test(value));
}

/** The cookie for a new session, or the one that removes it. */
export function writeSessionCookie(token: string | undefined): string {
  return token === undefined
    ? `${NAME}=; ${ATTRIBUTES}; Max-Age=0`
    : `${NAME}=${token}; ${ATTRIBUTES}; Max-Age=${MAX_AGE_SECONDS}`;
}
