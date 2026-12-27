import { randomUUID } from "node:crypto";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { pass, startPlayStandIn } from "./stand-ins.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type StandIn = ReturnType<typeof startPlayStandIn>;

function openDemo({ openPage }: StandIn, address: string) {
  const page = openPage(address);
  page.hello();
  return page;
}

function openDemos(standIn: StandIn, count: number, firstAddress = 0) {
  return Array.from({ length: count }, (_, index) =>
    openDemo(standIn, `192.0.2.${firstAddress + Math.floor(index / 5)}`),
  );
}

const openPaid = ({ openPaid: open }: StandIn, count: number) =>
  Array.from({ length: count }, () => open("start", { sid: randomUUID() }));

// [test:game-server/fr-009#1]
it("refuses the sixth demo of an address and the 31st of all, and still starts a paid session", async () => {
  const standIn = startPlayStandIn();
  const own = openDemos(standIn, 5);
  const sixth = openDemo(standIn, "192.0.2.0");
  expect([sixth.bye(), sixth.closedWith()]).toEqual(["demo_limit", 4429]);
  openDemos(standIn, 25, 1);
  expect(openDemo(standIn, "198.51.100.1").bye()).toBe("demo_limit");

  const [paid] = openPaid(standIn, 1);
  await pass();
  expect(paid?.ofType("welcome")).toHaveLength(1);
  expect(own.every((page) => page.closedWith() === undefined)).toBe(true);

  // A place is free as soon as its demo is over.
  own[0]?.lose();
  await pass();
  expect(openDemo(standIn, "192.0.2.0").bye()).toBeUndefined();
});

it("refuses the 151st session before it is reported, and takes one when another has ended", async () => {
  const standIn = startPlayStandIn();
  openDemos(standIn, 30);
  const paid = openPaid(standIn, 120);
  await pass();
  expect(paid.every((page) => page.ofType("welcome").length === 1)).toBe(true);
  const [refused] = openPaid(standIn, 1);
  await pass();
  expect([refused?.bye(), refused?.closedWith()]).toEqual(["server_full", 4429]);
  expect(openDemo(standIn, "198.51.100.1").bye()).toBe("server_full");
  expect(standIn.platform.ofKind("start")).toHaveLength(120);

  paid[0]?.send({ type: "exit" });
  await pass();
  const [next] = openPaid(standIn, 1);
  await pass();
  expect(next?.ofType("welcome")).toHaveLength(1);
});

it("keeps the place of a session that waits for its confirmation or its player", async () => {
  const standIn = startPlayStandIn();
  const pages = openPaid(standIn, 149);
  await pass();
  standIn.platform.answer = () => new Promise(() => undefined);
  pages.push(...openPaid(standIn, 1));
  for (const page of pages) page.lose();
  await pass();
  expect(openPaid(standIn, 1)[0]?.bye()).toBe("server_full");
});
