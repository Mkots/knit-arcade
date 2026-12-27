import {
  accountDeletionSchema,
  type AccountState,
  type Credentials,
  credentialsSchema,
  emailChangeSchema,
  type EmailConfirmationResult,
  emailConfirmationSchema,
  type FieldError,
  passwordChangeSchema,
  passwordResetConfirmationSchema,
  passwordResetSchema,
  signOutSchema,
} from "@knit-arcade/contracts";
import { type Context, Hono } from "hono";
import { z } from "zod";

import type { ApiEnvironment, Player } from "../../environment.ts";
import { readAccount, signInRequired } from "./accounts.ts";
import { requestConfirmation, requestEmailChange } from "./change-email.ts";
import { changePassword } from "./change-password.ts";
import { closeAccount } from "./close-account.ts";
import { confirmEmail } from "./confirm-email.ts";
import type { Dependencies } from "./dependencies.ts";
import { checkEmail } from "./email-address.ts";
import { exportAccount } from "./export-account.ts";
import { refuseFields } from "./fields.ts";
import type { SignedIn } from "./open-session.ts";
import { countCharacters, MAX_PASSWORD_LENGTH } from "./password-rules.ts";
import { register } from "./register.ts";
import { requestReset, resetPassword } from "./reset-password.ts";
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
    return answerSessionEnd(context);
  });

  routes.post("/auth/password-reset", async (context) => {
    const { email } = await readBody(context, passwordResetSchema);
    await requestReset(dependencies, { email, clientAddress: readClientAddress(context) });
    return context.json({}, 202);
  });

  routes.post("/auth/password-reset/confirm", async (context) => {
    await resetPassword(dependencies, await readBody(context, passwordResetConfirmationSchema));
    return answerSessionEnd(context);
  });

  routes.post("/auth/email/confirm", async (context) => {
    const { token } = await readBody(context, emailConfirmationSchema);
    const result = await confirmEmail(dependencies, token);
    return context.json({ result } satisfies EmailConfirmationResult);
  });

  addAccountRoutes(routes, dependencies);
  return routes;
}

/** Everything about the account of the player who asks. */
function addAccountRoutes(routes: Hono<ApiEnvironment>, dependencies: Dependencies): void {
  const { database } = dependencies;

  routes.get("/account", async (context) => {
    const player = context.get("player");
    const account = player && (await readAccount(database, player.accountId));
    return context.json({ account: account ?? null } satisfies AccountState);
  });

  routes.put("/account/password", async (context) => {
    const player = requirePlayer(context);
    await changePassword(dependencies, player, await readBody(context, passwordChangeSchema));
    return context.body(null, 204);
  });

  routes.put("/account/email", async (context) => {
    const player = requirePlayer(context);
    const request = await readBody(context, emailChangeSchema);
    return context.json(await requestEmailChange(dependencies, player, request), 202);
  });

  routes.post("/account/email/verification", async (context) => {
    await requestConfirmation(dependencies, requirePlayer(context));
    return context.json({}, 202);
  });

  routes.post("/account/export", async (context) => {
    const { name, content } = await exportAccount(dependencies, requirePlayer(context));
    context.header("content-disposition", `attachment; filename="${name}"`);
    context.header("content-type", "application/json; charset=utf-8");
    return context.body(content);
  });

  routes.post("/account/delete", async (context) => {
    const player = requirePlayer(context);
    const { currentPassword } = await readBody(context, accountDeletionSchema);
    await closeAccount(dependencies, player, currentPassword);
    return answerSessionEnd(context);
  });
}

function requirePlayer(context: RequestContext): Player {
  const player = context.get("player");
  if (player === undefined) throw signInRequired();
  return player;
}

/** Lets the gateway remove the cookie of this browser. */
function answerSessionEnd(context: RequestContext) {
  context.header("x-session-end", "1");
  return context.body(null, 204);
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
