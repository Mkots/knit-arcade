// Other ports than those of local development, so that both can run at the same time.
export const WEB = "http://localhost:3200";
export const API = "http://localhost:3201";
/** Where a test can receive error reports. Nobody listens there during the other tests. */
export const TRACKER = "http://localhost:3202";
export const CMS = "http://localhost:3203";
/** The platform as the CMS reaches it. A test can make it wait here. */
export const CMS_PLATFORM = "http://localhost:3204";
export const SANDBOX = "http://localhost:4200";
export const CATALOG = "http://localhost:61200";
