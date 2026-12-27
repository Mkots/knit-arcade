import { expect, test } from "@playwright/test";

import { API } from "./addresses.ts";
import { calm, disturb } from "./api-proxy.ts";

const ready = `${API}/health/ready`;
const live = `${API}/health/live`;

test.afterEach(calm);

test.describe("The proxy before the API", () => {
  test("lets one path fail while the others work", async () => {
    await disturb("/health/ready", "fail");
    await expect(fetch(ready)).rejects.toThrow("fetch failed");
    expect((await fetch(live)).status).toBe(200);
    await calm();
    expect((await fetch(ready)).status).toBe(200);
  });

  test("lets one path wait while the others work", async () => {
    await disturb("/health/ready", "wait");
    const attempt = fetch(ready, { signal: AbortSignal.timeout(500) });
    await expect(attempt).rejects.toThrow(/timeout/);
    expect((await fetch(live)).status).toBe(200);
  });
});
