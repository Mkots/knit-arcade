/* oxlint-disable eslint/no-await-in-loop -- the commands of a test run one after the other */
import { chmod, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";

import { describe, expect, it } from "vitest";

import { createDesk, CURRENT, KIND, ORIGIN, refusal, TOKEN } from "./cms-stand-in.ts";

const OTHER_TOKEN = `knitcms_${"b".repeat(43)}`;
const accepts = { "GET /access-tokens/current": [200, CURRENT] } as const;
const signedOut = { variables: { KNIT_CMS_URL: ORIGIN } };
const typed = (text: string) => ({ ...signedOut, standardInput: Readable.from([text]) });

describe("sign-in", () => {
  // [test:cms-cli/fr-008#1]
  it("stores an accepted token for its user only, uses it, and removes it", async () => {
    const desk = await createDesk(accepts, signedOut);
    const settings = join(desk.directory, ".config", "knit-cms");
    await mkdir(settings, { recursive: true });
    await chmod(settings, 0o755);

    const login = await desk.run(["auth", "login"], typed(`${TOKEN}\n`));
    expect(login).toMatchObject({ exitCode: 0, error: "" });
    expect((await stat(settings)).mode & 0o777).toBe(0o700);
    expect((await stat(join(settings, "hosts.json"))).mode & 0o777).toBe(0o600);
    expect(await readdir(settings)).toEqual(["hosts.json"]);

    const status = await desk.run(["auth", "status"]);
    expect(status.exitCode).toBe(0);
    for (const shown of ["Ada", "content.edit", CURRENT.expiresAt])
      expect(status.output).toContain(shown);
    expect(desk.requests.at(-1)?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);

    // The variable wins.
    await desk.run(["auth", "status"], {
      variables: { KNIT_CMS_URL: ORIGIN, KNIT_CMS_TOKEN: OTHER_TOKEN },
    });
    expect(desk.requests.at(-1)?.headers.get("authorization")).toBe(`Bearer ${OTHER_TOKEN}`);

    expect(await desk.ask("auth", "logout")).toEqual({ exitCode: 0, value: { url: ORIGIN } });
    expect(await readFile(join(settings, "hosts.json"), "utf8")).not.toContain("knitcms_");
    const sent = desk.requests.length;
    expect((await desk.run(["auth", "status"])).exitCode).toBe(3);
    expect(desk.requests).toHaveLength(sent);
  });

  it("asks in a terminal without showing the token", async () => {
    const questions: string[] = [];
    const desk = await createDesk(accepts, {
      ...signedOut,
      isInteractive: true,
      askSecret: async (question) => {
        questions.push(question);
        return TOKEN;
      },
    });
    const { exitCode, output, error } = await desk.run(["auth", "login"]);
    expect(exitCode).toBe(0);
    expect(questions).toEqual([`Token for ${ORIGIN}: `]);
    expect(output + error).not.toContain(TOKEN);
  });

  it("does not store a token that the CMS refuses", async () => {
    const desk = await createDesk({
      "GET /access-tokens/current": [401, refusal("Unauthorized")],
    });
    expect((await desk.run(["auth", "login"], typed(TOKEN))).exitCode).toBe(3);
    expect(await readdir(desk.directory)).toEqual([]);
  });

  // [test:cms-cli/fr-008-address#1]
  it("sends a token only to its address, never further and never without encryption", async () => {
    const desk = await createDesk(accepts, signedOut);
    await desk.run(["auth", "login"], typed(TOKEN));
    const sent = desk.requests.length;

    for (const other of [
      "https://other.example",
      `${ORIGIN}:8443`,
      "https://cms.example.evil.example",
    ])
      expect(
        (await desk.run(["auth", "status"], { variables: { KNIT_CMS_URL: other } })).exitCode,
      ).toBe(3);
    for (const refused of [
      "http://cms.example",
      "http://localhost.evil.example",
      "ftp://localhost",
      "https://ada:secret-word@cms.example",
      "https://cms.example/api",
      "https://cms.example/?a=1",
      "https://cms.example/#a",
      "nonsense",
    ]) {
      const variables = { KNIT_CMS_URL: refused, KNIT_CMS_TOKEN: TOKEN };
      const { exitCode, error } = await desk.run(["auth", "status"], { variables });
      expect([refused, exitCode]).toEqual([refused, 2]);
      expect(error).not.toContain("secret-word");
    }
    // The proxy is another computer.
    const proxied = {
      KNIT_CMS_URL: "http://localhost:3000",
      KNIT_CMS_TOKEN: TOKEN,
      HTTP_PROXY: "http://proxy.example",
    };
    // Node.js does not look at the second list if the first one exists.
    const hidden = { ...proxied, no_proxy: "", NO_PROXY: "localhost" };
    for (const variables of [proxied, hidden])
      expect((await desk.run(["auth", "status"], { variables })).exitCode).toBe(2);
    expect(desk.requests).toHaveLength(sent);

    for (const own of ["http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"]) {
      const variables = { KNIT_CMS_URL: own, KNIT_CMS_TOKEN: TOKEN };
      expect((await desk.run(["auth", "status"], { variables })).exitCode).toBe(0);
      expect(desk.requests.at(-1)?.url).toBe(`${own}/api/access-tokens/current`);
    }
  });

  it("does not follow a redirect", async () => {
    const desk = await createDesk({
      "GET /access-tokens/current": [307, "", { location: "https://evil.example/api" }],
    });
    expect(await desk.ask("auth", "status")).toMatchObject({
      exitCode: 7,
      value: { error: { code: "unavailable" } },
    });
    expect(desk.requests).toHaveLength(1);
    expect(desk.requests[0]?.init.redirect).toBe("manual");
  });

  it("keeps settings to the user that were restored from a copy", async () => {
    const desk = await createDesk(accepts, signedOut);
    await desk.run(["auth", "login"], typed(TOKEN));
    const settings = join(desk.directory, ".config", "knit-cms", "hosts.json");
    await chmod(settings, 0o644);
    expect((await desk.run(["auth", "status"])).exitCode).toBe(0);
    expect((await stat(settings)).mode & 0o777).toBe(0o600);
  });

  it("tells a token that is not valid from a missing right and from a CMS that cannot check it", async () => {
    for (const [status, exitCode, code] of [
      [401, 3, "unauthorized"],
      [503, 7, "unavailable"],
      [200, 3, "forbidden"],
    ] as const) {
      const desk = await createDesk({
        "GET /document-kinds": [403, refusal("No")],
        "GET /access-tokens/current": [status, refusal("No")],
      });
      expect(await desk.ask("kinds")).toMatchObject({ exitCode, value: { error: { code } } });
    }
  });

  // [test:cms-cli/fr-008-secret#1]
  it("never prints a token, and takes none as an argument", async () => {
    const echo = refusal(`No: Bearer ${TOKEN}`);
    const desk = await createDesk({
      "GET /access-tokens/current": [400, echo],
      "GET /document-kinds": [200, { kinds: [{ ...KIND, label: TOKEN }] }],
    });
    for (const words of [
      ["auth", "status"],
      ["kinds"],
      ["auth", "login", TOKEN],
      ["auth", "login", `--token=${TOKEN}`],
      ["auth", "login", "--token", TOKEN],
      [TOKEN],
    ])
      for (const format of [[], ["--json"]]) {
        const { output, error } = await desk.run([...words, ...format]);
        expect(output + error).not.toBe("");
        expect(output + error).not.toContain(TOKEN);
      }
    expect((await desk.run(["auth", "login", TOKEN])).exitCode).toBe(2);
    expect((await desk.run(["auth", "login", `--token=${TOKEN}`])).exitCode).toBe(2);
  });

  it("does not repeat the content of damaged settings", async () => {
    const desk = await createDesk({}, signedOut);
    const settings = join(desk.directory, ".config", "knit-cms");
    await mkdir(settings, { recursive: true });
    await writeFile(join(settings, "hosts.json"), "secret-word");
    const { exitCode, error } = await desk.run(["auth", "status"]);
    expect(exitCode).toBe(2);
    expect(error).not.toContain("secret-word");
  });
});
