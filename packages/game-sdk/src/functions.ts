import {
  type Capability,
  type EventName,
  type EventPayloads,
  type MethodName,
  type MethodPayloads,
  type MethodResults,
} from "@knit-arcade/game-protocol";

/** The page decides within 85 seconds, because it asks a person. */
const PURCHASE_TIMEOUT_MS = 90_000;

type Remove = () => void;
type WithoutGroup<Name> = Name extends `play.${infer Event}` ? Event : never;

/** The names of the events, without their group. */
export type PlayEvent = WithoutGroup<EventName>;
export type PlayEventPayload<E extends PlayEvent> = EventPayloads[`play.${E}`];
export type Command = MethodPayloads["play.command"]["command"];
export type PurchaseKind = MethodPayloads["purchase.request"]["kind"];
export type PurchaseResult = MethodResults["purchase.request"];
export type SavedGame = MethodResults["storage.load"];
export type SaveRequest = MethodPayloads["storage.save"];
export type SaveResult = MethodResults["storage.save"];
export type GameProgress = MethodResults["progress.list"];
export type GamePreferences = EventPayloads["preferences.changed"];

export interface SentCommand {
  /** The command was handled when `lastSeq` of an event reaches this number. */
  readonly seq: number;
  /** Fails if the page refused the command. It then has no effect. */
  readonly accepted: Promise<void>;
}

/** The lifecycle of game sessions. */
export interface Play {
  /**
   * Everything needed is loaded. The session starts, or goes on, and the events tell the rest.
   * `clientVersion` is the version of this game as `major.minor.patch`.
   */
  ready(clientVersion: string): Promise<void>;
  /** Sends an intent of the visitor, any JSON value of at most 4096 bytes, and gives it the next number. */
  command(command: Command): SentCommand;
  /** Ends the session, or declines an offered continue. */
  exit(): Promise<void>;
  /** Calls the listener for each event of this name. Returns a function that removes it. */
  on<E extends PlayEvent>(event: E, listener: (payload: PlayEventPayload<E>) => void): Remove;
}

export interface Purchases {
  /** Asks the visitor outside of the game. Never repeat it without a new action of the visitor. */
  request(kind: PurchaseKind): Promise<PurchaseResult>;
}

export interface Storage {
  load(): Promise<SavedGame>;
  /** Another device may have saved first. The result then has the current document. */
  save(request: SaveRequest): Promise<SaveResult>;
}

export interface Progress {
  list(): Promise<GameProgress>;
  onUpdated(listener: (progress: GameProgress) => void): Remove;
}

export interface Preferences {
  /** Also calls the listener with the preferences that are known already. */
  onChanged(listener: (preferences: GamePreferences) => void): Remove;
}

/** The groups of functions. A group that was not granted is undefined. */
export interface GameFunctions {
  readonly play: Play | undefined;
  readonly purchases: Purchases | undefined;
  readonly storage: Storage | undefined;
  readonly progress: Progress | undefined;
  readonly preferences: Preferences | undefined;
}

/** What the groups need from the connection. */
export interface FunctionChannel {
  /** Without a limit of its own, a request gets the usual one. */
  readonly call: <M extends MethodName>(
    method: M,
    payload: MethodPayloads[M],
    timeoutMs?: number,
  ) => Promise<MethodResults[M]>;
  readonly listen: <E extends EventName>(
    event: E,
    listener: (payload: EventPayloads[E]) => void,
  ) => Remove;
}

export function offerFunctions(
  channel: FunctionChannel,
  granted: readonly Capability[],
): GameFunctions {
  const offer = <T>(capability: Capability, group: T): T | undefined =>
    granted.includes(capability) ? group : undefined;
  return {
    play: offer("play", createPlay(channel)),
    purchases: offer("purchases", {
      request: (kind) => channel.call("purchase.request", { kind }, PURCHASE_TIMEOUT_MS),
    }),
    storage: offer("storage", {
      load: () => channel.call("storage.load", {}),
      save: (request) => channel.call("storage.save", request),
    }),
    progress: offer("progress", {
      list: () => channel.call("progress.list", {}),
      onUpdated: (listener) => channel.listen("progress.updated", listener),
    }),
    preferences: offer("preferences", {
      onChanged: (listener) => channel.listen("preferences.changed", listener),
    }),
  };
}

function createPlay(channel: FunctionChannel): Play {
  let lastSeq = 0;
  return {
    ready: async (clientVersion) => {
      await channel.call("play.ready", { clientVersion });
    },
    command: (command) => {
      lastSeq += 1;
      const seq = lastSeq;
      const accepted = channel.call("play.command", { seq, command }).then(() => undefined);
      return { seq, accepted };
    },
    exit: async () => {
      await channel.call("play.exit", {});
    },
    on: (event, listener) => channel.listen(`play.${event}`, listener),
  };
}
