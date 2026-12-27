import {
  type Capability,
  checkDocument,
  type EventName,
  type EventPayloads,
  EVENTS,
  type GameManifest,
  type GameRequest,
  grantCapabilities,
  HANDSHAKE_VERSION,
  handshakePayloadSchema,
  type HandshakeResult,
  type IncomingMessage,
  isMethodName,
  type MessageReceiver,
  type MessageTarget,
  type MethodName,
  type MethodPayloads,
  METHODS,
  negotiateVersion,
  PROTOCOL,
  readRequestId,
  requestSchema,
  type SessionEndReason,
  SUPPORTED_VERSIONS,
} from "@knit-arcade/game-protocol";

import { checkMessageSize, createCommandGate } from "./message-limits.ts";
import { createPlaySession, type PlaySession, type PlaySessionOptions } from "./play-session.ts";
import { type Answer, type GameFunctions, type Refusal, refuse, succeed } from "./services.ts";

export interface GameConnectionOptions {
  readonly manifest: Pick<GameManifest, "protocolVersions" | "capabilities">;
  readonly sessionId: string;
  readonly gameOrigin: string;
  /** The window of the platform, which receives the messages. */
  readonly platformWindow: MessageReceiver;
  /** The window of the game, or null while there is none. */
  readonly gameWindow: () => MessageTarget | null;
  /** What the methods of the game do. */
  readonly functions?: GameFunctions;
  /** Milliseconds that only go forward. */
  readonly now?: () => number;
  /** Called after the answer to each successful handshake. */
  readonly onConnected: (agreement: HandshakeResult) => void;
  /** Called if the game and the platform have no version in common. */
  readonly onUnsupported: () => void;
}

export interface PlatformConnection {
  /** Tells the game something, if it has the capability for it. */
  sendEvent<E extends EventName>(name: E, payload: EventPayloads[E]): void;
  /** Tells the game that its session is over. */
  sendEnded(reason: SessionEndReason): void;
  /** Stops listening. No message is handled or answered afterwards. */
  dispose(): void;
}

type Outcome =
  | { readonly ok: true; readonly result: unknown }
  | (Refusal & { readonly supportedVersions?: readonly number[] });

const readClock = (): number => performance.now();
const NO_FUNCTIONS: GameFunctions = { methods: {} };
const MISSING = refuse("unavailable", "The page does not offer this function");

/** Answers the messages of a game that plays sessions on the Game Server. */
export function connectPlayableGame(
  options: Omit<GameConnectionOptions, "functions">,
  play: PlaySessionOptions,
): { readonly connection: PlatformConnection; readonly session: PlaySession } {
  const session = createPlaySession(play, {
    sendEvent: (name, payload) => connection.sendEvent(name, payload),
    now: options.now ?? readClock,
  });
  const connection = connectGame({
    ...options,
    functions: session.functions,
    onConnected: (agreement) => {
      options.onConnected(agreement);
      if (agreement.capabilities.includes("play")) session.handleConnected();
    },
  });
  return { connection, session };
}

/** Answers the messages of one game. Knows windows and origins, but no document. */
export function connectGame(options: GameConnectionOptions): PlatformConnection {
  const functions = options.functions ?? NO_FUNCTIONS;
  const gate = createCommandGate(options.now ?? readClock);
  const refusals = new Map<string, number>();
  let agreement: HandshakeResult | undefined;
  /** Rises when the game is loaded again, because an answer for the document before it has no receiver. */
  let epoch = 0;

  // [impl:engineering-foundation/fr-013#1]
  const receive = (event: IncomingMessage): void => {
    if (event.source === null || event.source !== options.gameWindow()) return;
    if (event.origin !== options.gameOrigin) return;

    const refusal = checkMessageSize(event.data);
    const request = requestSchema.safeParse(event.data);
    if (refusal === undefined && request.success) {
      handle(request.data);
      return;
    }
    const id = readRequestId(event.data);
    if (id === undefined) return;
    respond(id, refusal ?? invalid("The message does not fit the protocol"), currentVersion());
  };

  const handle = (request: GameRequest): void => {
    const { id, method } = request;
    if (method === "handshake") {
      // A game that connects again reads the answer in the version of the handshake.
      const outcome = shakeHands(request);
      respond(id, outcome, HANDSHAKE_VERSION);
      if (outcome.ok && agreement !== undefined) options.onConnected(agreement);
      return;
    }
    const outcome = answer(request);
    if (!(outcome instanceof Promise)) {
      respond(id, outcome, currentVersion());
      return;
    }
    // The game goes on whatever happens to this one function.
    // [impl:game-integration/fr-020#1]
    const askedIn = epoch;
    const respondLate = (late: Outcome): void => {
      if (askedIn === epoch) respond(id, late, currentVersion());
    };
    outcome.then(respondLate, (error: unknown) => {
      respondLate(refuse("unavailable", "The function failed"));
      // Nobody expected this one, so it has to be seen like every other error of the page.
      throw error;
    });
  };

  // [impl:engineering-foundation/fr-010#1]
  // [impl:engineering-foundation/fr-011#1]
  // [impl:engineering-foundation/fr-020#2]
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
    epoch += 1;
    gate.restart();
    return { ok: true, result: agreement };
  };

  // [impl:engineering-foundation/fr-012#1]
  // [impl:engineering-foundation/fr-014#1]
  // [impl:engineering-foundation/fr-017#1]
  // [impl:game-integration/fr-002#1]
  const answer = ({ method, payload, version }: GameRequest): Outcome | Promise<Outcome> => {
    if (agreement === undefined) return refuse("handshake_required", "Send the handshake first");
    if (version !== agreement.version) return unsupported([agreement.version]);
    if (!isMethodName(method)) return refuse("unknown_method", "There is no such method");
    const definition = METHODS[method];
    const { capability } = definition;
    if (!agreement.capabilities.includes(capability)) return denied(capability);
    return call(method, definition, payload);
  };

  const call = <M extends MethodName>(
    method: M,
    definition: (typeof METHODS)[M],
    content: unknown,
  ): Outcome | Promise<Outcome> => {
    const payload = definition.payload.safeParse(content);
    if (!payload.success) return invalid("The payload is invalid");
    const { [method]: run } = methods;
    if (run === undefined) return MISSING;
    // The schema drops everything that the contract does not name. Events are parsed in the same way.
    // [impl:game-integration/fr-019#1]
    const finish = (answered: Answer<unknown>): Outcome =>
      answered.ok ? succeed(definition.result.parse(answered.result)) : answered;
    const answered = run(payload.data);
    return answered instanceof Promise ? answered.then(finish) : finish(answered);
  };

  const methods: GameFunctions["methods"] = {
    ...functions.methods,
    "diagnostics.ping": () => succeed({}),
    "play.command": (command) => {
      const decision = gate.decide(command, functions.isPlaying?.() ?? false);
      if (decision === "repeated") return succeed({});
      if (decision !== "accepted") return decision;
      return functions.methods["play.command"]?.(command) ?? MISSING;
    },
    "storage.save": (save) =>
      checkSave(save) ?? functions.methods["storage.save"]?.(save) ?? MISSING,
  };

  const currentVersion = (): number => agreement?.version ?? HANDSHAKE_VERSION;

  const respond = (correlationId: string, outcome: Outcome, version: number): void => {
    if (outcome.ok) {
      send({ kind: "response", version, correlationId, ok: true, result: outcome.result });
    } else {
      const { ok, ...error } = outcome;
      refusals.set(error.code, (refusals.get(error.code) ?? 0) + 1);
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
    sendEvent: (name, payload) => {
      if (agreement?.capabilities.includes(EVENTS[name].capability) !== true) return;
      const { version } = agreement;
      send({ kind: "event", version, name, payload: EVENTS[name].payload.parse(payload) });
    },
    sendEnded: (reason) => {
      if (agreement === undefined) return;
      const { version } = agreement;
      send({ kind: "event", version, name: "session.ended", payload: { reason } });
    },
    dispose: () => {
      options.platformWindow.removeEventListener("message", receive);
      epoch += 1;
      if (refusals.size === 0) return;
      // Helps the developer of the game.
      console.info("The game sent messages that were refused", Object.fromEntries(refusals));
      refusals.clear();
    },
  };
}

function checkSave({ document }: MethodPayloads["storage.save"]): Refusal | undefined {
  switch (checkDocument(document)) {
    case "valid":
      return undefined;
    case "invalid":
      return refuse("invalid_message", "The document is not a JSON object with at most 32 levels");
    case "too_large":
      return refuse("storage_too_large", "The document is too large");
  }
}

function invalid(message: string): Refusal {
  return refuse("invalid_message", message);
}

function denied(capability: Capability): Refusal {
  return refuse("capability_denied", `Needs the capability ${capability}`);
}

function unsupported(supportedVersions: readonly number[]): Outcome {
  const message = "This protocol version is not supported";
  return { ...refuse("unsupported_version", message), supportedVersions };
}
