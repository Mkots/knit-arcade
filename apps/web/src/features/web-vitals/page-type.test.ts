import { describe, expect, it } from "vitest";

import { readRoutes } from "../../generated-routes.ts";
import { findPageType, PAGES, ROUTES_WITHOUT_TYPE } from "./page-type.ts";

describe("The type of a page", () => {
  // [test:platform-quality/fr-012-unassigned#1]
  it("is known for every route, or the route is a named exception", async () => {
    const known = [...PAGES.flatMap(({ routes }) => routes), ...ROUTES_WITHOUT_TYPE];
    expect(known.toSorted()).toEqual((await readRoutes()).toSorted());
  });

  it.each([
    ["/", "lobby"],
    ["/games", "game"],
    ["/games/", "game"],
    ["/games/meteor-rush", "game"],
    ["/play/meteor-rush", "play"],
    ["/players/WarmOtter0042", "player"],
    ["/pages/about", "editorial"],
    ["/preview/token", undefined],
    ["/live", undefined],
    ["/games/meteor-rush/more", undefined],
    ["/unknown", undefined],
  ])("of %s is %s", (path, type) => {
    expect(findPageType(path)).toBe(type);
  });
});
