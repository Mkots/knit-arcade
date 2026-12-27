import { Writable } from "node:stream";

import { expect, it } from "vitest";

import { createLogger } from "./logger.ts";

it("leaves out what PostgreSQL says about the values of a row", () => {
  const lines: string[] = [];
  const logger = createLogger(
    "info",
    new Writable({
      write: (chunk: Buffer, _encoding, done) => {
        lines.push(chunk.toString());
        done();
      },
    }),
  );
  const error = Object.assign(new Error("violates a check"), {
    code: "23514",
    detail: "Failing row contains (purl@example.com)",
    where: "purl@example.com",
  });
  logger.error({ err: error }, "unexpected error");
  expect(lines.join("")).toContain("23514");
  expect(lines.join("")).not.toContain("purl@example.com");
});
