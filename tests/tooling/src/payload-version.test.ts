import { APPLICATION_NAMES, readPayloadVersion, selectReleased } from "@knit-arcade/operations";
import { describe, expect, it } from "vitest";

const BETA = "4.0.0-beta.15";

describe("A release", () => {
  it("has the content management with a stable version of Payload", () => {
    expect(selectReleased("4.0.0", [])).toContain("cms");
  });

  it("leaves it out with a beta that the owner did not accept, and has everything else", () => {
    const everything = selectReleased("4.0.0", []);
    for (const accepted of [[], ["4.0.0-beta.14"]]) {
      expect(selectReleased(BETA, accepted)).toEqual(everything.filter((name) => name !== "cms"));
    }
    expect(selectReleased("4.0.0-rc.1", [BETA])).not.toContain("cms");
  });

  it("has it with exactly the beta that the owner accepted", () => {
    expect(selectReleased(BETA, [BETA])).toContain("cms");
  });

  it("decides by the version that the workspace pins", async () => {
    expect(APPLICATION_NAMES).toEqual(selectReleased(await readPayloadVersion()));
  });
});
