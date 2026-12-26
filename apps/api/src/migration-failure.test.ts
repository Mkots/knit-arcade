import { describe, expect, it } from "vitest";

import { describeFailure } from "./migration-failure.ts";

const fail = (message: string, code: string) =>
  Object.assign(new Error(message), {
    code,
    table: "player",
    constraint: "player_name",
    detail: "Key (name)=(Ada) already exists.",
    where: "COPY player, line 1",
  });

describe("the failure of a migration", () => {
  it("names the place, and no value of a row", () => {
    const failure = describeFailure(fail('violates unique constraint "player_name"', "23505"));
    expect(failure).toEqual({
      message: 'violates unique constraint "player_name"',
      code: "23505",
      table: "player",
      constraint: "player_name",
    });
    const value = describeFailure(fail('invalid input syntax for type integer: "Ada"', "22P02"));
    expect(JSON.stringify(value)).not.toContain("Ada");
    expect(value).toMatchObject({ code: "22P02", table: "player" });
  });
});
