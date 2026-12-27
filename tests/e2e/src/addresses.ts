// Other ports than those of local development, so that both can run at the same time.
export const WEB = "http://localhost:3200";
/** A proxy, which lets tests disturb single paths. Everything reaches the API through it. */
export const API = "http://localhost:3201";
export const API_BEHIND_PROXY = "http://localhost:3203";
/** Where a test can receive error reports. Nobody listens there during the other tests. */
export const TRACKER = "http://localhost:3202";
export const SANDBOX = "http://localhost:4200";
export const CATALOG = "http://localhost:61200";
/** The Game Server for the page. `play-stand-ins.ts` answers here, so nothing listens. */
export const PLAY = "ws://localhost:3204";
