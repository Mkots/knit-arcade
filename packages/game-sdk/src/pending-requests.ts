import type { ProtocolError } from "@knit-arcade/game-protocol";
import type { z } from "zod";

import { GameSdkError } from "./errors.ts";

interface PendingRequest {
  readonly succeed: (result: unknown) => void;
  readonly fail: (error: GameSdkError) => void;
}

/** The requests that wait for a response. Each one is settled exactly once. */
export class PendingRequests {
  readonly #requests = new Map<string, PendingRequest>();

  // [impl:engineering-foundation/fr-015#1]
  // [impl:engineering-foundation/fr-016#1]
  add<T>(id: string, schema: z.ZodType<T>, timeoutMs: number): Promise<T> {
    const { promise, resolve, reject } = Promise.withResolvers<T>();
    const settle = (): void => {
      clearTimeout(timer);
      this.#requests.delete(id);
    };
    const fail = (error: GameSdkError): void => {
      settle();
      reject(error);
    };
    const timer = setTimeout(() => {
      fail(new GameSdkError("timeout", `The platform did not answer within ${timeoutMs} ms`));
    }, timeoutMs);
    this.#requests.set(id, {
      fail,
      succeed: (result) => {
        const parsed = schema.safeParse(result);
        if (!parsed.success) {
          fail(new GameSdkError("invalid_response", "The platform sent an unexpected result"));
          return;
        }
        settle();
        resolve(parsed.data);
      },
    });
    return promise;
  }

  succeed(id: string, result: unknown): void {
    this.#requests.get(id)?.succeed(result);
  }

  fail(id: string, error: ProtocolError): void {
    this.#requests.get(id)?.fail(GameSdkError.fromProtocol(error));
  }

  failAll(error: GameSdkError): void {
    for (const request of this.#requests.values()) request.fail(error);
  }
}
