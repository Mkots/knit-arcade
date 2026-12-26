import { createStack, updateStack } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";

const STACK = "update-test";

/** An application that says its version, behind a one-off service that waits for its health. */
function define(version: string, { healthy = true } = {}): string {
  return `services:
  store:
    image: alpine:3.22
    init: true
    command:
      - sleep
      - infinity
  application:
    image: alpine:3.22
    init: true
    command:
      - sleep
      - infinity
    environment:
      VERSION: "${version}"
    healthcheck:
      test:
        - CMD
        - "${healthy ? "true" : "false"}"
      interval: 1s
      retries: 2
  ready:
    image: alpine:3.22
    network_mode: none
    command:
      - "true"
    depends_on:
      application:
        condition: service_healthy
`;
}

describe("The update of a stack", () => {
  let server: Server;

  beforeAll(async () => {
    server = await startServer();
    await createStack(server.pier, STACK, define("1"));
  });
  afterAll(() => server[Symbol.asyncDispose]());

  const inspect = (service: string, format: string) =>
    server.run(["docker", "inspect", "--format", format, `pier-${STACK}-${service}-1`]);
  const readVersion = async () =>
    /VERSION=(\w+)/.exec(await inspect("application", "{{.Config.Env}}"))?.[1];
  const readStart = (service: string) => inspect(service, "{{.State.StartedAt}}");

  it("restarts nothing if the definition is the same", async () => {
    const before = await readStart("application");
    expect(await updateStack(server.pier, STACK, define("1"))).toEqual({ status: "unchanged" });
    expect(await readStart("application")).toBe(before);
  });

  it("replaces what changed, and leaves the other services alone", async () => {
    const store = await readStart("store");
    expect(await updateStack(server.pier, STACK, define("2"))).toEqual({ status: "updated" });
    expect(await readVersion()).toBe("2");
    expect(await readStart("store")).toBe(store);
  });

  // [test:production-infrastructure/fr-027#1]
  it("brings back the release before if the new one never becomes healthy", async () => {
    const store = await readStart("store");
    const update = await updateStack(server.pier, STACK, define("3", { healthy: false }));

    expect(update.status).toBe("returned");
    expect(await readVersion()).toBe("2");
    expect(await inspect("application", "{{.State.Health.Status}}")).toBe("healthy");
    expect(await readStart("store")).toBe(store);
  });

  it("tries a definition again that failed before", async () => {
    const again = await updateStack(server.pier, STACK, define("3", { healthy: false }));
    expect(again.status).toBe("returned");
    expect(await updateStack(server.pier, STACK, define("3"))).toEqual({ status: "updated" });
    expect(await readVersion()).toBe("3");
  });
});
