import { z } from "zod";

const instantSchema = z.iso.datetime({ precision: 3 });

/** What a player sees about the account. The identifier is missing on purpose. */
export const accountSchema = z.object({
  nickname: z.string(),
  email: z.string(),
  emailConfirmed: z.boolean(),
  pendingEmail: z.string().nullable(),
  registeredAt: instantSchema,
});

export const accountStateSchema = z.object({ account: accountSchema.nullable() });

/** The shape of a request with an address and a password. The rules of the fields are answered one by one. */
export const credentialsSchema = z.object({
  email: z.string().default(""),
  password: z.string().default(""),
});

export const signOutSchema = z.object({ everywhere: z.boolean().default(false) });

/** Asks for a link with which a forgotten password can be replaced. */
export const passwordResetSchema = z.object({ email: z.string().default("") });

/** The proof from the fragment of a link in an email. */
const linkTokenSchema = z.string().regex(/^[\w-]{43}$/);

export const passwordResetConfirmationSchema = z.object({
  token: linkTokenSchema,
  newPassword: z.string().default(""),
});

export const emailConfirmationSchema = z.object({ token: linkTokenSchema });

export const emailConfirmationResultSchema = z.object({
  result: z.enum(["confirmed", "already_confirmed"]),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().default(""),
  newPassword: z.string().default(""),
});

export const emailChangeSchema = z.object({
  email: z.string().default(""),
  currentPassword: z.string().default(""),
});

export const accountDeletionSchema = z.object({ currentPassword: z.string().default("") });

const fieldRuleSchema = z.enum([
  "required",
  "invalid",
  "too_long",
  "too_short",
  "common",
  "equals_email",
]);

const fieldErrorSchema = z.object({ field: z.string(), rule: fieldRuleSchema });

/** `details` of `invalid_request`. */
export const fieldErrorsSchema = z.object({ fields: z.array(fieldErrorSchema) });

/** `details` of `account_blocked`. Without an end, the block lasts until further notice. */
export const blockDetailsSchema = z.object({ blockedUntil: instantSchema.nullable() });

export type Account = z.infer<typeof accountSchema>;
export type AccountState = z.infer<typeof accountStateSchema>;
export type EmailConfirmationResult = z.infer<typeof emailConfirmationResultSchema>;
export type Credentials = z.infer<typeof credentialsSchema>;
export type SignOut = z.infer<typeof signOutSchema>;
export type FieldRule = z.infer<typeof fieldRuleSchema>;
export type FieldError = z.infer<typeof fieldErrorSchema>;
export type FieldErrors = z.infer<typeof fieldErrorsSchema>;
export type BlockDetails = z.infer<typeof blockDetailsSchema>;
