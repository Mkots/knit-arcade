import { argon2, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { unavailable } from "../../refusal.ts";

/** The minimum that OWASP recommends for Argon2id. A stored hash has its own, so these can rise. */
const PARAMETERS = { memory: 19_456, passes: 2, parallelism: 1 } as const;
const SALT_BYTES = 16;
const TAG_BYTES = 32;
/** Each needs 19 MB and a thread that the rest of the process misses. */
const MAX_PARALLEL = 2;
const MAX_WAIT_MS = 3000;

const FORMAT = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w+/]+)\$([\w+/]+)$/;

interface Parameters {
  readonly memory: number;
  readonly passes: number;
  readonly parallelism: number;
}

interface PasswordsOptions {
  readonly random: (size: number) => Buffer;
  readonly maxWaitMs?: number;
}

export interface Passwords {
  hash(password: string): Promise<string>;
  /** Compares with a stored hash. Without one, it does the same work and answers no. */
  verify(password: string, stored: string | undefined): Promise<boolean>;
}

const deriveKey = promisify(argon2);

const encode = (bytes: Buffer): string => bytes.toString("base64").replaceAll("=", "");

/** Stands for the hash of an account that does not exist. No password leads to a tag of zeros. */
const NOBODY = format(PARAMETERS, Buffer.alloc(SALT_BYTES), Buffer.alloc(TAG_BYTES));

export function createPasswords({ random, maxWaitMs = MAX_WAIT_MS }: PasswordsOptions): Passwords {
  const inTurn = createQueue(maxWaitMs);
  return {
    hash: async (password) => {
      const salt = random(SALT_BYTES);
      const tag = await inTurn(() => derive(password, PARAMETERS, salt, TAG_BYTES));
      return format(PARAMETERS, salt, tag);
    },
    verify: async (password, stored = NOBODY) => {
      const { parameters, salt, tag } = parse(stored);
      const derived = await inTurn(() => derive(password, parameters, salt, tag.length));
      return timingSafeEqual(derived, tag);
    },
  };
}

/** Tells whether the hash was made with other parameters than those of today. */
export function isOutdated(stored: string): boolean {
  const { memory, passes, parallelism } = parse(stored).parameters;
  return (
    memory !== PARAMETERS.memory ||
    passes !== PARAMETERS.passes ||
    parallelism !== PARAMETERS.parallelism
  );
}

function derive(
  password: string,
  parameters: Parameters,
  salt: Buffer,
  tagLength: number,
): Promise<Buffer> {
  const message = password.normalize("NFC");
  return deriveKey("argon2id", { ...parameters, message, nonce: salt, tagLength });
}

function format({ memory, passes, parallelism }: Parameters, salt: Buffer, tag: Buffer): string {
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(salt)}$${encode(tag)}`;
}

function parse(stored: string): { parameters: Parameters; salt: Buffer; tag: Buffer } {
  const [, memory, passes, parallelism, salt, tag] = FORMAT.exec(stored) ?? [];
  if (salt === undefined || tag === undefined)
    throw new Error("A stored password has no valid form");
  return {
    parameters: {
      memory: Number(memory),
      passes: Number(passes),
      parallelism: Number(parallelism),
    },
    salt: Buffer.from(salt, "base64"),
    tag: Buffer.from(tag, "base64"),
  };
}

/** Runs a few tasks at once. The others wait for their turn, and are refused as unavailable if that takes too long. */
function createQueue(maxWaitMs: number): <Result>(task: () => Promise<Result>) => Promise<Result> {
  let running = 0;
  const waiting = new Set<() => void>();

  const waitForTurn = async (): Promise<void> => {
    if (running < MAX_PARALLEL) {
      running += 1;
      return;
    }
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    waiting.add(resolve);
    const timer = setTimeout(() => {
      waiting.delete(resolve);
      reject(unavailable());
    }, maxWaitMs);
    await promise.finally(() => clearTimeout(timer));
  };

  return async (task) => {
    await waitForTurn();
    try {
      return await task();
    } finally {
      const [next] = waiting;
      // The place goes to the next one directly, so nobody can come between.
      if (next === undefined) {
        running -= 1;
      } else {
        waiting.delete(next);
        next();
      }
    }
  };
}
