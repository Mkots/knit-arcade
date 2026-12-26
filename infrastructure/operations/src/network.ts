import { resolve4 } from "node:dns/promises";
import { request as requestHttp } from "node:http";
import { request as requestHttps } from "node:https";
import { connect } from "node:net";
import { text } from "node:stream/consumers";
import { TLSSocket } from "node:tls";

const TIMEOUT_MS = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Answer {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: string;
  /** How long the certificate is valid. Without TLS, there is none. */
  readonly days: number | undefined;
}

/** What a visitor can do from outside of the server. */
export interface Network {
  readonly resolve: (name: string) => Promise<readonly string[]>;
  /** Fails if the certificate is not valid for the name. Does not follow a redirect. */
  readonly open: (address: string, headers?: Readonly<Record<string, string>>) => Promise<Answer>;
  readonly isPortOpen: (host: string, port: number) => Promise<boolean>;
}

/** The place of the servers in a test, which are not where the names lead to. */
interface Detour {
  readonly host: string;
  readonly ports: { readonly "http:": number; readonly "https:": number };
  readonly ca: string;
}

export function createNetwork(detour?: Detour): Network {
  return {
    resolve: (name) => resolve4(name).catch(() => []),
    open: (address, headers = {}) =>
      new Promise((resolve, reject) => {
        const url = new URL(address);
        const isSecure = url.protocol === "https:";
        const options = {
          headers: { host: url.hostname, ...headers },
          servername: url.hostname,
          // A connection of its own shows the certificate each time.
          agent: false,
          signal: AbortSignal.timeout(TIMEOUT_MS),
          ...(detour !== undefined && {
            hostname: detour.host,
            port: detour.ports[isSecure ? "https:" : "http:"],
            ca: detour.ca,
          }),
        };
        const request = (isSecure ? requestHttps : requestHttp)(url, options, (response) => {
          const { socket, statusCode: status = 0 } = response;
          const days =
            socket instanceof TLSSocket
              ? (Date.parse(socket.getPeerCertificate().valid_to) - Date.now()) / DAY_MS
              : undefined;
          text(response).then(
            (body) => resolve({ status, headers: response.headers, body, days }),
            reject,
          );
        });
        request.once("error", reject);
        request.end();
      }),
    isPortOpen: (host, port) =>
      new Promise((resolve) => {
        const socket = connect({ host, port, timeout: TIMEOUT_MS / 2 });
        const finish = (isOpen: boolean) => {
          socket.destroy();
          resolve(isOpen);
        };
        socket.once("connect", () => finish(true));
        socket.once("timeout", () => finish(false));
        socket.once("error", () => finish(false));
      }),
  };
}
