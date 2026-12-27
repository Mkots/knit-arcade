import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer as createHttpServer, type RequestListener } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import type { AddressInfo, Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSecureContext, type SecureContext } from "node:tls";

import { checkProduction, createNetwork, run } from "@knit-arcade/operations";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const SERVER = "203.0.113.1";
const PLATFORM = "https://knit-arcade.win";
const answers: Readonly<Record<string, RequestListener>> = {
  "knit-arcade.win": (_, response) =>
    response
      .setHeader("content-security-policy", "frame-ancestors 'none'")
      .end('<h1 class="big">Knit Arcade</h1>'),
  "www.knit-arcade.win": ({ url = "" }, response) =>
    response.writeHead(301, { location: `${PLATFORM}${url}` }).end(),
  "api.knit-arcade.win": ({ headers }, response) => {
    if (headers.origin === PLATFORM) response.setHeader("access-control-allow-origin", PLATFORM);
    response.end('{"status":"ready"}');
  },
  "play.knit-arcade.win": (_, response) => response.end('{"status":"ready"}'),
  "cms.knit-arcade.win": (_, response) => response.end('{"status":"ready"}'),
  "s3.knit-arcade.win": ({ url }, response) =>
    response.writeHead(url === "/health" ? 200 : 403).end(),
  "errors.knit-arcade.win": (_, response) => response.end(),
  "sandbox.knit-arcade.win": (_, response) =>
    response.setHeader("content-security-policy", `frame-ancestors ${PLATFORM}`).end(),
  "memory.knit-arcade.win": (_, response) =>
    response
      .setHeader("content-security-policy", `frame-ancestors ${PLATFORM}`)
      .end("<title>Memory Grid</title>"),
  "meteor.knit-arcade.win": (_, response) =>
    response
      .setHeader("content-security-policy", `frame-ancestors ${PLATFORM}`)
      .end("<title>Meteor Rush</title>"),
  "dungeon.knit-arcade.win": (_, response) =>
    response
      .setHeader("content-security-policy", `frame-ancestors ${PLATFORM}`)
      .end("<title>Dungeon Run</title>"),
  "ui.knit-arcade.win": (_, response) =>
    response.setHeader("content-security-policy", "frame-ancestors 'none'").end(),
};

const openssl = (options: string) => run("openssl", options.split(" "));

describe("The check of production", () => {
  /** What the server of a test does differently, by name. */
  let changed: Record<string, RequestListener> = {};
  let certificates: Record<string, SecureContext> = {};
  let directory: string;
  let servers: Server[];
  let check: (
    network?: Partial<ReturnType<typeof createNetwork>>,
    others?: Parameters<typeof checkProduction>[0]["others"],
  ) => Promise<string[]>;
  const lines: string[] = [];

  /** Creates a certificate that the check trusts. */
  const createCertificate = async (name: string, days: number) => {
    const file = join(directory, `${name}-${days}`);
    await writeFile(`${file}.txt`, `subjectAltName=DNS:${name},DNS:*.${name}`);
    await openssl(
      `req -newkey rsa:2048 -nodes -subj /CN=${name} -keyout ${file}.key -out ${file}.csr`,
    );
    const authority = `-CA ${directory}/ca.crt -CAkey ${directory}/ca.key -CAcreateserial`;
    await openssl(
      `x509 -req -in ${file}.csr ${authority} -days ${days} -extfile ${file}.txt -out ${file}.crt`,
    );
    const [key, cert] = await Promise.all([readFile(`${file}.key`), readFile(`${file}.crt`)]);
    return createSecureContext({ key, cert });
  };

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "knit-smoke-"));
    await openssl(
      `req -x509 -newkey rsa:2048 -nodes -days 90 -subj /CN=Test -addext basicConstraints=critical,CA:TRUE -keyout ${directory}/ca.key -out ${directory}/ca.crt`,
    );
    const usual = await createCertificate("knit-arcade.win", 60);
    const secure = createHttpsServer(
      { SNICallback: (name, done) => done(null, certificates[name] ?? usual) },
      (request, response) => {
        const name = request.headers.host ?? "";
        const answer = changed[name] ?? answers[name];
        if (answer === undefined) response.writeHead(404).end();
        else answer(request, response);
      },
    );
    const plain = createHttpServer(({ headers, url = "" }, response) =>
      response.writeHead(308, { location: `https://${headers.host}${url}` }).end(),
    );
    servers = [plain, secure];
    const [http = 0, https = 0] = await Promise.all(
      servers.map(async (server) => {
        await new Promise<void>((resolve) => void server.listen(0, "127.0.0.1", resolve));
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a server with a port has no other address
        return (server.address() as AddressInfo).port;
      }),
    );
    const network = createNetwork({
      host: "127.0.0.1",
      ports: { "http:": http, "https:": https },
      ca: await readFile(join(directory, "ca.crt"), "utf8"),
    });
    check = (changes, others = []) =>
      checkProduction({
        network: {
          ...network,
          resolve: async () => [SERVER],
          isPortOpen: async () => false,
          ...changes,
        },
        others,
        report: (line) => void lines.push(line),
        patienceMs: 0,
      });
  });
  afterAll(async () => {
    for (const server of servers) server.close();
    await rm(directory, { recursive: true });
  });
  beforeEach(() => {
    changed = {};
    certificates = {};
    lines.length = 0;
  });

  // [test:production-infrastructure/fr-037#1]
  it("passes if everything works, and names each thing that does not", async () => {
    await expect(check()).resolves.toEqual([]);
    expect(lines).toHaveLength(23);

    changed = {
      "www.knit-arcade.win": (_, response) => response.end(),
      "knit-arcade.win": (_, response) => response.end("Default page"),
      "api.knit-arcade.win": (_, response) =>
        response.writeHead(503, { "access-control-allow-origin": "*" }).end(),
      "play.knit-arcade.win": (_, response) => response.end('{"status":"unavailable"}'),
      "cms.knit-arcade.win": (_, response) => response.writeHead(503).end(),
      "s3.knit-arcade.win": (_, response) => response.end("everything"),
      "errors.knit-arcade.win": (_, response) => response.writeHead(502).end(),
      // Without the header, any page could embed them.
      "sandbox.knit-arcade.win": (_, response) => response.end(),
      "memory.knit-arcade.win": (_, response) => response.end(),
      "meteor.knit-arcade.win": (_, response) => response.end(),
      "dungeon.knit-arcade.win": (_, response) => response.end(),
      "ui.knit-arcade.win": (_, response) => response.end(),
    };
    const failed = await check({ isPortOpen: async (_, port) => port === 5432 });
    expect(failed).toEqual([
      "redirect of www",
      "start page",
      "backend with its database and its ephemeral store",
      "backend refuses another origin",
      "server of the games",
      "content management with its database",
      "backups are private",
      "error tracking",
      "game sandbox",
      "Memory Grid",
      "Meteor Rush",
      "Dungeon Run",
      "component catalog",
      "private ports",
    ]);
    expect(lines).toContain("FAILED  private ports: Anyone can reach 5432");
  });

  it("fails with the backups or the services, although every page answers", async () => {
    const state = { name: "services and backups", run: async () => "The latest backup failed" };
    await expect(check({}, [state])).resolves.toEqual(["services and backups"]);
  });

  it("notices a name that leads to another server or nowhere", async () => {
    const places: Record<string, string[]> = {
      "ui.knit-arcade.win": ["203.0.113.2"],
      "errors.knit-arcade.win": [],
    };
    const failed = await check({ resolve: async (name) => places[name] ?? [SERVER] });
    expect(failed.toSorted()).toEqual(["errors.knit-arcade.win", "ui.knit-arcade.win"]);
  });

  // [test:production-infrastructure/fr-037-certificate#1]
  it("fails for a name without a valid certificate, and still checks the others", async () => {
    certificates = {
      "ui.knit-arcade.win": await createCertificate("example.com", 60),
      "errors.knit-arcade.win": await createCertificate("errors.knit-arcade.win", 3),
    };
    const failed = await check();
    expect(failed.toSorted()).toEqual([
      "component catalog",
      "errors.knit-arcade.win",
      "ui.knit-arcade.win",
    ]);
    expect(lines).toHaveLength(23);
    expect(lines).toContain("ok      start page");
  });
});
