import { cmsErrorSchema } from "@knit-arcade/contracts";
import { z } from "zod";

import { CliError, type ErrorCode, LostAnswer } from "./errors.ts";

const REQUEST_SECONDS = 30;
const UPLOAD_SECONDS = 120;

/** Failures before a connection existed, so the CMS cannot have received anything. */
const NOT_CONNECTED =
  /^(?:ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EADDRNOTAVAIL|UND_ERR_CONNECT_TIMEOUT|ERR_TLS_.+|ERR_SSL_WRONG_VERSION_NUMBER|CERT_.+|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_.+)$/;

const CODES: Readonly<Record<number, ErrorCode>> = {
  400: "invalid_input",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "invalid_input",
  415: "invalid_input",
  422: "invalid_input",
  429: "unavailable",
  502: "unavailable",
  503: "unavailable",
  504: "unavailable",
};

const MESSAGES: Readonly<Partial<Record<ErrorCode, string>>> = {
  invalid_input: "The CMS refuses the request",
  forbidden: "The token may not do this",
  not_found: "This does not exist",
  conflict: "Something else was changed meanwhile",
  unavailable: "The CMS cannot be reached at the moment",
};

/** An error of Payload about a field, which it does not give as `reasons`. */
const fieldErrorsSchema = z.object({
  errors: z.array(z.object({ path: z.string(), message: z.string() })).min(1),
});

interface Change<Result> {
  readonly method?: "POST" | "PATCH" | "DELETE";
  readonly path: string;
  readonly body?: unknown;
  readonly schema: z.ZodType<Result>;
  /** The command that shows whether it happened, if the answer is lost. */
  readonly look: string;
}

export interface Client {
  readonly origin: string;
  /** Paths begin after `/api`. */
  readonly read: <Result>(
    path: string,
    schema: z.ZodType<Result>,
    seconds?: number,
  ) => Promise<Result>;
  /** Sends a change once, and never again. */
  readonly change: <Result>(change: Change<Result>) => Promise<Result>;
}

interface Access {
  readonly origin: string;
  readonly token: string;
  readonly fetch: typeof fetch;
}

interface Received {
  readonly status: number;
  readonly body: unknown;
}

export function createClient(access: Access): Client {
  const { origin } = access;
  return {
    origin,
    read: async (path, schema, seconds = REQUEST_SECONDS) => {
      let received: Received;
      try {
        received = await exchange(access, path, { method: "GET" }, seconds);
      } catch (error) {
        if (error instanceof CliError) throw error;
        throw new CliError("unavailable", `${origin} cannot be reached`);
      }
      const { status, body } = received;
      if (!isSuccess(status)) throw await explainRefusal(access, received);
      const parsed = schema.safeParse(body);
      if (parsed.success) return parsed.data;
      throw new CliError(
        "unexpected",
        `The answer of ${origin} cannot be understood. This tool and the CMS may have different versions`,
      );
    },

    change: async ({ method = "POST", path, body: content, schema, look }) => {
      const lost = new LostAnswer(
        `The answer of ${origin} was lost, so it may have happened. Look before you repeat it: ${look}`,
      );
      const isFile = content instanceof FormData;
      let received: Received;
      try {
        received = await exchange(
          access,
          path,
          { method, ...describeBody(content) },
          isFile ? UPLOAD_SECONDS : REQUEST_SECONDS,
        );
      } catch (error) {
        if (error instanceof CliError) throw error;
        if (!isNeverSent(error)) throw lost;
        throw new CliError("unavailable", `${origin} cannot be reached. Nothing was changed`);
      }
      if (isLost(received)) throw lost;
      if (!isSuccess(received.status)) throw await explainRefusal(access, received);
      const parsed = schema.safeParse(received.body);
      if (!parsed.success) throw lost;
      return parsed.data;
    },
  };
}

function describeBody(content: unknown): RequestInit {
  if (content === undefined) return {};
  if (content instanceof FormData) return { body: content };
  return { body: JSON.stringify(content), headers: { "content-type": "application/json" } };
}

// [impl:cms-cli/fr-008#1]
async function exchange(
  { origin, token, fetch: send }: Access,
  path: string,
  init: RequestInit,
  seconds: number,
): Promise<Received> {
  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  headers.set("authorization", `Bearer ${token}`);
  const response = await send(`${origin}/api${path}`, {
    ...init,
    headers,
    // Whoever is behind another address must not get the token.
    redirect: "manual",
    signal: AbortSignal.timeout(Math.ceil(seconds * 1000)),
  });
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
    await response.body?.cancel();
    throw new CliError(
      "unavailable",
      `${origin} leads to another address, which this tool does not follow. Check KNIT_CMS_URL`,
    );
  }
  return { status: response.status, body: readBody(await response.text()) };
}

function readBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isSuccess = (status: number) => status >= 200 && status < 300;

/** The proxy in front of the CMS answered, and only 503 means that it did not pass the request on. */
function isLost({ status, body }: Received): boolean {
  if (status === 502 || status === 504) return true;
  return status >= 500 && status !== 503 && !cmsErrorSchema.safeParse(body).success;
}

/** Looks through the causes, because `fetch` hides the reason there. */
function isNeverSent(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { data } = z.object({ code: z.string() }).safeParse(error);
  if (NOT_CONNECTED.test(data?.code ?? "")) return true;
  // The proxy of the environment did not open the way to the CMS.
  if (error.message.startsWith("Proxy response")) return true;
  return isNeverSent(error.cause);
}

/** The CMS answers 403 to everybody whom it does not know, and only says at one address that a token is not valid. */
async function explainRefusal(access: Access, received: Received): Promise<CliError> {
  if (received.status !== 403) return readRefusal(access.origin, received);
  const token = await exchange(
    access,
    "/access-tokens/current",
    { method: "GET" },
    REQUEST_SECONDS,
  ).catch(() => undefined);
  return readRefusal(access.origin, token?.status === 401 ? token : received);
}

function readRefusal(origin: string, { status, body }: Received): CliError {
  const { data: refusal } = cmsErrorSchema.safeParse(body);
  if (status === 401)
    return new CliError(
      "unauthorized",
      `${origin} does not accept the token. It may be wrong, expired or revoked. Create one at ${origin}/admin/access-tokens`,
    );
  if (refusal === undefined) {
    const code = CODES[status] ?? (status >= 500 ? "unavailable" : "unexpected");
    return new CliError(code, MESSAGES[code] ?? `${origin} answered with the status ${status}`);
  }
  const message = refusal.errors.map((error) => error.message).join(" ");
  const data = refusal.errors.find((error) => error.data)?.data;
  return new CliError(CODES[status] ?? "unexpected", message, readDetails(data));
}

function readDetails(data: z.infer<typeof cmsErrorSchema>["errors"][number]["data"]) {
  const reasons =
    data?.reasons ??
    fieldErrorsSchema
      .safeParse(data)
      .data?.errors.map(({ path, message }) => ({ field: path, code: "invalid_value", message }));
  return {
    ...(reasons && reasons.length > 0 && { reasons }),
    ...(data?.latest && { latest: data.latest }),
  };
}
