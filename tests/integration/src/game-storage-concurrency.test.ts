import { afterAll, beforeAll, expect, it } from "vitest";

import { type Browser, describeRefusal, startGameStorage } from "./game-storage-fixture.ts";
import { startTogether } from "./identity/start-identity.ts";

const ROUNDS = 20;

let platform: Awaited<ReturnType<typeof startGameStorage>>;
beforeAll(async () => {
  platform = await startGameStorage();
});
afterAll(() => platform[Symbol.asyncDispose]());

/** Both devices save at the same instant. Returns the answers in the order of their status, and the document afterwards. */
async function saveTogether(devices: readonly Browser[], expectedRevision: number) {
  const [email = ""] = devices.map((device) => device.email);
  const answers = await startTogether(
    platform.database,
    email,
    devices.map(
      (device, index) => () =>
        platform.save(device, { document: { from: index }, expectedRevision }),
    ),
  );
  const winner = answers.findIndex(({ status }) => status === 200);
  const [first, second] = answers.toSorted((one, other) => one.status - other.status);
  const loaded = await platform.load(devices[0] ?? { email, token: "" });
  return { winner, first, second, loaded };
}

type Outcome = Awaited<ReturnType<typeof saveTogether>>;

/** Exactly one succeeds, and the other one gets its document. */
const oneWinner = ({ winner }: Outcome, revision: number) => {
  const current = { revision, document: { from: winner } };
  return {
    first: { status: 200, body: { revision } },
    second: { status: 409, body: { error: { code: "storage_conflict", details: { current } } } },
    loaded: current,
  };
};

// [test:game-storage/fr-003-race#1]
it("Of two saves with the same expected revision at the same instant, one succeeds", async () => {
  const player = await platform.createPlayer();
  const devices = [player, await platform.openElsewhere(player)];
  await platform.saveWell(player, { document: {} });
  for (let round = 1; round <= ROUNDS; round += 1) {
    platform.advance(4000);
    // oxlint-disable-next-line no-await-in-loop -- each round needs the revision of the one before
    const outcome = await saveTogether(devices, round);
    expect(outcome).toMatchObject(oneWinner(outcome, round + 1));
  }
});

// [test:game-storage/fr-003-first#1]
it("Of the first two saves of a player at the same instant, one succeeds with revision 1", async () => {
  for (let round = 1; round <= ROUNDS; round += 1) {
    // oxlint-disable-next-line no-await-in-loop
    const player = await platform.createPlayer();
    // oxlint-disable-next-line no-await-in-loop
    const outcome = await saveTogether([player, player], 0);
    expect(outcome).toMatchObject(oneWinner(outcome, 1));
  }
});

// [test:game-storage/sc-001#1]
it("Two devices change the same document at the same time and lose nothing", async () => {
  const player = await platform.createPlayer();
  const devices = [player, await platform.openElsewhere(player)];
  let conflicts = 0;

  /** Does what a game does: adds each change to the copy that it has, and joins it with the newest document after a conflict. */
  const play = async (device: Browser, index: number): Promise<void> => {
    // Both begin without a document, so the first saves of the two always meet.
    let copy: { revision: number; document: object | null } = { revision: 0, document: null };
    let count = 0;
    while (count < 10) {
      const document = { ...copy.document, [`${index}-${count}`]: true };
      // oxlint-disable-next-line no-await-in-loop -- the next attempt depends on this answer
      const answer = await platform.save(device, { document, expectedRevision: copy.revision });
      if (answer.status === 200) {
        copy = { revision: copy.revision + 1, document };
        count += 1;
        continue;
      }
      const [, code] = describeRefusal(answer);
      if (code === "rate_limited") {
        platform.advance(Number(answer.headers.get("retry-after")) * 1000);
        continue;
      }
      expect(code).toBe("storage_conflict");
      conflicts += 1;
      // oxlint-disable-next-line no-await-in-loop
      copy = await platform.load(device);
    }
  };
  await Promise.all(devices.map(play));
  const { document } = await platform.load(player);
  expect(Object.keys(document ?? {})).toHaveLength(20);
  expect(conflicts).toBeGreaterThan(0);
});
