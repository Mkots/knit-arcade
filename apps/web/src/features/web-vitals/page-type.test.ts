import { describe, expect, it } from "vitest";

import { readRoutes } from "../../generated-routes.ts";
import { PAGES, ROUTES_WITHOUT_TYPE } from "./page-type.ts";

describe("The type of a page", () => {
  it("is known for every route, or the route is a named exception", async () => {
    const known = [...PAGES.flatMap(({ routes }) => routes), ...ROUTES_WITHOUT_TYPE];
    expect(known.toSorted()).toEqual((await readRoutes()).toSorted());
  });
});
