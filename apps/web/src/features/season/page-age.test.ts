import { expect, test } from "vitest";

import { shareableSeconds } from "./page-age.ts";

const END = "2027-02-01T00:00:00.000Z";
const season = {
  id: "2027-01",
  name: null,
  description: null,
  theme: "classic",
  startsAt: "2027-01-01T00:00:00.000Z",
  endsAt: END,
} as const;

// [test:seasons/fr-021-end#1]
test.each([
  { left: 86_400, seconds: 60 },
  { left: 65, seconds: 60 },
  { left: 64, seconds: 59 },
  { left: 10, seconds: 5 },
  { left: 5.999, seconds: 0 },
  { left: 5, seconds: 0 },
  { left: 0, seconds: 0 },
])(
  "Guest opens the page 10 seconds before the end of the season: with $left seconds left, a copy lives $seconds",
  ({ left, seconds }) => {
    const now = new Date(Date.parse(END) - left * 1000).toISOString();
    expect(shareableSeconds({ now, season })).toBe(seconds);
  },
);
