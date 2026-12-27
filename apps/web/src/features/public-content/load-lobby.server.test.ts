import type { GameList, LobbyContent } from "@knit-arcade/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPublicCopy } from "../../public-copy.server.ts";
import { decideCaching } from "../caching/cache-policy.ts";
import { collectLobby, describeLobby, type LobbySources } from "./load-lobby.server.ts";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const FAILED = { status: "unavailable" };

const announce = (viewer: LobbyContent["viewer"], ...titles: string[]): LobbyContent => ({
  viewer,
  banners: titles.map((title) => {
    const picture = { url: "https://assets.example/wool.webp", width: 800, height: 600, alt: null };
    return {
      id: "7d0c5a0e-6f0f-4d43-9e0b-0d2f1c7f3a11",
      title,
      text: "One sky full of buttons.",
      button: "Play",
      pictures: { phone: picture, desktop: picture },
      target: { kind: "place", path: "/games" },
    };
  }),
  promotions: [],
});

let now: number;
let backend: { isUp: boolean; banner: string | undefined; games: GameList };
/** A web application that has just started. */
let sources: LobbySources;

const answer = <Value>(value: Value): Promise<Value> =>
  backend.isUp ? Promise.resolve(value) : Promise.reject(new Error("No answer"));
const readBanners = () => (backend.banner === undefined ? [] : [backend.banner]);

beforeEach(() => {
  now = 0;
  backend = { isUp: true, banner: "Meteor weekend", games: { games: [], categories: [] } };
  const content = createPublicCopy({
    read: () => answer(announce("guest", ...readBanners())),
    now: () => now,
  });
  const games = createPublicCopy({ read: () => answer(backend.games), now: () => now });
  sources = {
    askForPlayer: () => Promise.resolve(undefined),
    content: () => content("/lobby"),
    tournaments: () => Promise.resolve({ status: "missing" }),
    games: () => games("/games"),
    daily: () => Promise.resolve(undefined),
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const loadAsGuest = () => collectLobby(sources);
const loadAsPlayer = () =>
  collectLobby({
    ...sources,
    askForPlayer: () => answer(announce("player", ...readBanners())),
  });

const titles = ({ content }: Awaited<ReturnType<typeof collectLobby>>) =>
  content.status === "unavailable" ? undefined : content.value.banners.map(({ title }) => title);

// [test:lobby-content/fr-012#1]
it("A withdrawn banner is gone for a player at the next load and for a guest after 90 seconds at most", async () => {
  await loadAsGuest();
  now = 1;
  backend.banner = undefined;
  expect(titles(await loadAsPlayer())).toEqual([]);

  now = 30 * SECOND - 1;
  const last = await loadAsGuest();
  expect(titles(last)).toEqual(["Meteor weekend"]);
  now = 30 * SECOND;
  expect(titles(await loadAsGuest())).toEqual([]);
  // The last page with the banner may be kept for the other 60 seconds, and for no longer.
  expect(describeLobby(last)).toBe("current");
  const caching = decideCaching({ hasSession: false, status: 200, sharedSeconds: "3600" });
  expect(caching["cache-control"]).toBe("public, max-age=60");
});

// [test:lobby-content/fr-014-age#1]
describe("The backend has been down for 59 minutes, and then for 61", () => {
  beforeEach(async () => {
    await loadAsGuest();
    backend.isUp = false;
  });

  it("shows guests the last public content, and then none", async () => {
    now = 59 * MINUTE;
    const kept = await loadAsGuest();
    expect(kept).toMatchObject({ viewer: "guest", content: { status: "outdated" } });
    expect(titles(kept)).toEqual(["Meteor weekend"]);
    expect(describeLobby(kept)).toBe("outdated");

    now = 61 * MINUTE;
    const lost = await loadAsGuest();
    expect(lost).toMatchObject({ content: FAILED, games: FAILED });
    expect(describeLobby(lost)).toBe("unavailable");
  });

  it("never shows a player what is meant for guests", async () => {
    now = 59 * MINUTE;
    const lobby = await loadAsPlayer();
    expect(lobby).toMatchObject({
      viewer: "player",
      content: FAILED,
      games: { status: "outdated" },
    });
    // The games are there, so the page is not a failure.
    expect(describeLobby(lobby)).toBe("outdated");
  });
});

// [test:lobby-content/fr-014-start#1]
it("The web application starts while the backend is down", async () => {
  backend.isUp = false;
  const lobby = await loadAsGuest();
  expect(lobby).toMatchObject({ viewer: "guest", content: FAILED, games: FAILED });
  expect(describeLobby(lobby)).toBe("unavailable");
  expect(describeLobby(await loadAsPlayer())).toBe("unavailable");
});

it("has the day of a player, and never that of somebody whose session has ended", async () => {
  const failed = { status: "unavailable" } as const;
  const daily = { quests: failed, calendar: failed, wallet: failed };
  const loadAs = (viewer: LobbyContent["viewer"]) =>
    collectLobby({
      ...sources,
      askForPlayer: () => answer(announce(viewer)),
      daily: () => Promise.resolve(daily),
    });
  const lobby = await loadAs("player");
  expect(lobby.daily).toEqual(daily);
  // The rest of the page is as current as it was.
  expect(describeLobby(lobby)).toBe("current");
  expect((await loadAs("guest")).daily).toBeUndefined();
});

it("is only complete if every section is", async () => {
  const lobby = await loadAsGuest();
  expect(describeLobby(lobby)).toBe("current");
  expect(describeLobby({ ...lobby, tournaments: { status: "unavailable" } })).toBe("outdated");
  expect(describeLobby({ ...lobby, content: { status: "unavailable" } })).toBe("outdated");
});
