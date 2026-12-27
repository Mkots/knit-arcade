import {
  editorialPageSchema,
  lobbyContentSchema,
  previewSchema,
  siteSchema,
} from "@knit-arcade/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { describeBanner, describePage, describeTile, startContent } from "./content-support.ts";
import { newId } from "./platform-stand-ins.ts";

let arcade: Awaited<ReturnType<typeof startContent>>;

beforeAll(async () => {
  arcade = await startContent();
});
beforeEach(async () => {
  arcade.setNow("2027-01-10T12:00:00.000Z");
  await arcade.clear();
});
afterAll(() => arcade[Symbol.asyncDispose]());

async function readLobby(headers?: Record<string, string>) {
  const answer = await arcade.get("/lobby", headers);
  expect(answer.status).toBe(200);
  expect(answer.headers.get("cache-control")).toBe("private, no-store");
  return lobbyContentSchema.strict().parse(answer.body);
}
const readBanners = async (headers?: Record<string, string>) =>
  (await readLobby(headers)).banners.map(({ title }) => title);

const openPreview = (token: string) => arcade.get("/preview", { "x-preview-token": token });

async function readSite() {
  const { status, body } = await arcade.get("/site");
  expect(status).toBe(200);
  return siteSchema.strict().parse(body);
}

// [test:lobby-content/fr-002#1]
describe("The lobby has what is announced to its visitor", () => {
  it("separates guests from players of each level, and from players without a known one", async () => {
    await arcade.add("banner", describeBanner("Everybody", { priority: 90 }));
    await arcade.add("banner", describeBanner("Guests", { priority: 80, audience: "guests" }));
    await arcade.add("banner", describeBanner("Players", { priority: 70, audience: "players" }));
    const levels = { from: 10, to: 20 };
    await arcade.add(
      "banner",
      describeBanner("Ten", { priority: 60, audience: "players", levels }),
    );

    expect(await readBanners()).toEqual(["Everybody", "Guests"]);
    expect(await readBanners(arcade.asPlayer(9))).toEqual(["Everybody", "Players"]);
    expect(await readBanners(arcade.asPlayer(10))).toEqual(["Everybody", "Players", "Ten"]);
    expect(await readBanners(arcade.asPlayer(20))).toEqual(["Everybody", "Players", "Ten"]);
    expect(await readBanners(arcade.asPlayer(21))).toEqual(["Everybody", "Players"]);
    expect(await readBanners(arcade.asPlayer("unknown"))).toEqual(["Everybody", "Players"]);
    expect((await readLobby()).viewer).toBe("guest");
    expect((await readLobby(arcade.asPlayer(9))).viewer).toBe("player");
  });

  it("follows the clock, a new version and a withdrawal without a restart", async () => {
    const times = { startsAt: "2027-01-10T12:00:00.000Z", endsAt: "2027-01-10T14:00:00.000Z" };
    const id = await arcade.add("banner", describeBanner("Weekend", times));
    arcade.setNow("2027-01-10T11:59:59.999Z");
    expect(await readBanners()).toEqual([]);
    arcade.setNow("2027-01-10T12:00:00.000Z");
    expect(await readBanners()).toEqual(["Weekend"]);
    arcade.setNow("2027-01-10T14:00:00.000Z");
    expect(await readBanners()).toEqual([]);

    expect(await arcade.publish("banner", id, 2, describeBanner("For ever"))).toEqual(["accepted"]);
    expect(await readBanners()).toEqual(["For ever"]);
    expect(await arcade.publish("banner", id, 3, null)).toEqual(["accepted"]);
    expect(await readBanners()).toEqual([]);
    expect(await arcade.publish("banner", id, 4, describeBanner("Again"))).toEqual(["accepted"]);
    expect(await readBanners()).toEqual(["Again"]);
  });

  it("has at most four promo tiles, and keeps the version in force after a refusal", async () => {
    const id = await arcade.add("promotion", describeTile("Tile 1", { priority: 100 }));
    for (const number of [2, 3, 4, 5]) {
      await arcade.add("promotion", describeTile(`Tile ${number}`, { priority: 100 - number }));
    }
    const wrong = describeTile("x".repeat(41), {
      endsAt: "2027-01-01T00:00:00.000Z",
      startsAt: "2027-01-01T00:00:00.000Z",
    });
    const [code] = await arcade.publish("promotion", id, 2, wrong);
    expect(code).toBe("definition_refused");
    const { promotions } = await readLobby();
    expect(promotions.map(({ title }) => title)).toEqual(["Tile 1", "Tile 2", "Tile 3", "Tile 4"]);
    expect(promotions[0]?.picture.url).toBe("https://assets.example/media/public/cms/wool.webp");
  });
});

// [test:lobby-content/fr-006#1]
describe("A banner with an address of another site as its target is refused", () => {
  it("accepts only places inside of the platform", async () => {
    const targets = [
      { kind: "url", id: "https://example.com" },
      { kind: "place", id: "https://example.com" },
      { kind: "place", id: "account" },
      { kind: "page", id: "help" },
      "https://example.com",
    ];
    for (const target of targets) {
      const answer = await arcade.publish("banner", newId(), 1, describeBanner("Away", { target }));
      expect(answer[0]).toBe("definition_refused");
      expect(answer[1]).toMatch(/^target/);
    }
    expect(await readBanners()).toEqual([]);
  });

  it("leads to the address of each kind of target", async () => {
    const tournament = newId();
    arcade.offeredGames.add("memory-grid");
    arcade.openTournaments.add(tournament);
    const page = await arcade.add("page", describePage("help", "Help"));
    const targets = [
      { kind: "game", id: "memory-grid" },
      { kind: "tournament", id: tournament },
      { kind: "page", id: page },
      { kind: "place", id: "rewards" },
    ];
    for (const [index, target] of targets.entries()) {
      await arcade.add("banner", describeBanner(target.kind, { target, priority: 50 - index }));
    }
    const { banners } = await readLobby();
    expect(banners.map(({ target }) => target)).toEqual([
      { kind: "game", path: "/games/memory-grid" },
      { kind: "tournament", path: `/tournaments/${tournament}` },
      { kind: "page", path: "/pages/help" },
      { kind: "place", path: "/rewards" },
    ]);
  });
});

// [test:lobby-content/fr-003#1]
it("shows the first five of six banners by priority, range, start and identifier", async () => {
  const players = { audience: "players", priority: 50 };
  const startsAt = "2027-01-10T10:00:00.000Z";
  const levels = { from: 1, to: 10 };
  await arcade.add("banner", describeBanner("Lowest priority", { ...players, priority: 49 }));
  const twins = [
    await arcade.add("banner", describeBanner("Twin A", players)),
    await arcade.add("banner", describeBanner("Twin B", players)),
  ].map((id, index) => ({ id, title: index === 0 ? "Twin A" : "Twin B" }));
  await arcade.add("banner", describeBanner("Started", { ...players, startsAt }));
  await arcade.add("banner", describeBanner("Few levels", { ...players, levels }));
  await arcade.add("banner", describeBanner("Highest priority", { ...players, priority: 51 }));

  const byIdentifier = twins.toSorted((one, other) => (one.id < other.id ? -1 : 1));
  const expected = [
    "Highest priority",
    "Few levels",
    "Started",
    ...byIdentifier.map(({ title }) => title),
  ];
  expect(await readBanners(arcade.asPlayer(5))).toEqual(expected);
  expect(await readBanners(arcade.asPlayer(5))).toEqual(expected);
});

// [test:lobby-content/fr-006-replacement#1]
it("replaces the first of six banners when it leads to a cancelled tournament", async () => {
  const tournament = newId();
  arcade.openTournaments.add(tournament);
  const target = { kind: "tournament", id: tournament };
  await arcade.add("banner", describeBanner("Banner 1", { target, priority: 100 }));
  for (const number of [2, 3, 4, 5, 6]) {
    await arcade.add("banner", describeBanner(`Banner ${number}`, { priority: 100 - number }));
  }
  const inOrder = [1, 2, 3, 4, 5, 6].map((number) => `Banner ${number}`);
  expect(await readBanners()).toEqual(inOrder.slice(0, 5));
  arcade.openTournaments.clear();
  expect(await readBanners()).toEqual(inOrder.slice(1));
});

// [test:lobby-content/fr-015#1]
describe("A page is published, replaced and withdrawn, and the footer follows", () => {
  it("answers with the version in force only, and lists it for the footer", async () => {
    expect((await arcade.get("/pages/help")).status).toBe(404);
    const id = await arcade.add("page", describePage("help", "Help"));
    arcade.setNow("2027-01-10T13:00:00.000Z");
    expect(await arcade.publish("page", id, 2, describePage("help", "More help"))).toEqual([
      "accepted",
    ]);

    const { status, body } = await arcade.get("/pages/help");
    expect(status).toBe(200);
    expect(editorialPageSchema.strict().parse(body)).toEqual({
      slug: "help",
      title: "More help",
      description: "About More help",
      blocks: [{ kind: "paragraph", content: [{ text: "The text of More help" }] }],
      updatedAt: "2027-01-10T13:00:00.000Z",
    });
    expect((await readSite()).pages).toEqual([
      { slug: "help", title: "More help", updatedAt: "2027-01-10T13:00:00.000Z" },
    ]);

    await arcade.publish("page", id, 3, null);
    expect((await arcade.get("/pages/help")).status).toBe(404);
    expect((await readSite()).pages).toEqual([]);
  });

  it("refuses another address for the same page, also after its withdrawal", async () => {
    const id = await arcade.add("page", describePage("help", "Help"));
    const refused = ["definition_refused", "slug not_changeable"];
    expect(await arcade.publish("page", id, 2, describePage("support", "Help"))).toEqual(refused);
    await arcade.publish("page", id, 2, null);
    expect(await arcade.publish("page", id, 3, describePage("support", "Help"))).toEqual(refused);
    expect(await arcade.publish("page", id, 3, describePage("help", "Help"))).toEqual(["accepted"]);
  });

  it("gives the address of a withdrawn page to another one", async () => {
    const id = await arcade.add("page", describePage("help", "Old"));
    await arcade.publish("page", id, 2, null);
    await arcade.add("page", describePage("help", "New"));
    expect(await arcade.publish("page", id, 3, describePage("help", "Old"))).toEqual([
      "definition_refused",
      "slug not_unique",
    ]);
  });
});

// [test:lobby-content/fr-015-taken#1]
it("accepts one of two pages that are published for the address help at the same time", async () => {
  const answers = await Promise.all(
    ["One", "Two"].map((title) => arcade.publish("page", newId(), 1, describePage("help", title))),
  );
  expect(answers).toContainEqual(["accepted"]);
  expect(answers).toContainEqual(["definition_refused", "slug not_unique"]);
  expect((await readSite()).pages).toHaveLength(1);
});

// [test:lobby-content/fr-021#1]
it("gives every page the notice, the contact address and the season, and works without them", async () => {
  const endsAt = "2027-02-01T00:00:00.000Z";
  expect(await readSite()).toEqual({
    notice: null,
    contactAddress: null,
    shareImage: null,
    season: { id: "2027-01", name: null, theme: "classic", endsAt },
    pages: [],
  });
  const season = { seasonId: "2027-01", name: { en: "Frost" }, theme: "winter" };
  expect((await arcade.publishSeason(season)).status).toBe(200);
  const document = {
    notice: { en: "Back at noon" },
    contactEmail: "purl@knit-arcade.example",
    sharePicture: null,
  };
  expect((await arcade.publishSettings(1, document)).status).toBe(200);
  expect(await readSite()).toEqual({
    notice: "Back at noon",
    contactAddress: "purl@knit-arcade.example",
    shareImage: null,
    season: { id: "2027-01", name: "Frost", theme: "winter", endsAt },
    pages: [],
  });
});

// [test:lobby-content/fr-020-expired#1]
describe("A preview link is opened after 9 and after 11 minutes", () => {
  const createdSchema = z.object({ url: z.url(), expiresAt: z.iso.datetime() });

  async function createPreview(kind: string, document: object) {
    const answer = await arcade.preview(kind, newId(), document);
    expect(answer.status).toBe(201);
    const { url, expiresAt } = createdSchema.parse(answer.body);
    expect(expiresAt).toBe("2027-01-10T12:10:00.000Z");
    expect(url).toMatch(/^https:\/\/knit-arcade\.example\/preview\/[\w-]{43}$/);
    return url.slice(url.lastIndexOf("/") + 1);
  }

  it("shows the draft for 10 minutes, without its conditions and without publishing it", async () => {
    const change = { audience: "players", startsAt: "2028-01-01T00:00:00.000Z" };
    const token = await createPreview("banner", describeBanner("Draft", change));
    arcade.setNow("2027-01-10T12:09:00.000Z");
    const { status, body } = await openPreview(token);
    expect(status).toBe(200);
    expect(previewSchema.parse(body)).toMatchObject({
      kind: "banner",
      content: { title: "Draft" },
    });
    expect(await readBanners(arcade.asPlayer(1))).toEqual([]);

    arcade.setNow("2027-01-10T12:11:00.000Z");
    expect((await openPreview(token)).status).toBe(404);
  });

  it("answers a changed and a missing link like a missing address", async () => {
    const token = await createPreview("page", describePage("help", "Draft"));
    const changed = (token.startsWith("A") ? "B" : "A") + token.slice(1);
    expect((await openPreview(token)).status).toBe(200);
    expect((await openPreview(changed)).status).toBe(404);
    expect((await arcade.get("/preview")).status).toBe(404);
    expect((await arcade.get("/pages/help")).status).toBe(404);
    expect((await readSite()).pages).toEqual([]);
  });

  it("refuses a draft that could not be published, with the same reasons", async () => {
    await arcade.add("page", describePage("help", "Help"));
    const taken = await arcade.preview("page", newId(), describePage("help", "Draft"));
    expect(arcade.describeAnswer(taken)).toEqual(["definition_refused", "slug not_unique"]);
    const long = await arcade.preview("banner", newId(), describeBanner("x".repeat(61)));
    expect(arcade.describeAnswer(long)).toEqual(["definition_refused", "title.en too_long"]);
  });

  it("removes what expired with the next preview", async () => {
    await createPreview("promotion", describeTile("Draft"));
    arcade.setNow("2027-01-11T12:00:00.000Z");
    await arcade.preview("promotion", newId(), describeTile("Next"));
    expect(await arcade.countPreviews()).toBe(1);
  });
});
