import { setTimeout as wait } from "node:timers/promises";

import { PUBLIC_NAMES } from "./inventory.ts";
import type { Network } from "./network.ts";

const PLATFORM = "https://knit-arcade.win";
/** Traefik renews a certificate a month before its end. */
const MINIMUM_DAYS = 14;
/** The database, the ephemeral store, and what Pier reaches on the server itself. */
const PRIVATE_PORTS = [5432, 6379, 9000, 9001, 18080, 18081, 18082, 18083, 18084, 18085, 19000];
const PAUSE_MS = 5000;

interface Check {
  readonly name: string;
  /** Says what is wrong. */
  readonly run: () => Promise<string | undefined>;
}

interface CheckOptions {
  readonly network: Network;
  /** More checks that belong to the result, such as the state of the services. */
  readonly others?: readonly Check[];
  readonly report: (line: string) => void;
  /** How long a check may fail. A new certificate and the first backup need a moment. */
  readonly patienceMs: number;
}

/** Checks production from outside, without changing anything, and returns the names of the failed checks. */
// [impl:production-infrastructure/fr-037#1]
export async function checkProduction({
  network,
  others = [],
  report,
  patienceMs,
}: CheckOptions): Promise<string[]> {
  const deadline = Date.now() + patienceMs;
  // Each one runs, whatever happens to the others.
  const results = await Promise.all(
    [...describeNames(network), ...describeAnswers(network), describePorts(network), ...others].map(
      async ({ name, run }) => ({ name, problem: await repeat(run, deadline) }),
    ),
  );
  for (const { name, problem } of results) {
    report(problem === undefined ? `ok      ${name}` : `FAILED  ${name}: ${problem}`);
  }
  return results.filter(({ problem }) => problem !== undefined).map(({ name }) => name);
}

async function repeat(run: Check["run"], deadline: number): Promise<string | undefined> {
  const problem = await run().catch((error: unknown) => describeError(error));
  if (problem === undefined || Date.now() + PAUSE_MS > deadline) return problem;
  await wait(PAUSE_MS);
  return repeat(run, deadline);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Every name leads to the same server, has a certificate, and sends visitors to it. */
function describeNames({ resolve, open }: Network): Check[] {
  return PUBLIC_NAMES.map((name) => ({
    name,
    run: async () => {
      const [server, addresses] = await Promise.all([resolve("knit-arcade.win"), resolve(name)]);
      if (addresses.length === 0) return "It has no address";
      if (addresses.some((address) => !server.includes(address))) return "It leads elsewhere";
      const { days = 0 } = await open(`https://${name}/`);
      if (days < MINIMUM_DAYS) return `The certificate ends in ${Math.floor(days)} days`;
      const { status, headers } = await open(`http://${name}/path`);
      const isRedirect = [301, 302, 307, 308].includes(status);
      if (isRedirect && headers["location"] === `https://${name}/path`) return undefined;
      return `HTTP answers ${status} and does not lead to HTTPS`;
    },
  }));
}

interface Answer {
  readonly name: string;
  readonly address: string;
  /** The page that asks, if a page of the platform does. */
  readonly origin?: string;
  readonly status: number;
  readonly body?: RegExp;
  readonly headers?: Readonly<Record<string, string | undefined>>;
}

const READY = "https://api.knit-arcade.win/health/ready";
const ANSWERS: readonly Answer[] = [
  {
    name: "redirect of www",
    address: "https://www.knit-arcade.win/play/sandbox?a=1",
    status: 301,
    headers: { location: `${PLATFORM}/play/sandbox?a=1` },
  },
  {
    name: "start page",
    address: `${PLATFORM}/`,
    status: 200,
    body: /<h1[^>]*>Knit Arcade</,
    headers: { "content-security-policy": "frame-ancestors 'none'" },
  },
  {
    name: "backend with its database and its ephemeral store",
    address: READY,
    origin: PLATFORM,
    status: 200,
    body: /"status":"ready"/,
    headers: { "access-control-allow-origin": PLATFORM },
  },
  {
    name: "backend refuses another origin",
    address: READY,
    origin: "https://sandbox.knit-arcade.win",
    status: 200,
    headers: { "access-control-allow-origin": undefined },
  },
  {
    name: "server of the games",
    address: "https://play.knit-arcade.win/health/ready",
    status: 200,
    body: /"status":"ready"/,
  },
  {
    name: "content management with its database",
    address: "https://cms.knit-arcade.win/health/ready",
    status: 200,
  },
  { name: "object storage", address: "https://s3.knit-arcade.win/health", status: 200 },
  {
    name: "backups are private",
    address: "https://s3.knit-arcade.win/knit-arcade-backups",
    status: 403,
  },
  { name: "error tracking", address: "https://errors.knit-arcade.win/health", status: 200 },
  {
    name: "game sandbox",
    address: "https://sandbox.knit-arcade.win/",
    status: 200,
    headers: { "content-security-policy": `frame-ancestors ${PLATFORM}` },
  },
  {
    name: "Memory Grid",
    address: "https://memory.knit-arcade.win/",
    status: 200,
    body: /<title>Memory Grid</,
    headers: { "content-security-policy": `frame-ancestors ${PLATFORM}` },
  },
  {
    name: "Meteor Rush",
    address: "https://meteor.knit-arcade.win/",
    status: 200,
    body: /<title>Meteor Rush</,
    headers: { "content-security-policy": `frame-ancestors ${PLATFORM}` },
  },
  {
    name: "Dungeon Run",
    address: "https://dungeon.knit-arcade.win/",
    status: 200,
    body: /<title>Dungeon Run</,
    headers: { "content-security-policy": `frame-ancestors ${PLATFORM}` },
  },
  {
    name: "component catalog",
    address: "https://ui.knit-arcade.win/",
    status: 200,
    headers: { "content-security-policy": "frame-ancestors 'none'" },
  },
];

function describeAnswers({ open }: Network): Check[] {
  // An application that is not released yet has no answer.
  const expected = ANSWERS.filter(({ address }) =>
    PUBLIC_NAMES.includes(new URL(address).hostname),
  );
  return expected.map(({ name, address, origin, status, body, headers = {} }) => ({
    name,
    run: async () => {
      const answer = await open(address, origin === undefined ? {} : { origin });
      if (answer.status !== status) return `${address} answers ${answer.status}`;
      if (body?.test(answer.body) === false) return `${address} has another content`;
      const wrong = Object.keys(headers).find((key) => answer.headers[key] !== headers[key]);
      return wrong && `${address} has ${wrong}: ${String(answer.headers[wrong])}`;
    },
  }));
}

function describePorts({ resolve, isPortOpen }: Network): Check {
  return {
    name: "private ports",
    run: async () => {
      const [address] = await resolve("knit-arcade.win");
      if (address === undefined) return "The server has no address";
      const states = await Promise.all(PRIVATE_PORTS.map((port) => isPortOpen(address, port)));
      const open = PRIVATE_PORTS.filter((_, index) => states[index]);
      return open.length === 0 ? undefined : `Anyone can reach ${open.join(", ")}`;
    },
  };
}
