import { readFile } from "node:fs/promises";

import { createStack, insertImage, readDefinition, updateStack } from "@knit-arcade/operations";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startServer, type Server } from "./pier/server.ts";

const infrastructure = new URL("../../../infrastructure/", import.meta.url);
const SANDBOX = "sandbox.knit-arcade.win";
const CATALOG = "ui.knit-arcade.win";
const COUNT_MAPS = "find /var/lib/docker/volumes/knit-arcade-static -name '*.map' | wc -l";

interface Answer {
  readonly status: number;
  readonly headers: Headers;
  readonly body: string;
}

describe("Static applications", () => {
  let server: Server;

  beforeAll(async () => {
    server = await startServer();
    await createStack(server.pier, "knit-arcade-static", await readDefinition("static.yaml"));
    for (const name of ["static.Dockerfile", "publish.sh"]) {
      const content = await readFile(new URL(`docker/${name}`, infrastructure), "base64");
      const target = `/docker/${name}`;
      await server.run(["sh", "-c", `mkdir -p /docker && echo ${content} | base64 -d > ${target}`]);
    }
  });
  afterAll(() => server[Symbol.asyncDispose]());

  const request = async (host: string, path: string): Promise<Answer> => {
    const target = `http://127.0.0.1:18081${path}`;
    const output = await server.run(["curl", "-si", "-H", `Host: ${host}`, target]);
    const [head = "", ...body] = output.replaceAll("\r", "").split("\n\n");
    const [first = "", ...lines] = head.split("\n");
    const headers = new Headers(
      lines.map((line): [string, string] => [
        line.slice(0, line.indexOf(":")),
        line.slice(line.indexOf(":") + 1),
      ]),
    );
    return { status: Number(first.split(" ")[1]), headers, body: body.join("\n\n").trim() };
  };

  /** Builds a release with the Dockerfile of production. */
  const build = async (application: string, version: string, script = "true"): Promise<string> => {
    const commit = version.padEnd(40, "0");
    const image = `test/${application}:${version}`;
    await server.run([
      "sh",
      "-ec",
      `cd "$(mktemp -d)" && mkdir assets
       echo 'page ${version}' > index.html
       echo 'code ${version}' > assets/index-${version}.js
       echo '{}' > assets/index-${version}.js.map
       ${script}
       docker build --quiet --file /docker/static.Dockerfile --build-context scripts=/docker \
         --build-arg APPLICATION=${application} --build-arg COMMIT=${commit} --tag ${image} . `,
    ]);
    return image;
  };
  const release = async (application: string, image: string) => {
    const name = `knit-arcade-${application}`;
    const yaml = insertImage(await readDefinition(`${application}.yaml`), image);
    if (await server.pier.findStack(name)) return updateStack(server.pier, name, yaml);
    await createStack(server.pier, name, yaml);
    return { status: "updated" };
  };
  const readCaddy = () =>
    server.run([
      "docker",
      "inspect",
      "--format",
      "{{.State.StartedAt}} {{.RestartCount}}",
      "pier-knit-arcade-static-caddy-1",
    ]);

  // [test:production-infrastructure/fr-019#1]
  it("are served under their own name, and an unknown name gets nothing", async () => {
    await release("sandbox", await build("sandbox", "a1"));
    await release("ui", await build("ui", "b1"));

    expect(await request(SANDBOX, "/")).toMatchObject({ status: 200, body: "page a1" });
    expect(await request(CATALOG, "/")).toMatchObject({ status: 200, body: "page b1" });
    const unknown = await request("meteor.knit-arcade.win", "/");
    expect(unknown).toMatchObject({ status: 404, body: "" });
    expect((await request(CATALOG, "/assets/index-a1.js")).status).toBe(404);
  });

  // [test:production-infrastructure/fr-022#1]
  it("say how long to keep a file, and who may embed them", async () => {
    const page = await request(SANDBOX, "/");
    expect(page.headers.get("cache-control")).toBe("no-cache");
    expect(page.headers.get("content-security-policy")).toBe(
      "frame-ancestors https://knit-arcade.win",
    );
    const code = await request(SANDBOX, "/assets/index-a1.js");
    expect(code.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const missing = await request(SANDBOX, "/assets/missing.js");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("no-store");
    const catalog = await request(CATALOG, "/");
    expect(catalog.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
  });

  // [test:production-infrastructure/fr-040#1]
  it("have no source maps for visitors", async () => {
    expect((await request(SANDBOX, "/assets/index-a1.js.map")).status).toBe(404);
    expect(await server.run(["sh", "-c", COUNT_MAPS])).toBe("0");
  });

  // [test:production-infrastructure/fr-020#1]
  it("change in one step, without a restart of Caddy or another application", async () => {
    const before = await readCaddy();
    const page = await request(SANDBOX, "/");
    await release("sandbox", await build("sandbox", "a2"));

    const next = await request(SANDBOX, "/");
    expect(next.body).toBe("page a2");
    expect(next.headers.get("etag")).not.toBe(page.headers.get("etag"));
    expect((await request(CATALOG, "/")).body).toBe("page b1");
    expect(await readCaddy()).toBe(before);
  });

  // [test:production-infrastructure/fr-021#1]
  it("still give an open page the files of its own release", async () => {
    expect((await request(SANDBOX, "/")).body).toBe("page a2");
    expect(await request(SANDBOX, "/assets/index-a1.js")).toMatchObject({
      status: 200,
      body: "code a1",
    });
  });

  // [test:production-infrastructure/fr-020-interrupted#1]
  it("keep their release if a publication stops, and recover with the next one", async () => {
    // The hashed file has another content than in the release before, which the publisher refuses.
    const broken = await build("sandbox", "a3", "echo other > assets/index-a1.js");
    expect((await release("sandbox", broken)).status).toBe("returned");
    expect((await request(SANDBOX, "/")).body).toBe("page a2");
    expect((await request(SANDBOX, "/assets/index-a1.js")).body).toBe("code a1");

    await release("sandbox", await build("sandbox", "a4"));
    expect((await request(SANDBOX, "/")).body).toBe("page a4");
  });

  // [test:production-infrastructure/sc-001#1]
  it("answer every request while they are released repeatedly", async () => {
    const images: string[] = [];
    for (const version of ["c1", "c2", "c3"]) images.push(await build("sandbox", version));
    // Asks without a pause until the file appears that ends it.
    const visitor = server.run([
      "sh",
      "-c",
      `while [ ! -f /stop ]; do
         curl -s -w ' %{http_code}\\n' -H 'Host: ${SANDBOX}' http://127.0.0.1:18081/ | tr '\\n' ' '; echo
       done | sort | uniq -c`,
    ]);
    for (const image of images) expect((await release("sandbox", image)).status).toBe("updated");
    await server.run(["touch", "/stop"]);

    const answers = (await visitor).split("\n").map((line) => line.trim().split(/\s+/));
    expect(answers.map(([, , version, status]) => `${version} ${status}`)).toEqual([
      "a4 200",
      "c1 200",
      "c2 200",
      "c3 200",
    ]);
    const total = answers.reduce((sum, [count]) => sum + Number(count), 0);
    expect(total).toBeGreaterThan(100);
  });

  // [test:production-infrastructure/fr-010#1]
  it("lead from the name with www to the one without, with path and query", async () => {
    const answer = await request("www.knit-arcade.win", "/play/sandbox?from=www");
    expect(answer.status).toBe(301);
    expect(answer.headers.get("location")).toBe("https://knit-arcade.win/play/sandbox?from=www");
  });
});
