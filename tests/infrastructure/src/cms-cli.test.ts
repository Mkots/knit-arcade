import { execFile } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer as createProxy, type Server } from "node:http";
import { createServer as createTarget } from "node:https";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { checkExecutable } from "@knit-arcade/cms-cli/check-executable";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const execute = promisify(execFile);
const root = fileURLToPath(new URL("../../../", import.meta.url));
const VERSION = "1.2.3";
const HOST = "cms.example.test";
const TOKEN = "knitcms_only-for-this-test";
const CURRENT = {
  id: "5b0c4b0e-6e0c-4b0e-9a3c-0d6a3f1e2b11",
  name: "Agent",
  administrator: { id: "5b0c4b0e-6e0c-4b0e-9a3c-0d6a3f1e2b12", name: "Owner" },
  permissions: ["content.edit"],
  expiresAt: "2030-01-01T00:00:00.000Z",
};

async function listen(server: Server | ReturnType<typeof createTarget>): Promise<number> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("There is no port");
  return address.port;
}

// [test:cms-cli/fr-016#1]
describe("The executable of the CLI", () => {
  let directory: string;
  let file: string;
  let certificate: string;
  let target: ReturnType<typeof createTarget>;
  let targetPort: number;
  let proxy: Server;
  let proxyPort: number;
  /** What arrived at each of them. */
  let requests: (string | undefined)[] = [];
  let tunnels: (string | undefined)[] = [];

  beforeAll(async () => {
    await execute("pnpm", ["--filter", "@knit-arcade/cms-cli", "build:executable"], {
      cwd: root,
      env: { ...process.env, KNIT_CMS_VERSION: `v${VERSION}` },
    });
    // Next to the sources, it could find packages that it does not contain.
    directory = await mkdtemp(join(tmpdir(), "knit-arcade-cms-cli-"));
    file = join(directory, "knit-cms");
    await cp(join(root, "apps/cms-cli/dist/knit-cms"), file);

    certificate = join(directory, "certificate.pem");
    const key = join(directory, "key.pem");
    const names = `subjectAltName=DNS:${HOST},DNS:localhost`;
    const form =
      "req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 1 -subj /CN=test";
    const options = ["-addext", names, "-keyout", key, "-out", certificate];
    await execute("openssl", form.split(" ").concat(options));
    target = createTarget(
      { key: await readFile(key), cert: await readFile(certificate) },
      ({ headers }, response) => {
        requests.push(headers.authorization);
        response.setHeader("content-type", "application/json").end(JSON.stringify(CURRENT));
      },
    );
    targetPort = await listen(target);

    // Whatever name is asked for, the tunnel leads to the target.
    proxy = createProxy();
    proxy.on("connect", ({ url }, client, head) => {
      tunnels.push(url);
      const tunnel = connect(targetPort, "127.0.0.1", () => {
        client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        tunnel.write(head);
        client.pipe(tunnel).pipe(client);
      });
      tunnel.on("error", () => client.destroy());
      client.on("error", () => tunnel.destroy());
    });
    proxyPort = await listen(proxy);
  });

  beforeEach(() => {
    requests = [];
    tunnels = [];
  });

  afterAll(async () => {
    target.close();
    proxy.close();
    await rm(directory, { recursive: true });
  });

  /** Asks the target whose token this is, in an environment that has nothing else. */
  const askForToken = (url: string, variables: Readonly<Record<string, string>>) =>
    execute(file, ["auth", "status", "--json"], {
      cwd: directory,
      env: {
        HOME: directory,
        KNIT_CMS_URL: url,
        KNIT_CMS_TOKEN: TOKEN,
        HTTPS_PROXY: `http://127.0.0.1:${proxyPort}`,
        ...variables,
      },
      timeout: 60_000,
    });

  it("starts without Node.js, and has the version of its release", async () => {
    await checkExecutable(file, VERSION);
    await expect(checkExecutable(file, "1.2.4")).rejects.toThrow("has to be 1.2.4");
  });

  it("does not take its version or options of Node.js from the environment", async () => {
    const env = { KNIT_CMS_VERSION: "9.9.9", NODE_OPTIONS: "--require=/missing.js" };
    expect((await execute(file, ["--version"], { env })).stdout).toBe(`${VERSION}\n`);
  });

  it("uses the proxy of the environment and the certificates of the system", async () => {
    const url = `https://${HOST}`;
    const { stdout } = await askForToken(url, { SSL_CERT_FILE: certificate });
    expect(JSON.parse(stdout)).toEqual({ ...CURRENT, url });
    expect(tunnels).toEqual([`${HOST}:443`]);
    expect(requests).toEqual([`Bearer ${TOKEN}`]);
  });

  it("goes around the proxy where the environment says so", async () => {
    const url = `https://localhost:${targetPort}`;
    const { stdout } = await askForToken(url, {
      SSL_CERT_FILE: certificate,
      NO_PROXY: "localhost",
    });
    expect(JSON.parse(stdout)).toEqual({ ...CURRENT, url });
    expect(tunnels).toEqual([]);
    expect(requests).toEqual([`Bearer ${TOKEN}`]);
  });

  it("sends nothing to an address whose certificate the system does not know", async () => {
    await expect(askForToken(`https://${HOST}`, {})).rejects.toMatchObject({ code: 7 });
    expect(tunnels).toEqual([`${HOST}:443`]);
    expect(requests).toEqual([]);
  });
});
