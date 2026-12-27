import {
  type AccountState,
  type Credentials,
  credentialsSchema,
  type FieldError,
  signOutSchema,
} from "@knit-arcade/contracts";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment } from "../../environment.ts";
import { readAccount } from "./accounts.ts";
import type { Dependencies } from "./dependencies.ts";
import { checkEmail } from "./email-address.ts";
import { refuseFields } from "./fields.ts";
import type { SignedIn } from "./open-session.ts";
import { countCharacters, MAX_PASSWORD_LENGTH } from "./password-rules.ts";
import { register } from "./register.ts";
import { signIn } from "./sign-in.ts";
import { signOut } from "./sign-out.ts";

type RequestContext = Context<ApiEnvironment>;

const keySchema = z.uuid();

export function createIdentityRoutes(dependencies: Dependencies): Hono<ApiEnvironment> {
  const { database } = dependencies;
  const routes = new Hono<ApiEnvironment>();

  routes.post("/auth/register", async (context) => {
    const { isRepeated, ...signedIn } = await register(dependencies, {
      key: readKey(context),
      ...(await readBody(context, credentialsSchema)),
      clientAddress: readClientAddress(context),
      replaced: context.get("player"),
    });
    if (isRepeated) context.header("idempotent-replay", "true");
    return answerSignedIn(context, signedIn, isRepeated ? 200 : 201);
  });

  routes.post("/auth/sign-in", async (context) => {
    const { emailKey, password } = checkCredentials(await readBody(context, credentialsSchema));
    const signedIn = await signIn(dependencies, {
      emailKey,
      password,
      clientAddress: readClientAddress(context),
      replaced: context.get("player"),
    });
    return answerSignedIn(context, signedIn, 200);
  });

  routes.post("/auth/sign-out", async (context) => {
    const { everywhere } = await readBody(context, signOutSchema);
    await signOut(database, context.get("player"), everywhere);
    context.header("x-session-end", "1");
    return context.body(null, 204);
  });

  routes.get("/account", async (context) => {
    const player = context.get("player");
    const account = player && (await readAccount(database, player.accountId));
    return context.json({ account: account ?? null } satisfies AccountState);
  });

  return routes;
}

/** Hands the proof of the session to the gateway, which turns it into a cookie. */
function answerSignedIn(context: RequestContext, { account, token }: SignedIn, status: 200 | 201) {
  context.header("x-session-start", token);
  return context.json(account, status);
}

/** A sign-in says nothing about the rules for new passwords, and only refuses what no account can have. */
function checkCredentials({ email, password }: Credentials): {
  emailKey: string;
  password: string;
} {
  const checked = checkEmail(email);
  const fields: FieldError[] = [];
  if (checked.status === "refused") fields.push({ field: "email", rule: checked.rule });
  if (password === "") fields.push({ field: "password", rule: "required" });
  if (countCharacters(password) > MAX_PASSWORD_LENGTH) {
    fields.push({ field: "password", rule: "too_long" });
  }
  if (fields.length > 0) throw refuseFields(fields);
  return { emailKey: checked.emailKey, password };
}

function readKey(context: RequestContext): string {
  const key = keySchema.safeParse(context.req.header("idempotency-key"));
  if (!key.success) throw refuseFields([{ field: "Idempotency-Key", rule: "invalid" }]);
  return key.data.toLowerCase();
}

/** The gateway always sends it. Requests without one share their limits. */
function readClientAddress(context: RequestContext): string {
  return context.req.header("x-client-address") ?? "unknown";
}

/** No body counts as an empty one. */
async function readBody<Schema extends z.ZodType>(
  context: RequestContext,
  schema: Schema,
): Promise<z.output<Schema>> {
  const text = await context.req.text();
  const parsed = schema.safeParse(parseJson(text === "" ? "{}" : text));
  if (parsed.success) return parsed.data;
  throw refuseFields(
    parsed.error.issues.map(({ path }) => ({ field: path.join("."), rule: "invalid" })),
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
