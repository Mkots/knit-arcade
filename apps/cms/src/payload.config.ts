import { createConfig, createDelivery, documentKinds } from "./config.ts";
import { readSettings } from "./settings.ts";

const settings = readSettings(process.env);

/** The configuration that the panel and the commands of Payload load. */
export default createConfig({
  settings,
  delivery: createDelivery(settings, () => new Date()),
  kinds: documentKinds,
});
