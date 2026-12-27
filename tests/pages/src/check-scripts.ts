import { fileURLToPath } from "node:url";

import { measureScripts } from "./scripts.ts";

const [build = fileURLToPath(new URL("../../../apps/web/dist", import.meta.url))] =
  process.argv.slice(2);

const kilobytes = (bytes: number): string => `${(bytes / 1000).toFixed(1)} KB`;

const pages = await measureScripts(build);
for (const { route, type, bytes, budget } of pages) {
  const isWithin = bytes <= budget;
  const line = `${route} (${type}): ${kilobytes(bytes)} of ${kilobytes(budget)}`;
  if (isWithin) {
    console.log(`passed  ${line}`);
  } else {
    console.error(`failed  ${line}`);
    process.exitCode = 1;
  }
}
