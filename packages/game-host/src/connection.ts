import {
  type Capability,
  emptySchema,
  type GameManifest,
  type GameRequest,
  grantCapabilities,
  HANDSHAKE_VERSION,
  handshakePayloadSchema,
  type HandshakeResult,
  type IncomingMessage,
  type MessageReceiver,
  type MessageTarget,
  METHOD_CAPABILITIES,
  negotiateVersion,
  PROTOCOL,
  type ProtocolErrorCode,
  readRequestId,
  requestSchema,
  type SessionEndReason,
  SUPPORTED_VERSIONS,
} from "@knit-arcade/game-protocol";

export interface GameConnectionOptions {
  readonly manifest: Pick<GameManifest, "protocolVersions" | "capabilities">;
  readonly sessionId: string;
  readonly gameOrigin: string;
  /** The window of the platform, which receives the messages. */
  readonly platformWindow: MessageReceiver;
  /** The window of the game, or null while there is none. */
  readonly gameWindow: () => MessageTarget | null;
  /** Called after each successful handshake. */
  readonly onConnected: (agreement: HandshakeResult) => void;
  /** Called if the game and the platform have no version in common. */
  readonly onUnsupported: () => void;
}

export interface PlatformConnection {
  /** Tells the game that its session is over. */
  sendEnded(reason: SessionEndReason): void;
  /** Stops listening. No message is handled afterwards. */
  dispose(): void;
}

type Outcome =
  | { readonly ok: true; readonly result: unknown }
  | {
      readonly ok: false;
      readonly code: ProtocolErrorCode;
      readonly message: string;
      readonly supportedVersions?: readonly number[];
    };

/** Answers the messages of one game. Knows windows and origins, but no document. */
export function connectGame(options: GameConnectionOptions): PlatformConnection {
  let agreement: HandshakeResult | undefined;

  // [impl:engineering-foundation/fr-013#1]
  const receive = (event: IncomingMessage): void => {
    if (event.source === null || event.source !== options.gameWindow()) return;
    if (event.origin !== options.gameOrigin) return;

    const request = requestSchema.safeParse(event.data);
    if (request.success) {
      const { id, method } = request.data;
      const outcome = answer(request.data);
      // A game that connects again reads the answer in the version of the handshake.
      respond(id, outcome, method === "handshake" ? HANDSHAKE_VERSION : currentVersion());
      return;
    }
    const id = readRequestId(event.data);
    if (id === undefined) return;
    respond(id, invalid("The message does not fit the protocol"), currentVersion());
  };

  const answer = (request: GameRequest): Outcome => {
    if (request.method === "handshake") return shakeHands(request);
    if (agreement === undefined) {
      return { ok: false, code: "handshake_required", message: "Send the handshake first" };
    }
    return answerRequest(request, agreement);
  };

  // [impl:engineering-foundation/fr-010#1]
  // [impl:engineering-foundation/fr-011#1]
  // [impl:engineering-foundation/fr-020#1]
  const shakeHands = (request: GameRequest): Outcome => {
    if (request.version !== HANDSHAKE_VERSION) return unsupported([HANDSHAKE_VERSION]);
    const payload = handshakePayloadSchema.safeParse(request.payload);
    if (!payload.success) return invalid("The handshake is incomplete");

    const { manifest, sessionId } = options;
    const { supportedVersions, requestedCapabilities } = payload.data;
    const version = negotiateVersion(
      SUPPORTED_VERSIONS,
      supportedVersions,
      manifest.protocolVersions,
    );
    if (version === undefined) {
      options.onUnsupported();
      return unsupported(SUPPORTED_VERSIONS);
    }
    const capabilities = grantCapabilities(requestedCapabilities, manifest.capabilities);
    agreement = { version, sessionId, capabilities };
    options.onConnected(agreement);
    return { ok: true, result: agreement };
  };

  const currentVersion = (): number => agreement?.version ?? HANDSHAKE_VERSION;

  const respond = (correlationId: string, outcome: Outcome, version: number): void => {
    if (outcome.ok) {
      send({ kind: "response", version, correlationId, ok: true, result: outcome.result });
    } else {
      const { ok, ...error } = outcome;
      send({ kind: "response", version, correlationId, ok, error });
    }
  };

  const send = (message: Record<string, unknown>): void => {
    options
      .gameWindow()
      ?.postMessage(
        { protocol: PROTOCOL, id: crypto.randomUUID(), ...message },
        options.gameOrigin,
      );
  };

  options.platformWindow.addEventListener("message", receive);

  return {
    sendEnded: (reason) => {
      if (agreement === undefined) return;
      const { version } = agreement;
      send({ kind: "event", version, name: "session.ended", payload: { reason } });
    },
    dispose: () => options.platformWindow.removeEventListener("message", receive),
  };
}

// [impl:engineering-foundation/fr-012#1]
// [impl:engineering-foundation/fr-014#1]
// [impl:engineering-foundation/fr-017#1]
function answerRequest(request: GameRequest, agreement: HandshakeResult): Outcome {
  if (request.version !== agreement.version) return unsupported([agreement.version]);
  const needed = METHOD_CAPABILITIES.get(request.method);
  if (needed === undefined) {
    return { ok: false, code: "unknown_method", message: "There is no such method" };
  }
  if (!agreement.capabilities.includes(needed)) return denied(needed);
  // The only method so far, `diagnostics.ping`, takes and returns nothing.
  if (!emptySchema.safeParse(request.payload).success) return invalid("The payload is invalid");
  return { ok: true, result: {} };
}

function invalid(message: string): Outcome {
  return { ok: false, code: "invalid_message", message };
}

function denied(capability: Capability): Outcome {
  return { ok: false, code: "capability_denied", message: `Needs the capability ${capability}` };
}

function unsupported(supportedVersions: readonly number[]): Outcome {
  const message = "This protocol version is not supported";
  return { ok: false, code: "unsupported_version", message, supportedVersions };
}
