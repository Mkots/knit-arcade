import { request as requestHttp } from "node:http";
import { request as requestHttps } from "node:https";
import { text } from "node:stream/consumers";

interface SendOptions {
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly signal: AbortSignal;
}

/** The part of a response that the client of Pier reads. */
export interface Answer {
  readonly ok: boolean;
  readonly status: number;
  readonly json: () => Promise<unknown>;
}

/** Sends a request. `fetch` gives up after five minutes without an answer, and Pier only answers when Compose ended. */
export function send(url: URL, { method, headers, body, signal }: SendOptions): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const start = url.protocol === "https:" ? requestHttps : requestHttp;
    const request = start(url, { method, headers, signal }, (response) => {
      const { statusCode: status = 0 } = response;
      text(response).then(
        (content) =>
          resolve({
            ok: status >= 200 && status < 300,
            status,
            json: async (): Promise<unknown> => JSON.parse(content),
          }),
        reject,
      );
    });
    // Something between here and the server could forget a connection that is silent for minutes.
    request.setSocketKeepAlive(true, 30_000);
    request.once("error", reject);
    request.end(body);
  });
}
