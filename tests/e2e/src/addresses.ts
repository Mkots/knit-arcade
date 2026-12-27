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
/** Leads to the interface of the mail server of the tests, which shows what was sent. */
export const MAILBOX = "http://localhost:3206";
/** Where the API of the tests writes the address of its database, whose port changes with each start. */
export const DATABASE_FILE = new URL("../node_modules/.e2e-database", import.meta.url);
export const SANDBOX = "http://localhost:4200";
export const CATALOG = "http://localhost:61200";

/** The web application proves itself to the API of the tests with it. */
export const GATEWAY_KEY = "only-for-the-end-to-end-tests-0123456789";
