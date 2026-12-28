import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { PUBLIC_NAMES } from "@knit-arcade/operations/inventory";

/** The addresses of a name. Without an answer there are none. */
type Resolve = (name: string) => Promise<readonly string[]>;

const LOCAL = /^(localhost|127\.[\d.]+|::1)$/;

/**
 * Fails if an address leads to production, by its name or in DNS. Every suite and program calls it before its first
 * connection. The address can be a URL or a host.
 */
export async function refuseProduction(
  address: string,
  resolve: Resolve = resolveName,
): Promise<void> {
  await Promise.all(findHosts(address).map((host) => refuseHost(host, resolve)));
}

async function refuseHost(host: string, resolve: Resolve): Promise<void> {
  if (LOCAL.test(host)) return;
  // The address itself can contain a password.
  const refusal = new Error(`${host} belongs to production. Tests need stores of their own`);
  if (PUBLIC_NAMES.some((name) => host === name || host.endsWith(`.${name}`))) throw refusal;
  const [own, production] = await Promise.all([
    isIP(host) ? [host] : resolve(host),
    Promise.all(PUBLIC_NAMES.map(resolve)),
  ]);
  const servers = new Set(production.flat());
  if (own.some((ip) => servers.has(ip))) throw refusal;
}

/** The client of PostgreSQL also takes the host from the options of an address. */
function findHosts(address: string): string[] {
  const url = parse(address.includes("://") ? address : `tcp://${address}`);
  return [url.hostname, ...url.searchParams.getAll("host")].filter(Boolean).map(normalize);
}

/** Only the parser for the web knows each spelling of a host. */
function normalize(host: string): string {
  return parse(`http://${host}`).hostname.replace(/^\[|\]$|\.$/g, "");
}

/** The error of the parser would show the whole address, with its password. */
function parse(address: string): URL {
  const url = URL.parse(address);
  if (url === null) throw new Error("The address of a store or a service cannot be read");
  return url;
}

async function resolveName(name: string): Promise<string[]> {
  const found = await lookup(name, { all: true }).catch(() => []);
  return found.map(({ address }) => address);
}
