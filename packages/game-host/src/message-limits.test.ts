import { describe, expect, it } from "vitest";

import { checkMessageSize, createCommandGate } from "./message-limits.ts";

const save = (document: object, extra = "") => ({
  method: "storage.save",
  payload: { document, formatVersion: 1, expectedRevision: 0, extra },
});

/** A command with exactly this many bytes. */
const command = (bytes: number) => ({ seq: 1, command: "x".repeat(bytes - 2) });

describe("checkMessageSize", () => {
  it("counts bytes and not letters", () => {
    expect(checkMessageSize("ü".repeat(32_767))).toBeUndefined();
    expect(checkMessageSize("ü".repeat(32_768))).toMatchObject({ code: "message_too_large" });
  });

  it("does not count the document of a save, but everything around it", () => {
    const document = { text: "x".repeat(60_000) };
    expect(checkMessageSize(save(document, "x".repeat(60_000)))).toBeUndefined();
    expect(checkMessageSize(save(document, "x".repeat(66_000)))).toMatchObject({
      code: "message_too_large",
    });
    expect(checkMessageSize({ ...save({ text: "x".repeat(66_000) }), method: "a" })).toMatchObject({
      code: "message_too_large",
    });
  });

  it("refuses what JSON cannot represent", () => {
    expect(checkMessageSize({ at: new Map() })).toMatchObject({ code: "invalid_message" });
  });
});

const start = () => {
  const clock = { now: 0 };
  const gate = createCommandGate(() => clock.now);
  return { clock, gate, send: (seq: number) => gate.decide({ seq, command: {} }, true) };
};

describe("the gate for commands", () => {
  it("counts any second, and not the seconds of a clock", () => {
    const { clock, send } = start();
    const instants = Array.from({ length: 30 }, (_, index) => 500 + index * 30);
    for (const [index, instant] of instants.entries()) {
      clock.now = instant;
      expect(send(index + 1)).toBe("accepted");
    }
    clock.now = 1499;
    expect(send(31)).toMatchObject({ code: "rate_limited", retryAfterMs: 1 });
    clock.now = 1500;
    expect(send(31)).toBe("accepted");
    expect(send(32)).toMatchObject({ code: "rate_limited", retryAfterMs: 30 });
  });

  it("does not count refused and repeated commands", () => {
    const { gate, send } = start();
    for (let index = 0; index < 100; index += 1) {
      expect(gate.decide({ seq: 1, command: {} }, false)).toMatchObject({ code: "not_playing" });
    }
    expect(send(1)).toBe("accepted");
    for (let index = 0; index < 100; index += 1) expect(send(1)).toBe("repeated");
    for (let seq = 2; seq <= 30; seq += 1) expect(send(seq)).toBe("accepted");
  });

  it("measures the command alone", () => {
    const { gate } = start();
    expect(gate.decide(command(4097), true)).toMatchObject({ code: "message_too_large" });
    expect(gate.decide(command(4096), true)).toBe("accepted");
    expect(gate.decide({ seq: 2, command: Number.NaN }, true)).toMatchObject({
      code: "invalid_message",
    });
  });

  it("takes the first number again after the game was loaded again", () => {
    const { gate, send } = start();
    expect(send(5)).toBe("accepted");
    gate.restart();
    expect(send(1)).toBe("accepted");
  });
});
