export { type Capability, grantCapabilities, METHOD_CAPABILITIES } from "./capabilities.ts";
export { type GameManifest, gameManifestSchema } from "./manifest.ts";
export {
  emptySchema,
  type GameRequest,
  HANDSHAKE_VERSION,
  handshakePayloadSchema,
  type HandshakeResult,
  handshakeResultSchema,
  HOST_ORIGIN_PARAMETER,
  type PlatformMessage,
  platformMessageSchema,
  PROTOCOL,
  type ProtocolError,
  type ProtocolErrorCode,
  readRequestId,
  requestSchema,
  sessionEndedPayloadSchema,
  type SessionEndReason,
  SUPPORTED_VERSIONS,
} from "./messages.ts";
export type { IncomingMessage, MessageReceiver, MessageTarget } from "./transport.ts";
export { negotiateVersion } from "./versions.ts";
