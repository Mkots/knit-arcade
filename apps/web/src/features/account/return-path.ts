/** Only stands for the platform, whose real origin does not matter for a path. */
const PLATFORM = "https://platform.invalid";
/** Pages that make no sense for somebody who has just signed in. */
const WITHOUT_SESSION = new Set(["/sign-in", "/register", "/reset-password", "/confirm-email"]);

/** The page to show after a sign-in: the one that was asked for, if it belongs to the platform, and otherwise the lobby. */
export function checkReturnPath(to: string | undefined): string {
  if (to === undefined || !/^\/(?!\/)/.test(to)) return "/";
  const url = URL.parse(to, PLATFORM);
  // A browser reads backslashes, tabs and dots in its own way, so the result counts, and not the text.
  if (url === null || url.origin !== PLATFORM || url.pathname.startsWith("//")) return "/";
  if (WITHOUT_SESSION.has(url.pathname.replace(/\/+$/, ""))) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
