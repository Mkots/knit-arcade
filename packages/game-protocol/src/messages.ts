import { z } from "zod";

import { capabilitySchema } from "./capabilities.ts";

export const PROTOCOL = "knit-arcade";

/** The handshake keeps this version forever, because every negotiation starts with it. */
export const HANDSHAKE_VERSION = 1;

/** The versions that this code speaks. */
export const SUPPORTED_VERSIONS: readonly number[] = [1];

/** The parameter in the address of a frame that tells the game the origin of the platform. */
export const HOST_ORIGIN_PARAMETER = "knit-host";

const versionSchema = z.int().positive();
const messageIdSchema = z.string().min(1).max(64);

const envelope = {
  protocol: z.literal(PROTOCOL),
  version: versionSchema,
  id: messageIdSchema,
};

const protocolErrorSchema = z.object({
  // A string, because a newer platform may send a code that this version does not know.
  code: z.string().min(1),
  message: z.string(),
  supportedVersions: z.array(versionSchema).optional(),
  /** When a repetition makes sense. */
  retryAfterMs: z.int().nonnegative().optional(),
});

export const requestSchema = z.object({
  ...envelope,
  kind: z.literal("request"),
  method: z.string().min(1),
  payload: z.unknown(),
});

const successSchema = z.object({
  ...envelope,
  kind: z.literal("response"),
  correlationId: messageIdSchema,
  ok: z.literal(true),
  result: z.unknown(),
});

const failureSchema = z.object({
  ...envelope,
  kind: z.literal("response"),
  correlationId: messageIdSchema,
  ok: z.literal(false),
  error: protocolErrorSchema,
});

const eventSchema = z.object({
  ...envelope,
  kind: z.literal("event"),
  name: z.string().min(1),
  payload: z.unknown(),
});

/** What the platform sends to a game. */
export const platformMessageSchema = z.discriminatedUnion("kind", [
  z.discriminatedUnion("ok", [successSchema, failureSchema]),
  eventSchema,
]);

export const handshakePayloadSchema = z.object({
  supportedVersions: z.array(versionSchema).min(1),
  requestedCapabilities: z.array(z.string()),
});

export const handshakeResultSchema = z.object({
  version: versionSchema,
  sessionId: z.string().min(1),
  capabilities: z.array(capabilitySchema),
});

export const emptySchema = z.object({});

export const sessionEndedPayloadSchema = z.object({ reason: z.enum(["closed", "failed"]) });

export type ProtocolErrorCode =
  | "invalid_message"
  | "unsupported_version"
  | "handshake_required"
  | "unknown_method"
  | "capability_denied"
  | "message_too_large"
  | "rate_limited"
  | "not_playing"
  | "sign_in_required"
  | "not_found"
  | "unavailable"
  | "storage_too_large"
  | "storage_format_outdated";

export type ProtocolError = z.infer<typeof protocolErrorSchema>;
export type GameRequest = z.infer<typeof requestSchema>;
export type PlatformMessage = z.infer<typeof platformMessageSchema>;
export type HandshakeResult = z.infer<typeof handshakeResultSchema>;
export type SessionEndReason = z.infer<typeof sessionEndedPayloadSchema>["reason"];

const identifiableSchema = z.object({
  protocol: z.literal(PROTOCOL),
  kind: z.literal("request"),
  id: messageIdSchema,
});

/** The ID of a request that is invalid otherwise, so that it can be answered. */
export function readRequestId(data: unknown): string | undefined {
  return identifiableSchema.safeParse(data).data?.id;
}
