import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startProfiles, type TestProfiles } from "./player-profile-support.ts";
import { shippedId } from "./shop-support.ts";

let platform: TestProfiles;
beforeAll(async () => {
  platform = await startProfiles();
});
afterAll(() => platform[Symbol.asyncDispose]());

const read = (accountIds: readonly string[]) =>
  platform.run((tx) => platform.publicPlayers(tx, accountIds, "en"));

// [test:player-profile/fr-017#1]
describe("A list of players", () => {
  it("gets 100 of them with their present appearance at once", async () => {
    const players: string[] = [];
    for (let count = 0; count < 100; count += 1) players.push(await platform.createPlayer());
    const [first = "", second = ""] = players;
    await platform.wear(second, {
      avatarId: shippedId(3),
      frameId: shippedId(4),
      backgroundId: shippedId(5),
    });
    const shown = await read(players);
    expect(shown.size).toBe(100);
    expect(shown.get(first)).toEqual({
      nickname: await platform.nicknameOf(first),
      avatar: {
        name: "Button Fox",
        picture: {
          url: "https://knit-arcade.example/items/button-fox.webp",
          width: 512,
          height: 512,
          alt: "A felt fox with button eyes and a cream collar",
        },
      },
      frame: expect.objectContaining({ name: "Plain Hem" }),
    });
    expect(shown.get(second)?.avatar?.name).toBe("Thimble Mouse");
  });

  it("leaves out those who may not be shown", async () => {
    const [player, blocked, closed] = [
      await platform.createPlayer(),
      await platform.createPlayer(),
      await platform.createPlayer(),
    ];
    await platform.block(blocked);
    await platform.close(closed);
    const shown = await read([player, blocked, closed, randomUUID()]);
    expect([...shown.keys()]).toEqual([player]);
    expect(await read([])).toEqual(new Map());
  });

  it("refuses more than 100, which is a mistake of the caller", async () => {
    await expect(read(Array.from({ length: 101 }, () => randomUUID()))).rejects.toThrow("100");
  });
});
