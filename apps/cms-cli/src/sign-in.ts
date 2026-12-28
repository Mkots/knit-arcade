import { randomUUID } from "node:crypto";
import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

import { TOKEN_PREFIX } from "@knit-arcade/contracts";
import { z } from "zod";

import type { Environment } from "./environment.ts";
import { CliError } from "./errors.ts";

type Settings = Pick<Environment, "variables" | "homeDirectory">;

const DEFAULT_ADDRESS = "https://cms.knit-arcade.win";
const OWN_COMPUTER = new Set(["localhost", "127.0.0.1", "[::1]"]);
const TOKEN = new RegExp(`^${TOKEN_PREFIX}[\\w-]{16,}$`);

const hostsSchema = z.record(z.string(), z.object({ token: z.string() }));
type Hosts = z.infer<typeof hostsSchema>;

/** The origin of the CMS. An address with more than that is refused without repeating it, because it may have a password. */
export function readAddress({ variables }: Pick<Settings, "variables">): string {
  const value = variables["KNIT_CMS_URL"] || DEFAULT_ADDRESS;
  const url = URL.parse(value);
  if (url === null || url.href !== `${url.origin}/`)
    throw new CliError(
      "invalid_input",
      `KNIT_CMS_URL has to be an origin such as ${DEFAULT_ADDRESS}, without a path or a user`,
    );
  if (url.protocol === "https:") return url.origin;
  if (url.protocol !== "http:" || !OWN_COMPUTER.has(url.hostname))
    throw new CliError(
      "invalid_input",
      "KNIT_CMS_URL has to begin with https://, except for the own computer",
    );
  if (goesThroughProxy(variables, url.hostname))
    throw new CliError(
      "invalid_input",
      `The proxy would see the token. Add ${url.hostname} to NO_PROXY`,
    );
  return url.origin;
}

/** Reads the variables like Node.js, where an empty `no_proxy` hides `NO_PROXY`. An unencrypted request to the own computer would leave it with the proxy of the environment. */
function goesThroughProxy(variables: Settings["variables"], hostname: string): boolean {
  if (!(variables["http_proxy"] || variables["HTTP_PROXY"])) return false;
  const direct = (variables["no_proxy"] ?? variables["NO_PROXY"] ?? "").split(/[\s,]+/);
  return !["*", hostname, hostname.replace(/^\[|\]$/g, "")].some((name) => direct.includes(name));
}

/** The token of the environment, or the stored one of exactly this address. */
export async function readToken(settings: Settings, origin: string): Promise<string> {
  const given = settings.variables["KNIT_CMS_TOKEN"]?.trim();
  if (given) return checkToken(given, "KNIT_CMS_TOKEN");
  const hosts = await readHosts(settings);
  const stored = Object.hasOwn(hosts, origin) ? hosts[origin] : undefined;
  if (stored === undefined)
    throw new CliError(
      "unauthorized",
      `There is no token for ${origin}. Set KNIT_CMS_TOKEN, or run: knit-cms auth login`,
    );
  return checkToken(stored.token, "The stored token");
}

export function checkToken(value: string, name: string): string {
  if (TOKEN.test(value)) return value;
  throw new CliError(
    "unauthorized",
    `${name} is no access token of the CMS. One begins with ${TOKEN_PREFIX}`,
  );
}

export async function storeToken(settings: Settings, origin: string, token: string): Promise<void> {
  await writeHosts(settings, { ...(await readHosts(settings)), [origin]: { token } });
}

export async function removeToken(settings: Settings, origin: string): Promise<void> {
  const { [origin]: removed, ...others } = await readHosts(settings);
  if (removed !== undefined) await writeHosts(settings, others);
}

function findDirectory({ variables, homeDirectory }: Settings): string {
  const configured = variables["XDG_CONFIG_HOME"] ?? "";
  // The standard says that a relative path does not count.
  return join(isAbsolute(configured) ? configured : join(homeDirectory, ".config"), "knit-cms");
}

async function readHosts(settings: Settings): Promise<Hosts> {
  const path = join(findDirectory(settings), "hosts.json");
  let content: string;
  try {
    // A restored copy can be readable for others.
    await chmod(path, 0o600);
    content = await readFile(path, "utf8");
  } catch (error) {
    if (z.object({ code: z.literal("ENOENT") }).safeParse(error).success) return {};
    throw new CliError("invalid_input", `${path} cannot be read`);
  }
  try {
    return hostsSchema.parse(JSON.parse(content));
  } catch {
    // The reason could repeat a part of the content.
    throw new CliError("invalid_input", `${path} is damaged. Delete it, and sign in again`);
  }
}

/** Puts a complete file into place, which nobody else could read at any moment. */
async function writeHosts(settings: Settings, hosts: Hosts): Promise<void> {
  const directory = findDirectory(settings);
  const temporary = join(directory, `hosts.${randomUUID()}.tmp`);
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await chmod(directory, 0o700);
    await writeFile(temporary, `${JSON.stringify(hosts, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    await rename(temporary, join(directory, "hosts.json"));
  } catch {
    await rm(temporary, { force: true }).catch(() => undefined);
    throw new CliError("invalid_input", `The settings in ${directory} cannot be written`);
  }
}
