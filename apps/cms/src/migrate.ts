import { migrateCms, readSettings } from "./index.ts";

// The one-off command of a release. The server itself never changes its schema.
await migrateCms(readSettings(process.env));
