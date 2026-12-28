import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "../pier/server.ts";
import {
  createOperator,
  createRelease,
  findImages,
  provideStacks,
  runWithoutTag,
  summarize,
  WEB,
} from "../platform.ts";
import { buildStandIn } from "../stand-ins.ts";

describe("A release of the web application that fails on a stack without a tag", () => {
  let server: Server;
  let operator: ReturnType<typeof createOperator>;

  beforeAll(async () => {
    server = await startServer({ images: await findImages("placeholder.yaml", "data.yaml") });
    operator = createOperator(server);
    await Promise.all([
      buildStandIn(server, { image: "web:1" }),
      provideStacks(server, {
        "knit-arcade-data": "credentials",
        "knit-arcade-errors": "credentials",
      }),
    ]);
    await runWithoutTag(server, "web:1");
  });
  afterAll(() => server[Symbol.asyncDispose]());

  it("brings back the definition from before", async () => {
    const sick = await buildStandIn(server, { image: "web:sick", healthy: false });
    const failed = await operator.start(createRelease("v0.9.0", { api: "unused", web: sick }), [
      "web",
    ]);
    expect(summarize(failed)).toEqual(["web returned"]);
    expect(await operator.readImage(WEB)).toBe("web:1");
    expect(await operator.readTag("knit-arcade-web")).toBeNull();
  });
});
