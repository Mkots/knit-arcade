// Other ports than those of local development, so that both can run at the same time.
export const WEB = "http://localhost:3200";
/** A proxy, which lets tests disturb single paths. Everything reaches the API through it. */
export const API = "http://localhost:3201";
export const API_BEHIND_PROXY = "http://localhost:3203";
/** Where a test can receive error reports. Nobody listens there during the other tests. */
export const TRACKER = "http://localhost:3202";
export const CMS = "http://localhost:3205";
/** The platform as the CMS reaches it. A test can make it wait here. */
export const CMS_PLATFORM = "http://localhost:3204";
/** A web application that a test starts for itself, and the stand-in for the API behind it. */
export const OWN_WEB = "http://localhost:3206";
export const OWN_API = "http://localhost:3207";
/** Leads to the interface of the mail server of the tests, which shows what was sent. */
export const MAILBOX = "http://localhost:3209";
/** Where the API of the tests writes the address of its database, whose port changes with each start. */
export const DATABASE_FILE = new URL("../node_modules/.e2e-database", import.meta.url);
/** The internal listener of the API, for the Game Server that a test starts. */
export const INTERNAL_API = "http://localhost:3208";
/** Where the API of the tests writes the public keys of its tickets, which are new with each start. */
export const TICKET_KEYS_FILE = new URL("../node_modules/.e2e-ticket-keys", import.meta.url);
/** Where the API of the tests writes the key with which a CMS proves its administrators. It is new with each start. */
export const PROOF_KEY_FILE = new URL("../node_modules/.e2e-proof-key", import.meta.url);
/** A CMS in front of the platform of the players. Only the test that stops it starts it. */
export const OWN_CMS = "http://localhost:3211";
export const SANDBOX = "http://localhost:4200";
export const MEMORY_GRID = "http://localhost:4202";
export const METEOR_RUSH = "http://localhost:4203";
export const DUNGEON_RUN = "http://localhost:4204";
/** The game of the tests. Only the test that plays it starts it. */
export const COUNTER = "http://localhost:4104";
export const CATALOG = "http://localhost:61200";

/** The Game Server for the page. `play-stand-ins.ts` answers for it, except in the test that starts a real one. */
export const PLAY = "ws://localhost:3210";

/** The web application proves itself to the API of the tests with it. */
export const GATEWAY_KEY = "only-for-the-end-to-end-tests-0123456789";

/** The Game Server proves itself to the API of the tests with it. */
export const GAME_SERVER_CREDENTIAL = "only-for-the-game-server-of-the-tests-0123456789";
