import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";

import { z } from "zod";

import { type Environment, run } from "./run.ts";

export const ORIGIN = "https://cms.example";
export const TOKEN = `knitcms_${"a".repeat(43)}`;
export const DOCUMENT = "0198c1d2-7a5e-7c3b-9f10-2b6d4e8a1c35";
export const PUBLICATION = "0198c1d2-7a5e-7c3b-9f10-000000000001";
export const PICTURE = "0198c1d2-7a5e-7c3b-9f10-000000000002";
const AT = "2026-12-28T10:00:00.000Z";

export const KIND = {
  name: "banners",
  kind: "banner",
  label: "Banners",
  title: "name",
  single: null,
  withdrawable: true,
  previewable: true,
  mayEdit: true,
  mayPublish: false,
};
export const DESCRIBED = { ...KIND, schema: { type: "object", required: ["name"] } };
export const CURRENT = {
  id: "0198c1d2-7a5e-7c3b-9f10-000000000003",
  name: "agent",
  administrator: { id: "0198c1d2-7a5e-7c3b-9f10-000000000004", name: "Ada" },
  permissions: ["content.edit"],
  expiresAt: "2027-01-27T10:00:00.000Z",
};
export const DRAFT = {
  id: DOCUMENT,
  version: 3,
  savedAt: AT,
  savedBy: "Ada",
  document: { name: "Winter", picture: { id: PICTURE } },
};

export function createPublication(values: Readonly<Record<string, unknown>> = {}) {
  return {
    id: PUBLICATION,
    kind: "banner",
    documentId: DOCUMENT,
    version: 3,
    operation: "publish",
    state: "accepted",
    reasons: [],
    currentVersion: null,
    dueAt: AT,
    answeredAt: AT,
    ...values,
  };
}

export function createRow(values: Readonly<Record<string, unknown>> = {}) {
  return {
    id: PICTURE,
    url: "/api/pictures/file/a.webp",
    publicUrl: "https://media.example/public/cms/x/a.webp",
    prefix: "public/cms",
    _objectKey: "x",
    filename: "a.webp",
    width: 2,
    height: 1,
    filesize: 4,
    mimeType: "image/webp",
    alt: "A sheep",
    decorative: false,
    ...values,
  };
}

export const createPage = (docs: readonly unknown[]) => ({
  docs,
  totalDocs: docs.length,
  page: 1,
  totalPages: 1,
});

export const refusal = (message: string, data?: unknown) => ({ errors: [{ message, data }] });

/** What `fetch` throws if nobody listens at the address. */
export const refusedConnection = () =>
  new TypeError("fetch failed", {
    cause: Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
  });
export const brokenConnection = () =>
  new TypeError("fetch failed", {
    cause: Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }),
  });

/** One request as it left the tool. */
export interface Sent {
  readonly method: string;
  /** With the parameters, not encoded. */
  readonly path: string;
  readonly url: string;
  readonly headers: Headers;
  readonly body: unknown;
  readonly init: RequestInit;
}

/** A status with JSON, or with a text that is none, or a failure of the connection. */
type Reply = readonly [status: number, body?: unknown, headers?: Record<string, string>] | Error;
type Route = Reply | ((sent: Sent, count: number) => Reply);

/**
 * Answers like the CMS in `contracts/cms-api.md`. Each test names the requests that it expects, as `METHOD /path`, and every other one
 * is a failure of the test.
 */
export async function createDesk(
  routes: Readonly<Record<string, Route>> = {},
  changes: Partial<Environment> = {},
) {
  const directory = await mkdtemp(join(tmpdir(), "knit-cms-"));
  const requests: Sent[] = [];
  const pauses: number[] = [];
  const written = { output: "", error: "" };
  let now = 0;

  const environment: Environment = {
    variables: { KNIT_CMS_URL: ORIGIN, KNIT_CMS_TOKEN: TOKEN },
    fetch: async (input, init = {}) => {
      const sent = await readSent(z.string().parse(input), init);
      requests.push(sent);
      const name = nameOf(sent);
      const route = routes[name];
      if (!sent.url.includes("/api/") || !sent.headers.get("authorization")?.startsWith("Bearer "))
        throw new Error(`Not a request for the CMS: ${name}`);
      if (route === undefined) throw new Error(`Not expected: ${name}`);
      const count = requests.filter((other) => nameOf(other) === name).length;
      const reply = typeof route === "function" ? route(sent, count) : route;
      if (reply instanceof Error) throw reply;
      const [status, body, headers = {}] = reply;
      return new Response(typeof body === "string" ? body : JSON.stringify(body), {
        status,
        headers,
      });
    },
    standardInput: Readable.from([]),
    isInteractive: false,
    askSecret: async () => {
      throw new Error("Nobody can answer");
    },
    writeOutput: (text) => {
      written.output += text;
    },
    writeError: (text) => {
      written.error += text;
    },
    workingDirectory: directory,
    homeDirectory: directory,
    version: "1.2.3",
    time: {
      now: () => now,
      pause: async (milliseconds) => {
        pauses.push(milliseconds);
        now += milliseconds;
      },
    },
    ...changes,
  };

  return {
    directory,
    requests,
    pauses,
    /** Writes a file next to which the tool runs. */
    write: async (name: string, content: string | Uint8Array) =>
      writeFile(join(directory, name), content),
    /** Runs one command, and gives what it wrote. */
    run: async (words: readonly string[], different: Partial<Environment> = {}) => {
      written.output = "";
      written.error = "";
      const exitCode = await run(words, { ...environment, ...different });
      return { exitCode, ...written };
    },
    /** Runs one command for a program. Fails if the output is not exactly one JSON value. */
    ask: async (...words: readonly string[]) => {
      written.output = "";
      written.error = "";
      const exitCode = await run([...words, "--json"], environment);
      const value: unknown = JSON.parse(written.output);
      return { exitCode, value };
    },
  };
}

/** The key of an upload is chosen by the tool, so a route names it `<key>`. */
const nameOf = ({ method, path }: Sent) =>
  `${method} ${path.replace(/(uploadKey\]\[equals\]=)[^&]+/, "$1<key>")}`;

async function readSent(url: string, init: RequestInit): Promise<Sent> {
  const { pathname, search } = new URL(url);
  const { body } = init;
  return {
    method: init.method ?? "GET",
    path: decodeURIComponent(`${pathname}${search}`).replace(/^\/api/, ""),
    url,
    headers: new Headers(init.headers),
    body: body instanceof FormData ? await readForm(body) : readJsonBody(body),
    init,
  };
}

const readJsonBody = (body: unknown): unknown =>
  body === undefined ? undefined : JSON.parse(z.string().parse(body));

async function readForm(form: FormData) {
  const file = z.instanceof(File).parse(form.get("file"));
  return {
    name: file.name,
    type: file.type,
    content: await file.text(),
    payload: z
      .looseObject({ uploadKey: z.uuid() })
      .parse(JSON.parse(z.string().parse(form.get("_payload")))),
  };
}

const formSchema = z.object({
  name: z.string(),
  payload: z.looseObject({ uploadKey: z.uuid() }),
});

/** The form of an upload. */
export const readUpload = ({ body }: Sent) => formSchema.parse(body);

/** Stores every upload like the CMS, with a new identifier for each. */
export function acceptUpload(sent: Sent): Reply {
  const { payload } = readUpload(sent);
  return [201, { message: "Created", doc: createRow({ id: randomUUID(), ...payload }) }];
}
