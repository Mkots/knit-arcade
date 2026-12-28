import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, request as forward, type Server } from "node:http";
import { buffer } from "node:stream/consumers";
import { crc32, deflateSync } from "node:zlib";

import type { AdminOperations, DefinitionKind } from "@knit-arcade/api/administration";
import {
  createActiveAdministrator,
  type DocumentKind,
  documentKinds,
  keepPicture,
  migrateCms,
  pictureFields,
  readPicture,
  readSettings,
  startCms,
} from "@knit-arcade/cms";
import { createCmsRole, migrate, startPostgres, startStorage } from "@knit-arcade/test-services";
import { z } from "zod";

import { createProofs, noOperations, startPlatform } from "./platform-stand-ins.ts";

export const ORIGIN = "https://cms.test";
export const PASSWORD = randomBytes(12).toString("hex");

/** The public part of `ADMIN_PROOF_PRIVATE_KEY` belongs to the stand-in for the keys of the platform. */
function readPrivateKey({ privateKey }: ReturnType<typeof createProofs>): string {
  return Buffer.from(privateKey.export({ format: "jwk" }).d ?? "", "base64url").toString("hex");
}

/** A simple collection beside the real ones, with a text, a choice and a picture. No rule of a feature gets in its way. */
export const thingKind: DocumentKind = {
  kind: "achievement",
  slug: "things",
  labels: { singular: "Thing", plural: "Things" },
  title: "name",
  schema: z.looseObject({}),
  draft: z.looseObject({}),
  fields: [
    { name: "name", type: "text" },
    { name: "rarity", type: "select", options: ["common", "rare"] },
    ...pictureFields("picture", "Picture"),
  ],
  toDocument(row) {
    const { name, rarity } = z
      .object({ name: z.string().nullish(), rarity: z.string().nullish() })
      .parse(row);
    const { picture, reasons } = readPicture(row, "picture");
    return { document: { name: name ?? null, rarity: rarity ?? null, picture }, reasons };
  },
  fromDocument(document) {
    const { name, rarity, picture } = z
      .object({ name: z.string(), rarity: z.string(), picture: z.json().default(null) })
      .parse(document);
    return { name, rarity, ...keepPicture("picture", picture) };
  },
};

/** Stands between the CMS and the platform, and can lose requests or answers. */
async function startLine(target: string) {
  let mode: "open" | "loses answers" | "silent" | "hangs" = "open";
  let arrived = 0;
  const server: Server = createServer((incoming, outgoing) => {
    const handle = async () => {
      const body = await buffer(incoming);
      arrived += 1;
      if (mode === "hangs") return;
      if (mode === "silent") {
        incoming.socket.destroy();
        return;
      }
      const options = { method: incoming.method, headers: incoming.headers };
      const onward = forward(target + (incoming.url ?? ""), options);
      onward.end(body);
      const [answer] = z.tuple([z.custom<typeof incoming>()]).parse(await once(onward, "response"));
      const content = await buffer(answer);
      // The platform has done its work by now.
      if (mode === "loses answers") {
        incoming.socket.destroy();
        return;
      }
      outgoing.writeHead(answer.statusCode ?? 500, answer.headers).end(content);
    };
    handle().catch(() => incoming.socket.destroy());
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = z.object({ port: z.number() }).parse(server.address());
  return {
    url: `http://127.0.0.1:${port}`,
    set: (next: typeof mode) => {
      mode = next;
    },
    countRequests: () => arrived,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

interface EnvironmentOptions {
  readonly platformKinds: readonly DefinitionKind[];
  /** Collections beside those of the CMS, which have no migration. */
  readonly cmsKinds?: readonly DocumentKind[];
  readonly clock?: () => Date;
  /** What modules of the platform do for administrators. Without it, they do not answer. */
  readonly operations?: Partial<AdminOperations>;
}

/** PostgreSQL and the object storage in containers, with the platform and the CMS in the process of the test. */
export async function startEnvironment(options: EnvironmentOptions) {
  const { platformKinds, cmsKinds = [], clock = () => new Date(), operations = {} } = options;
  const [postgres, storage] = await Promise.all([startPostgres(), startStorage()]);
  await migrate(postgres.getConnectionUri());
  const databaseUrl = await createCmsRole(postgres);
  const proofs = createProofs(clock);
  const platform = await startPlatform({
    databaseUrl: postgres.getConnectionUri(),
    kinds: platformKinds,
    proofs,
    clock,
    operations: { ...noOperations, ...operations },
  });
  const line = await startLine(platform.url);
  const settings = readSettings({
    CMS_DATABASE_URL: databaseUrl,
    CMS_ORIGIN: ORIGIN,
    CMS_SECRET: randomBytes(32).toString("hex"),
    INTERNAL_API_URL: line.url,
    ADMIN_PROOF_KEY_ID: "cms-1",
    ADMIN_PROOF_PRIVATE_KEY: readPrivateKey(proofs),
    ASSETS_ENDPOINT: storage.endpoint,
    ASSETS_BUCKET: storage.bucket,
    ASSETS_ACCESS_KEY: storage.accessKey,
    ASSETS_SECRET_KEY: storage.secretKey,
    MEDIA_PUBLIC_URL: `${storage.endpoint}/${storage.bucket}`,
    LOG_LEVEL: "silent",
  });
  await migrateCms(settings);

  const start = () =>
    startCms({
      settings,
      clock,
      kinds: [...documentKinds, ...cmsKinds],
      push: cmsKinds.length > 0,
    });
  let cms = await start();

  /** A request to the CMS as a browser on one of its pages sends it. */
  const send = async (
    path: string,
    { method = "GET", body, cookie = "", key, headers = {} }: SendOptions = {},
  ) => {
    const response = await cms.handle(
      new Request(`${ORIGIN}/api${path}`, {
        method,
        headers: {
          origin: ORIGIN,
          cookie,
          ...(key === undefined ? {} : { "idempotency-key": key }),
          ...(body === undefined || body instanceof FormData
            ? {}
            : { "content-type": "application/json" }),
          ...headers,
        },
        ...(body === undefined
          ? {}
          : { body: body instanceof FormData ? body : JSON.stringify(body) }),
      }),
    );
    const text = await response.text();
    const answer: unknown = text === "" ? null : JSON.parse(text);
    return { status: response.status, headers: response.headers, body: answer };
  };

  return {
    postgres,
    platform,
    proofs,
    line,
    storage,
    send,
    get payload() {
      return cms.payload;
    },
    /** What a program that knows the address of the CMS reaches. */
    fetch: async (...request: Parameters<typeof fetch>) => cms.handle(new Request(...request)),
    deliverDue: async () => cms.deliverDue(),
    removeOldEntries: async () => cms.removeOldEntries(),
    /** A process that starts after another one ended. */
    restart: async () => {
      await cms.stop();
      cms = await start();
    },
    signIn: async (role: string, name = role) => signIn(cms.payload, send, role, name),
    [Symbol.asyncDispose]: async () => {
      await cms.stop();
      line.stop();
      await platform[Symbol.asyncDispose]();
      await Promise.all([postgres.stop(), storage[Symbol.asyncDispose]()]);
    },
  };
}

interface SendOptions {
  readonly method?: string;
  readonly body?: object;
  readonly cookie?: string;
  /** Of a command to the platform. */
  readonly key?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

type Send = (
  path: string,
  options?: SendOptions,
) => Promise<{ status: number; headers: Headers; body: unknown }>;

/** Creates an administrator and signs them in. Their requests go through the interface that the panel uses. */
async function signIn(
  payload: Parameters<typeof createActiveAdministrator>[0],
  send: Send,
  role: string,
  name: string,
) {
  const email = `${name.toLowerCase().replaceAll(" ", "-")}@knit-arcade.test`;
  const id = await createActiveAdministrator(payload, { name, email, password: PASSWORD, role });
  const { status, cookie } = await logIn(send, email);
  if (status !== 200 || cookie === "") throw new Error(`Not signed in: ${status}`);
  return createPerson(send, { id, name, cookie });
}

/** Sends the form of the sign-in, and keeps the cookie of the answer. */
export async function logIn(send: Send, email: string, password = PASSWORD) {
  const login = await send("/administrators/login", { method: "POST", body: { email, password } });
  return { ...login, cookie: readCookie(login.headers) };
}

/** Opens the link of an invitation, and sets a password. */
export async function followLink(send: Send, link: string, password = PASSWORD) {
  const token = new URL(link).pathname.replace("/admin/reset/", "");
  const answer = await send("/administrators/reset-password", {
    method: "POST",
    body: { token, password },
  });
  return { ...answer, cookie: readCookie(answer.headers) };
}

const readCookie = (headers: Headers) => headers.get("set-cookie")?.split(";", 1)[0] ?? "";

interface SignedIn {
  readonly id: string;
  readonly name: string;
  readonly cookie: string;
}

/** Somebody with the cookie of a sign-in. */
export function createPerson(send: Send, { id, name, cookie }: SignedIn) {
  const read = (path: string) => send(path, { cookie });
  const write = (method: string, path: string, body?: object) =>
    send(path, { method, cookie, ...(body === undefined ? {} : { body }) });
  return {
    id,
    name,
    cookie,
    read,
    create: (collection: string, body: object) => write("POST", `/${collection}?depth=0`, body),
    save: (collection: string, documentId: string, body: object) =>
      write("PATCH", `/${collection}/${documentId}?depth=0`, body),
    write,
    command: (path: string, body: object, key: string = randomUUID()) =>
      send(`/platform${path}`, { method: "POST", cookie, body, key }),
    publish: (collection: string, documentId: string, version: number, operation = "publish") =>
      write("POST", `/${collection}/${documentId}/${operation}`, { version }),
  };
}

export type Person = ReturnType<typeof createPerson>;
export type Environment = Awaited<ReturnType<typeof startEnvironment>>;

const endpointSchema = z.object({ path: z.string(), method: z.string() });

const readEndpoints = (prefix: string, found: unknown, id: string) =>
  z
    .array(endpointSchema)
    .parse(found === false ? [] : found)
    .map(({ path, method }) => ({
      name: `${method} ${prefix}${path}`,
      method: method.toUpperCase(),
      path: `${prefix}${path}`.replaceAll(/:[a-z]+\??/gi, id),
    }));

/** Every address of the CMS, also those that Payload adds, for a record that exists. */
export async function listEndpoints({ payload }: Pick<Environment, "payload">) {
  const ofCollections = payload.config.collections.map(async ({ slug, endpoints }) => {
    const { docs } = await payload.find({ overrideAccess: true, collection: slug, limit: 1 });
    return readEndpoints(`/${slug}`, endpoints, String(docs[0]?.id ?? randomUUID()));
  });
  return [
    ...readEndpoints("", payload.config.endpoints, randomUUID()),
    ...(await Promise.all(ofCollections)).flat(),
  ];
}

const savedSchema = z.object({ doc: z.object({ id: z.string(), version: z.number() }) });

/** The identifier and the version in the answer to a save. */
export function readSaved({ status, body }: { status: number; body: unknown }) {
  if (status >= 300) throw new Error(`Not saved: ${status} ${JSON.stringify(body)}`);
  return savedSchema.parse(body).doc;
}

const publicationSchema = z.object({
  id: z.string(),
  state: z.string(),
  version: z.number(),
  operation: z.string(),
  attempts: z.number(),
  reasons: z
    .array(z.object({ field: z.string(), code: z.string(), message: z.string() }))
    .nullish(),
  currentVersion: z.number().nullish(),
  answeredAt: z.string().nullish(),
});

export function readPublication({ status, body }: { status: number; body: unknown }) {
  if (status !== 200) throw new Error(`Not published: ${status} ${JSON.stringify(body)}`);
  return publicationSchema.parse(body);
}

/** The audit of the CMS, the oldest entry first, as somebody reads it who may. */
export async function readCmsAudit(person: Person, query = "") {
  const answer = await person.read(`/audit-entries?sort=at&depth=0&pagination=false${query}`);
  if (answer.status !== 200) throw new Error(`Not read: ${answer.status}`);
  return z.object({ docs: z.array(auditSchema) }).parse(answer.body).docs;
}

const auditSchema = z.object({
  administrator: z.string().nullish(),
  name: z.string().nullish(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullish(),
  result: z.string(),
  details: z.record(z.string(), z.json()),
});

const createdSchema = z.object({ doc: z.object({ id: z.string() }) });

/** The identifier of something that has no versions, such as a role. */
export function readId({ status, body }: { status: number; body: unknown }): string {
  if (status >= 300) throw new Error(`Not saved: ${status} ${JSON.stringify(body)}`);
  return createdSchema.parse(body).doc.id;
}

/** The publications of a document as the panel reads them, the oldest first. */
export async function readPublications(person: Person, documentId: string) {
  const { body } = await person.read(
    `/publications?where[documentId][equals]=${documentId}&sort=createdAt&depth=0&limit=100`,
  );
  return z.object({ docs: z.array(publicationSchema) }).parse(body).docs;
}

const errorsSchema = z.object({ errors: z.array(z.object({ message: z.string() })).min(1) });

export function readMessage({ body }: { body: unknown }): string {
  return errorsSchema.parse(body).errors[0]?.message ?? "";
}

function chunk(type: string, data: Buffer): Buffer {
  const content = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const [length, checksum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE(crc32(content));
  return Buffer.concat([length, content, checksum]);
}

/** A black picture of this size. With `bytes`, a comment fills the file up to exactly this many. */
export function createPng(width: number, height: number, bytes?: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(1, 8);
  const rows = Buffer.alloc((1 + Math.ceil(width / 8)) * height);
  const parts = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ];
  const size = Buffer.concat(parts).length;
  if (bytes !== undefined) parts.splice(2, 0, chunk("tEXt", Buffer.alloc(bytes - size - 12, "a")));
  return Buffer.concat(parts);
}

/** Uploads a file as the form of the panel does. */
export async function upload(
  person: Person,
  content: Buffer,
  { name = "banner.png", type = "image/png", ...values }: UploadOptions = {},
) {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(content)], { type }), name);
  form.set("_payload", JSON.stringify(values));
  return person.write("POST", "/pictures?depth=0", form);
}

interface UploadOptions {
  readonly name?: string;
  readonly type?: string;
  readonly alt?: string;
  readonly decorative?: boolean;
  readonly uploadKey?: string;
}

const pictureSchema = z.object({
  doc: z.object({
    id: z.string(),
    prefix: z.string(),
    _objectKey: z.string(),
    filename: z.string(),
  }),
});

/** The identifier and the place of a stored picture. */
export function readUploaded({ status, body }: { status: number; body: unknown }) {
  if (status !== 201) throw new Error(`Not uploaded: ${status} ${JSON.stringify(body)}`);
  const { id, prefix, _objectKey: key, filename } = pictureSchema.parse(body).doc;
  return { id, path: `${prefix}/${key}/${filename}` };
}
