import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  expectPlay,
  openFrame,
  openRunningFrame,
  proceed,
  standInForPlatform,
  welcome,
} from "./play-stand-ins.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const lastMessage = ({ server }: Awaited<ReturnType<typeof openRunningFrame>>) =>
  server.newest().messages().at(-1);

// [test:game-integration/fr-009-offer#1]
it("ends the session as defeated when the player leaves while a continue is offered", async () => {
  const platform = standInForPlatform();
  const frame = await openRunningFrame(platform);
  const { server, play, events } = frame;
  server
    .newest()
    .send({ type: "continue_offered", number: 1, continuesLeft: 2, expiresInMs: 30_000 });
  await proceed();
  await expect(play.exit()).resolves.toBeUndefined();
  expect(lastMessage(frame)).toEqual({ type: "exit" });

  const result = { outcome: "defeated", score: 360, performance: 200 } as const;
  server.newest().send({ type: "ended", ...result });
  await proceed();
  expect(events().at(-1)).toEqual(["play.ended", result]);
  // Nothing was bought, so no continue was ever sent.
  expect(
    server
      .newest()
      .messages()
      .map(({ type }) => type),
  ).toEqual(["hello", "exit"]);
  expect(platform.renew).not.toHaveBeenCalled();
});

describe("leaving", () => {
  it("ends an active session", async () => {
    const frame = await openRunningFrame(standInForPlatform());
    await expect(frame.play.exit()).resolves.toBeUndefined();
    expect(lastMessage(frame)).toEqual({ type: "exit" });
  });

  it("ends a paused session right after its return", async () => {
    const frame = await openRunningFrame(standInForPlatform());
    frame.server.newest().cut();
    await expect(frame.play.exit()).resolves.toBeUndefined();
    await proceed();
    expect(lastMessage(frame)).toMatchObject({ type: "hello" });
    frame.server.newest().send(welcome({ resumed: true }));
    expect(lastMessage(frame)).toEqual({ type: "exit" });
  });

  it("is refused without a session", async () => {
    const platform = standInForPlatform();
    const frame = openFrame(platform);
    const play = expectPlay(await frame.load());
    await expect(play.exit()).rejects.toMatchObject({ code: "not_playing" });

    const running = await openRunningFrame(standInForPlatform());
    running.server.newest().send({ type: "ended", outcome: "defeated", score: 0, performance: 0 });
    await proceed();
    await expect(running.play.exit()).rejects.toMatchObject({ code: "not_playing" });
  });
});
