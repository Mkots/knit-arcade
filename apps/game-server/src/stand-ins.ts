import type { AnyGameModule, GameModule } from "@knit-arcade/game-module";
import {
  createTicketKeys,
  signTicket,
  ticketPrivateKeySchema,
  ticketPublicKeysSchema,
  type TicketSubject,
} from "@knit-arcade/game-tickets";
import {
  type ClientMessage,
  type ServerMessage,
  serverMessageSchema,
} from "@knit-arcade/play-protocol";
import { pino } from "pino";
import { vi } from "vitest";
import { z } from "zod";

import type { PlayPage } from "./admission.ts";
import { systemClock } from "./clock.ts";
import type { PlaySocket } from "./outbox.ts";
import { createPlay, type Play } from "./play.ts";
import type { WorkerEvents, WorkerFailure } from "./supervisor.ts";
import { createWorkerRuntime } from "./worker-runtime.ts";

// What surrounds the server in unit tests: a small game, its worker, the platform and pages. All of it runs in this process.

const tallyCommandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("add"),
    amount: z.int().min(1).max(100),
    note: z.string().optional(),
  }),
  z.object({ kind: z.enum(["win", "lose", "lose-for-good", "throw", "overrate"]) }),
]);
const tallyViewSchema = z.object({ count: z.int() });

interface TallyState {
  readonly count: number;
  readonly performance: number;
  readonly status: "running" | "completed" | "defeated" | "lost";
}

/** Adds numbers. Above 1000 it refuses to go on. */
const tally: GameModule<
  TallyState,
  z.infer<typeof tallyCommandSchema>,
  z.infer<typeof tallyViewSchema>
> = {
  contract: 1,
  gameId: "tally",
  version: "1.4.2",
  commandSchema: tallyCommandSchema,
  viewSchema: tallyViewSchema,
  create: () => ({ count: 0, performance: 500, status: "running" }),
  onCommand: (state, command) => {
    switch (command.kind) {
      case "add":
        return state.count + command.amount > 1000
          ? { rejected: "too_much" }
          : { state: { ...state, count: state.count + command.amount } };
      case "win":
        return { state: { ...state, status: "completed" } };
      case "lose":
        return { state: { ...state, status: "defeated" } };
      case "lose-for-good":
        return { state: { ...state, status: "lost" } };
      case "overrate":
        return { state: { ...state, performance: 1001, status: "completed" } };
      case "throw":
        throw new Error("The tally is broken");
    }
  },
  status: ({ status }) =>
    status === "defeated" || status === "lost"
      ? { kind: "defeated", continueAllowed: status === "defeated" }
      : { kind: status },
  view: ({ count }) => ({ count }),
  result: ({ count, performance }) => ({ score: count, performance, metrics: { additions: 1 } }),
  continue: (state) => ({ ...state, status: "running" }),
};

interface Report {
  readonly id: string;
  readonly kind: string;
  readonly body: Readonly<Record<string, unknown>>;
  readonly authorization: string | null;
  /** Milliseconds since the stand-in exists. */
  readonly at: number;
}

type PlatformAnswer = Response | Promise<Response>;

export function answerWith(status: number, content: object | string): Response {
  const body =
    typeof content === "string"
      ? { error: { code: content, message: "Refused", requestId: "1" } }
      : content;
  return Response.json(body, { status });
}

const START_ANSWER = {
  remainingSeconds: 870,
  offerSeconds: 780,
  leaseSeconds: 60,
  renewEverySeconds: 10,
  disconnectSeconds: 60,
  maxContinues: 2,
};

const offerReportSchema = z.object({ offer: z.object({ number: z.int() }) });

/** The Platform API as the reports see it. A test changes its answers. */
function createPlatformStandIn() {
  const createdAt = performance.now();
  const reports: Report[] = [];
  const usual = ({ kind, body }: Report): Response => {
    if (kind === "start") return answerWith(200, START_ANSWER);
    if (kind === "result") return answerWith(200, { state: "settled" });
    if (kind === "failure") return answerWith(200, { state: "refunded" });
    const { data } = offerReportSchema.safeParse(body);
    const offer = data === undefined ? null : { ...data.offer, buySeconds: 30, holdSeconds: 35 };
    return answerWith(200, { leaseSeconds: 60, offer });
  };
  const platform = {
    reports,
    /** The answer to a report, or nothing for the usual one. */
    answer: (_report: Report): PlatformAnswer | undefined => undefined,
    ofKind: (kind: string): Report[] => reports.filter((report) => report.kind === kind),
    fetch: async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
      const request = new Request(input, init);
      const [kind = "", id = ""] = new URL(request.url).pathname.split("/").toReversed();
      const report = {
        id,
        kind,
        body: z.record(z.string(), z.unknown()).parse(await request.json()),
        authorization: request.headers.get("authorization"),
        at: performance.now() - createdAt,
      };
      reports.push(report);
      const isAborted = new Promise<never>((_, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("Aborted")));
      });
      return Promise.race([platform.answer(report) ?? usual(report), isAborted]);
    },
  };
  return platform;
}

/** Lets this much time pass, and everything happen that is due. */
export async function pass(milliseconds = 0): Promise<void> {
  await vi.advanceTimersByTimeAsync(milliseconds);
}

/** Lets time pass for a page that says every 5 seconds that it is there, and at last does so too. */
export async function stayFor(
  page: Pick<ReturnType<typeof openPageStandIn>, "send">,
  milliseconds: number,
): Promise<void> {
  for (let left = milliseconds; left > 0; left -= 5000) {
    // oxlint-disable-next-line no-await-in-loop -- time passes step by step
    await pass(Math.min(left, 5000));
    page.send({ type: "ping" });
  }
}

/** An answer that never comes. */
export const SILENCE = new Promise<never>(() => undefined);

/** The worker of a game in this process, with the real runtime. It can fail like a process. */
function createWorkerStandIn(module: AnyGameModule, events: WorkerEvents) {
  const received: string[] = [];
  let isReady = true;
  events.onStart();
  let handle = createRuntime();
  function createRuntime() {
    return createWorkerRuntime({
      module,
      clock: systemClock,
      // Messages between processes arrive later, too.
      send: (message) => queueMicrotask(() => isReady && events.onMessage(message)),
    });
  }
  return {
    received,
    fail: (reason: WorkerFailure) => {
      isReady = false;
      events.onFailure(reason);
    },
    recover: () => {
      isReady = true;
      events.onStart();
      handle = createRuntime();
    },
    worker: {
      isReady: () => isReady,
      version: () => module.version,
      send: (message: Parameters<typeof handle>[0]) => {
        received.push(message.type);
        queueMicrotask(() => {
          if (isReady) handle(message);
        });
      },
      stop: () => {
        isReady = false;
      },
    },
  };
}

type Message<Type extends ServerMessage["type"]> = Extract<ServerMessage, { type: Type }>;

/** A page of the platform with its WebSocket. */
function openPageStandIn(play: Pick<Play, "open">, address = "192.0.2.1") {
  const received: ServerMessage[] = [];
  const sent: (() => void)[] = [];
  const state = { closedWith: undefined as number | undefined, waitingBytes: 0, isReading: true };
  let page: PlayPage | undefined;
  const end = (code: number): void => {
    if (state.closedWith !== undefined) return;
    state.closedWith = code;
    queueMicrotask(() => page?.handleClose());
  };
  const socket: PlaySocket = {
    send: (text, onSent) => {
      if (state.closedWith !== undefined) return;
      // Whatever the server sends has to follow the protocol.
      received.push(serverMessageSchema.parse(JSON.parse(text)));
      if (state.isReading) return queueMicrotask(onSent);
      state.waitingBytes += text.length;
      sent.push(onSent);
    },
    bufferedAmount: () => state.waitingBytes,
    close: end,
    terminate: () => end(1006),
    pause: () => undefined,
    resume: () => undefined,
  };
  page = play.open(socket, address);
  const send = (message: ClientMessage | object): void =>
    page?.handleMessage(JSON.stringify(message));
  return {
    received,
    closedWith: () => state.closedWith,
    send,
    sendText: (text: string | undefined) => page?.handleMessage(text),
    hello: (fields: object = { mode: "demo" }) =>
      send({ type: "hello", gameId: "tally", clientVersion: "1.0.0", ...fields }),
    command: (seq: number, body: unknown) => send({ type: "command", seq, body }),
    /** The connection is gone. */
    lose: () => end(1006),
    stopReading: () => {
      state.isReading = false;
    },
    readAgain: () => {
      state.isReading = true;
      state.waitingBytes = 0;
      for (const onSent of sent.splice(0)) onSent();
    },
    ofType: <Type extends ServerMessage["type"]>(type: Type): Message<Type>[] =>
      received.filter((message): message is Message<Type> => message.type === type),
    bye: (): string | undefined =>
      received.flatMap((message) => (message.type === "bye" ? [message.reason] : []))[0],
  };
}

export const SESSION_ID = "0199d2b0-7c1e-7a30-8a51-3f0c2b9e4d10";
const CREDENTIAL = "a-credential-that-only-this-test-knows";

type Subject = Pick<TicketSubject, "sid" | "gid" | "mod" | "major">;
type Purpose = "start" | "resume" | 1 | 2;

/** The complete server without its processes and sockets. */
export function startPlayStandIn(module: AnyGameModule = tally) {
  const platform = createPlatformStandIn();
  const lines: string[] = [];
  const keys = createTicketKeys();
  const privateKey = ticketPrivateKeySchema.parse(keys.privateKey);
  const workers: ReturnType<typeof createWorkerStandIn>[] = [];
  const play = createPlay({
    games: [module.gameId],
    startWorker: (_, events) => {
      const standIn = createWorkerStandIn(module, events);
      workers.push(standIn);
      return standIn.worker;
    },
    internalApiUrl: "http://platform.test",
    credential: CREDENTIAL,
    ticketKeys: ticketPublicKeysSchema.parse(JSON.stringify({ first: keys.publicKey })),
    clock: systemClock,
    logger: pino({ level: "debug" }, { write: (line: string) => void lines.push(line) }),
    fetch: platform.fetch,
  });
  const [worker] = workers;
  if (worker === undefined) throw new Error("There is no worker");
  /** A ticket with this purpose, or for the continue with this number. */
  const sign = (purpose: Purpose = "start", changes: Partial<Subject> = {}): string => {
    const subject = { sid: SESSION_ID, gid: "tally", mod: "tally", major: 1, ...changes };
    const right =
      typeof purpose === "string"
        ? ({ ...subject, purpose } as const)
        : ({ ...subject, purpose: "continue", continue: purpose } as const);
    return signTicket(right, { privateKey, keyId: "first", now: new Date() });
  };
  return {
    play,
    platform,
    worker,
    /** What was logged, one line for each. */
    lines,
    sign,
    openPage: (address?: string) => openPageStandIn(play, address),
    /** A page that has asked for a paid session. */
    openPaid: (purpose?: Purpose, changes?: Partial<Subject>) => {
      const page = openPageStandIn(play);
      page.hello({ mode: "paid", ticket: sign(purpose, changes) });
      return page;
    },
  };
}
