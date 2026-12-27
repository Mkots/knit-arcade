import { describe, expect, it } from "vitest";

import { decideCaching, hideVisitor } from "./cache-policy.ts";

const PRIVATE = { "cache-control": "private, no-store" };
const forGuest = { hasSession: false, status: 200, sharedSeconds: "60" };

const shared = (sharedSeconds: string) => decideCaching({ ...forGuest, sharedSeconds });

describe("Who may keep an answer", () => {
  it("lets others keep a page for guests for as long as it says, and for a minute at most", () => {
    expect(shared("60")).toEqual({ "cache-control": "public, max-age=60", vary: "Cookie" });
    expect(shared("7")).toEqual({ "cache-control": "public, max-age=7", vary: "Cookie" });
    expect(shared("3600")).toEqual({ "cache-control": "public, max-age=60", vary: "Cookie" });
    for (const seconds of ["0", "-1", "0.5", "soon", ""]) expect(shared(seconds)).toEqual(PRIVATE);
  });

  it("keeps everything else private", () => {
    expect(decideCaching({ ...forGuest, hasSession: true })).toEqual(PRIVATE);
    expect(decideCaching({ ...forGuest, sharedSeconds: null })).toEqual(PRIVATE);
    for (const status of [302, 404, 500, 503]) {
      expect(decideCaching({ ...forGuest, status })).toEqual(PRIVATE);
    }
  });
});

describe("What the page of a guest gets to know", () => {
  const headers = { cookie: "theme=dark", "accept-language": "de", "user-agent": "Test" };
  const create = (path: string, method = "GET") =>
    new Request(`https://knit-arcade.example${path}`, { method, headers });

  it("is the address, and nothing about the visitor", () => {
    const hidden = hideVisitor(create("/games?category=arcade"), false);
    expect(hidden.url).toBe("https://knit-arcade.example/games?category=arcade");
    expect([...hidden.headers]).toEqual([["accept", "text/html"]]);
    expect(hideVisitor(create("/", "HEAD"), false).method).toBe("HEAD");
  });

  it("does not concern players, actions and requests of scripts", () => {
    const untouched = [create("/api/v1/account"), create("/_serverFn/1"), create("/", "POST")];
    for (const request of untouched) expect(hideVisitor(request, false)).toBe(request);
    const ofPlayer = create("/");
    expect(hideVisitor(ofPlayer, true)).toBe(ofPlayer);
  });
});
