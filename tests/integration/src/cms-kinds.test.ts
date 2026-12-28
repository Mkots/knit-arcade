import { ITEM_LEVELS, SETTINGS_ID } from "@knit-arcade/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createPlatformKinds,
  itemIds,
  kinds,
  readExample,
  spareItemId,
  utcDay,
} from "./cms-examples.ts";
import {
  createPng,
  type Environment,
  type Person,
  readPublication,
  readPublications,
  readSaved,
  readUploaded,
  startEnvironment,
  upload,
} from "./cms-support.ts";
import { GAME_ORIGIN } from "./game-catalog-support.ts";
import { createCaller, newId, pathOf, readError } from "./platform-stand-ins.ts";
import { describeItem } from "./shop-support.ts";

const takenOverSchema = z.object({ takenOver: z.number() });
const entriesSchema = z.object({
  entries: z.array(z.object({ id: z.string(), version: z.number(), document: z.json() })),
});

const shippedId = newId();
let environment: Environment;
let mara: Person;
let caller: ReturnType<typeof createCaller>;

beforeAll(async () => {
  environment = await startEnvironment({
    platformKinds: createPlatformKinds(),
  });
  mara = await environment.signIn("Owner", "Mara");
  caller = createCaller(environment.platform.url, environment.proofs);
  await Promise.all(
    [...itemIds, spareItemId].map((id) => caller.publish("item", id, 1, describeItem())),
  );
  await takeOver("items");
});
afterAll(async () => environment[Symbol.asyncDispose]());

const readInForce = async (kind: string, id: string) => {
  const { body } = await caller.send("GET", `${pathOf(kind)}?id=${id}`);
  return entriesSchema.parse(body).entries[0];
};
const takeOver = async (collection: string) =>
  takenOverSchema.parse((await mara.write("POST", `/${collection}/take-over`)).body).takenOver;

describe("the kinds of documents", () => {
  // [test:content-management/fr-012#1]
  it.each(kinds)(
    "of $slug can be taken over, edited and published",
    async ({ kind, slug, onlyId }) => {
      const { inForce, first, second } = readExample(slug);
      const id = onlyId ?? newId();
      expect((await caller.publish(kind, id, 4, inForce)).status).toBe(200);
      expect(await takeOver(slug)).toBe(1);
      expect(await takeOver(slug)).toBe(0);
      expect((await mara.read(`/${slug}/${id}?depth=0`)).body).toMatchObject({ version: 4 });
      expect(await readPublications(mara, id)).toMatchObject([{ state: "accepted", version: 4 }]);

      const saved = readSaved(await mara.save(slug, id, { version: 4, ...first }));
      expect(saved.version).toBe(5);
      expect(readPublication(await mara.publish(slug, id, 5))).toMatchObject({
        state: "accepted",
        reasons: [],
      });
      readSaved(await mara.save(slug, id, { version: 5, ...second }));
      expect(readPublication(await mara.publish(slug, id, 6)).state).toBe("accepted");
      expect(await readInForce(kind, id)).toMatchObject({ version: 6 });

      // What was not changed is still exactly the same.
      const changed = new Set([...Object.keys(first), ...Object.keys(second)]);
      const kept = Object.entries(inForce).filter(([name]) => !changed.has(name));
      expect((await readInForce(kind, id))?.document).toMatchObject(Object.fromEntries(kept));
    },
  );

  it("can be duplicated into a new draft, unless there is exactly one", async () => {
    const { id } = readSaved(await mara.create("game-categories", { name: "Hats", position: 1 }));
    await mara.save("game-categories", id, { version: 1, name: "Tall hats" });
    const copy = await mara.write("POST", `/game-categories/${id}/duplicate?depth=0`, {});
    const duplicate = readSaved(copy);
    expect(duplicate.version).toBe(1);
    expect(duplicate.id).not.toBe(id);
    expect(copy.body).toMatchObject({ doc: { name: "Tall hats", position: 1 } });
    readSaved(
      await mara.save("game-categories", duplicate.id, { version: 1, categoryId: "tall-hats" }),
    );
    expect(readPublication(await mara.publish("game-categories", duplicate.id, 2)).state).toBe(
      "accepted",
    );

    const other = await mara.write("POST", `/settings/${SETTINGS_ID}/duplicate`, {});
    expect(other.status).toBeGreaterThanOrEqual(400);
  });

  // [test:content-management/fr-012-shipped#1]
  it("keep the picture of a shipped document until another one is chosen", async () => {
    const { picture } = describeItem();
    await caller.publish("item", shippedId, 1, describeItem());
    expect(await takeOver("items")).toBe(1);

    readSaved(await mara.save("items", shippedId, { version: 1, name: "Warm cap" }));
    expect(readPublication(await mara.publish("items", shippedId, 2)).state).toBe("accepted");
    expect(await readInForce("item", shippedId)).toMatchObject({
      version: 2,
      document: { name: { en: "Warm cap" }, picture },
    });

    // A copy is another document, to which this picture does not belong.
    const copy = readSaved(await mara.write("POST", `/items/${shippedId}/duplicate?depth=0`, {}));
    expect(readPublication(await mara.publish("items", copy.id, 1))).toMatchObject({
      state: "refused",
      reasons: [{ field: "picture", code: "required" }],
    });

    const own = readUploaded(await upload(mara, createPng(512, 512), { alt: "Mine" }));
    readSaved(await mara.save("items", shippedId, { version: 2, picture: own.id }));
    expect(readPublication(await mara.publish("items", shippedId, 3))).toMatchObject({
      state: "accepted",
      reasons: [],
    });
    expect(await readInForce("item", shippedId)).toMatchObject({
      document: { picture: { path: own.path } },
    });
  });

  it("are not overwritten by what is in force", async () => {
    const { id } = readSaved(await mara.create("items", { name: "Draft" }));
    await caller.publish("item", id, 9, describeItem());
    const withdrawn = newId();
    await caller.publish("item", withdrawn, 1, describeItem());
    await caller.publish("item", withdrawn, 2, null);
    expect(await takeOver("items")).toBe(0);
    expect((await mara.read(`/items/${id}`)).body).toMatchObject({ version: 1, name: "Draft" });
    expect((await mara.read(`/items/${withdrawn}`)).status).toBe(404);
  });

  it("are all taken over, however many there are", async () => {
    const ids = Array.from({ length: 60 }, newId);
    await Promise.all(ids.map((id) => caller.publish("item", id, 1, describeItem())));
    expect(await takeOver("items")).toBe(60);
  });

  it("are only taken over with the right to edit, and while the platform answers", async () => {
    const support = await environment.signIn("Support");
    expect((await support.write("POST", "/items/take-over")).status).toBe(403);
    expect((await environment.send("/items/take-over", { method: "POST" })).status).toBe(403);
    environment.line.set("silent");
    expect((await mara.write("POST", "/items/take-over")).status).toBe(503);
    environment.line.set("open");
  });

  // [test:content-management/fr-013#1]
  it.each(kinds)(
    "of $slug are refused by the platform with an amount of the economy",
    async ({ kind, slug, onlyId }) => {
      const id = onlyId ?? newId();
      const { inForce, other: valid = inForce } = readExample(slug);
      const before = await readInForce(kind, id);
      for (const amount of ["price", "beads", "multiplier", "limit"]) {
        const refused = await caller.publish(kind, id, 50, { ...valid, [amount]: 500 });
        expect(refused.status).toBe(422);
        expect(readError(refused.body).details).toMatchObject({
          reasons: [{ field: amount, code: "unknown_field" }],
        });
      }
      expect(await readInForce(kind, id)).toEqual(before);
    },
  );

  it("refuse a value outside of a closed list, and nothing that the form does not have", async () => {
    const refused = await caller.publish("item", newId(), 1, {
      ...describeItem(),
      rarity: "unheard-of",
    });
    expect(readError(refused.body).details).toMatchObject({
      reasons: [{ field: "rarity", code: "not_in_list" }],
    });
    expect((await mara.create("items", { name: "Hat", rarity: "unheard-of" })).status).toBe(400);
    const values = { categoryId: "hats", name: "Hats", position: 1, price: 5 };
    const created = readSaved(await mara.create("game-categories", values));
    expect(readPublication(await mara.publish("game-categories", created.id, 1)).state).toBe(
      "accepted",
    );
    expect((await readInForce("game-category", created.id))?.document).not.toHaveProperty("price");
  });

  it("can be empty in the settings", async () => {
    const { body } = await mara.read(`/settings/${SETTINGS_ID}?depth=0`);
    const { version } = z.object({ version: z.number() }).parse(body);
    const empty = { contactEmail: "", notice: "  ", sharePicture: null, sharePictureKept: null };
    readSaved(await mara.save("settings", SETTINGS_ID, { version, ...empty }));
    const published = await mara.publish("settings", SETTINGS_ID, version + 1);
    expect(readPublication(published).state).toBe("accepted");
    expect((await readInForce("settings", SETTINGS_ID))?.document).toEqual({
      contactEmail: null,
      notice: null,
      sharePicture: null,
    });
  });

  it("dress a month from an empty form, with pictures that are only decoration", async () => {
    const wool = readUploaded(await upload(mara, createPng(60, 40), { alt: "Wool" }));
    const { id } = readSaved(await mara.create("calendars", {}));
    const missing = readPublication(await mara.publish("calendars", id, 1));
    expect(missing.state).toBe("refused");
    expect(missing.reasons?.map(({ field }) => field).toSorted()).toEqual([
      "description",
      "month",
      "picture",
      "title",
    ]);

    const values = {
      month: "2027-04",
      title: "Spring Wool",
      description: "Lighter threads.",
      picture: wool.id,
    };
    const dayOf = (day: number) => ({ entry: { day, picture: wool.id } });
    readSaved(
      await mara.save("calendars", id, { version: 1, ...values, days: [dayOf(1), dayOf(31)] }),
    );
    expect(readPublication(await mara.publish("calendars", id, 2))).toMatchObject({
      state: "refused",
      reasons: [{ field: "days.1.day", code: "out_of_range" }],
    });
    readSaved(await mara.save("calendars", id, { version: 2, days: [dayOf(30)] }));
    expect(readPublication(await mara.publish("calendars", id, 3)).state).toBe("accepted");
    const picture = { path: wool.path, alt: null };
    expect((await readInForce("calendar", id))?.document).toMatchObject({
      picture,
      days: [{ day: 30, text: null, picture }],
    });

    const copy = readSaved(await mara.write("POST", `/calendars/${id}/duplicate?depth=0`, {}));
    expect(readPublication(await mara.publish("calendars", copy.id, 1))).toMatchObject({
      state: "refused",
      reasons: [{ field: "month", code: "not_unique" }],
    });
  });

  it("give each level its item, and name the levels without one", async () => {
    const [first = "", ...others] = itemIds;
    const { id } = readSaved(
      await mara.create("level-tracks", { title: "Short", items: { level5: first } }),
    );
    const short = readPublication(await mara.publish("level-tracks", id, 1));
    expect(short.state).toBe("refused");
    expect(short.reasons).toHaveLength(11);
    expect(short.reasons).toContainEqual({
      field: "items",
      code: "level_missing",
      message: "The item for level 60 is missing",
    });

    const rest = others.map((itemId, index) => [`level${ITEM_LEVELS[index + 1]}`, itemId]);
    const items = { level5: first, ...Object.fromEntries(rest) };
    readSaved(
      await mara.save("level-tracks", id, { version: 1, items: { ...items, level60: first } }),
    );
    expect(readPublication(await mara.publish("level-tracks", id, 2))).toMatchObject({
      state: "refused",
      reasons: [{ field: "items.11.itemId", code: "item_repeated" }],
    });
    readSaved(await mara.save("level-tracks", id, { version: 2, items }));
    expect(readPublication(await mara.publish("level-tracks", id, 3)).state).toBe("accepted");
    expect((await readInForce("level-track", id))?.document).toEqual({
      title: "Short",
      items: ITEM_LEVELS.map((level, index) => ({ level, itemId: itemIds[index] })),
    });
  });

  it("give a tournament its games, window and entry, or name what is wrong", async () => {
    const wool = readUploaded(await upload(mara, createPng(60, 40), { alt: "A cup of felt" }));
    const { id } = readSaved(await mara.create("tournaments", { name: "Night of pairs" }));
    const empty = readPublication(await mara.publish("tournaments", id, 1));
    expect(empty.state).toBe("refused");
    const missing = empty.reasons?.map(({ field }) => field) ?? [];
    for (const field of ["kind", "gameIds", "startsAt", "endsAt", "entryBeads"]) {
      expect(missing).toContain(field);
    }

    const values = {
      picture: wool.id,
      kind: "daily",
      gameIds: ["memory-grid", "unheard-of"],
      startsAt: utcDay(3),
      endsAt: utcDay(4),
      entryBeads: 200,
    };
    readSaved(await mara.save("tournaments", id, { version: 1, ...values, endsAt: utcDay(5) }));
    expect(readPublication(await mara.publish("tournaments", id, 2))).toMatchObject({
      state: "refused",
      reasons: [{ field: "endsAt", code: "wrong_length" }],
    });
    readSaved(await mara.save("tournaments", id, { version: 2, ...values }));
    expect(readPublication(await mara.publish("tournaments", id, 3))).toMatchObject({
      state: "refused",
      reasons: [{ field: "gameIds.1", code: "unknown_reference" }],
    });
    readSaved(await mara.save("tournaments", id, { version: 3, gameIds: ["memory-grid"] }));
    expect(readPublication(await mara.publish("tournaments", id, 4)).state).toBe("accepted");
    expect((await readInForce("tournament", id))?.document).toMatchObject({
      ...values,
      name: { en: "Night of pairs" },
      description: null,
      picture: { path: wool.path, alt: { en: "A cup of felt" } },
      gameIds: ["memory-grid"],
    });
  });

  it("give an achievement its period and thresholds, or name what is wrong", async () => {
    const { id } = readSaved(await mara.create("achievements", { title: "Pairs of the week" }));
    const empty = readPublication(await mara.publish("achievements", id, 1));
    expect(empty.state).toBe("refused");
    const missing = empty.reasons?.map(({ field }) => field) ?? [];
    for (const field of ["metric", "period", "thresholds.gold"]) expect(missing).toContain(field);

    const [startsOn, endsOn] = [utcDay(3).slice(0, 10), utcDay(10).slice(0, 10)];
    const values = {
      description: "Find pairs.",
      sortOrder: 0,
      metric: "best_performance",
      gameId: "memory-grid",
      period: { kind: "window", startsOn, endsOn },
      thresholds: { bronze: 300, silver: 600, gold: 500 },
    };
    readSaved(await mara.save("achievements", id, { version: 1, ...values }));
    expect(readPublication(await mara.publish("achievements", id, 2))).toMatchObject({
      state: "refused",
      reasons: [{ field: "thresholds.gold", code: "out_of_range" }],
    });
    const thresholds = { bronze: 300, silver: 600, gold: 900 };
    readSaved(await mara.save("achievements", id, { version: 2, thresholds }));
    expect(readPublication(await mara.publish("achievements", id, 3)).state).toBe("accepted");
    expect((await readInForce("achievement", id))?.document).toEqual({
      ...values,
      title: { en: "Pairs of the week" },
      description: { en: "Find pairs." },
      picture: null,
      minimumPerformance: null,
      thresholds,
    });

    // The days of a window that somebody gave up stay in the form, and not in the document.
    const copy = readSaved(await mara.write("POST", `/achievements/${id}/duplicate?depth=0`, {}));
    const period = { kind: "season", startsOn, endsOn };
    readSaved(await mara.save("achievements", copy.id, { version: 1, period }));
    expect(readPublication(await mara.publish("achievements", copy.id, 2)).state).toBe("accepted");
    expect((await readInForce("achievement", copy.id))?.document).toMatchObject({
      period: { kind: "season" },
    });
  });

  it("give a kind of quests its text, and switch it off", async () => {
    const values = { kind: "rare_game", text: "Reach {target} points" };
    const { id } = readSaved(await mara.create("quest-templates", values));
    expect(readPublication(await mara.publish("quest-templates", id, 1))).toMatchObject({
      state: "refused",
      reasons: [{ field: "text.en", code: "placeholder_missing" }],
    });
    const text = "Play {game} {target} times";
    readSaved(await mara.save("quest-templates", id, { version: 1, text }));
    expect(readPublication(await mara.publish("quest-templates", id, 2)).state).toBe("accepted");
    // A new template is on, without a click.
    expect((await readInForce("quest-template", id))?.document).toEqual({
      kind: "rare_game",
      enabled: true,
      text: { en: text },
    });
    readSaved(await mara.save("quest-templates", id, { version: 2, enabled: false }));
    expect(readPublication(await mara.publish("quest-templates", id, 3)).state).toBe("accepted");
    expect((await readInForce("quest-template", id))?.document).toMatchObject({ enabled: false });
  });

  it("give a season its character, and name what the platform does not allow", async () => {
    const { id } = readSaved(await mara.create("seasons", { seasonId: "2999-03", name: "Me" }));
    const { state, reasons } = readPublication(await mara.publish("seasons", id, 1));
    expect(state).toBe("refused");
    expect(reasons?.map(({ field }) => field).toSorted()).toEqual(["name.en", "theme"]);

    const values = { name: "Spring Threads", theme: "spring", levelTrackId: newId() };
    readSaved(await mara.save("seasons", id, { version: 1, ...values }));
    expect(readPublication(await mara.publish("seasons", id, 2))).toMatchObject({
      state: "refused",
      reasons: [{ field: "levelTrackId", code: "unknown_reference" }],
    });
    readSaved(await mara.save("seasons", id, { version: 2, levelTrackId: null }));
    expect(readPublication(await mara.publish("seasons", id, 3)).state).toBe("accepted");
    expect((await readInForce("season", id))?.document).toEqual({
      seasonId: "2999-03",
      name: { en: "Spring Threads" },
      description: null,
      theme: "spring",
      levelTrackId: null,
    });

    readSaved(await mara.save("seasons", id, { version: 3, seasonId: "2999-04" }));
    expect(readPublication(await mara.publish("seasons", id, 4))).toMatchObject({
      state: "refused",
      reasons: [{ field: "seasonId", code: "not_changeable" }],
    });
  });

  it("bring a game with its pictures from an empty form into force, or name what is missing", async () => {
    const category = readSaved(
      await mara.create("game-categories", { categoryId: "puzzles", name: "Puzzles", position: 5 }),
    );
    await mara.publish("game-categories", category.id, 1);
    const landscape = readUploaded(await upload(mara, createPng(16, 9), { alt: "Cards of felt" }));
    const square = readUploaded(await upload(mara, createPng(9, 9), { decorative: true }));
    const unnamed = readUploaded(await upload(mara, createPng(16, 9)));

    const { id } = readSaved(await mara.create("games", { title: "Memory Grid" }));
    const empty = readPublication(await mara.publish("games", id, 1));
    expect(empty.state).toBe("refused");
    const missing = empty.reasons?.map(({ field, code }) => `${field} ${code}`) ?? [];
    expect(missing).toContain("gameId required");
    expect(missing).toContain("state required");
    expect(missing).toContain("cover.square required");
    expect(missing).toContain("module.id required");
    expect(missing.some((reason) => reason.startsWith("title"))).toBe(false);

    const values = {
      gameId: " memory-grid ",
      state: "published",
      categoryId: "puzzles",
      position: 20,
      shortDescription: "Find the pairs.",
      description: "One.\n\nTwo.",
      controls: "Turn two cards.",
      inputs: ["keyboard", "touch"],
      cover: { landscape: landscape.id, square: square.id },
      screenshots: [{ entry: landscape.id }, { entry: unnamed.id }],
      entryUrl: `${GAME_ORIGIN}/memory-grid/`,
      protocolVersions: [1],
      capabilities: ["diagnostics"],
      module: { identifier: "memory-grid", major: 1 },
      maxScore: 500,
      minDurationSeconds: 0,
    };
    readSaved(await mara.save("games", id, { version: 1, ...values }));
    const undescribed = readPublication(await mara.publish("games", id, 2));
    expect(undescribed.reasons).toMatchObject([{ field: "screenshots.1.alt", code: "required" }]);

    const screenshots = [{ entry: landscape.id }];
    readSaved(await mara.save("games", id, { version: 2, screenshots }));
    expect(readPublication(await mara.publish("games", id, 3))).toMatchObject({
      state: "accepted",
      version: 3,
    });
    const cover = { path: landscape.path, width: 16, height: 9, alt: { en: "Cards of felt" } };
    expect((await readInForce("game", id))?.document).toMatchObject({
      gameId: "memory-grid",
      title: { en: "Memory Grid" },
      description: { en: "One.\n\nTwo." },
      cover: { landscape: cover, square: { path: square.path, alt: null } },
      screenshots: [cover],
      inputs: ["keyboard", "touch"],
      module: { id: "memory-grid", major: 1 },
    });
  });
});
