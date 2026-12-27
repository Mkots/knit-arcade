import { isDeepStrictEqual } from "node:util";

import type { GameModule } from "../module.ts";

/** What a module must not use, because the result would not follow from the seed, the commands and the time. */
const FORBIDDEN: readonly (readonly [owner: object, name: string])[] = [
  [globalThis, "Date"],
  [Math, "random"],
  [performance, "now"],
  [crypto, "getRandomValues"],
  [crypto, "randomUUID"],
  [globalThis, "setTimeout"],
  [globalThis, "setInterval"],
  [globalThis, "setImmediate"],
  [globalThis, "queueMicrotask"],
  [globalThis, "fetch"],
  [globalThis, "WebSocket"],
];

/** A module that throws when an operation changes its arguments, uses something forbidden, or returns a promise. */
export function watch<State, Command, View>(
  module: GameModule<State, Command, View>,
): GameModule<State, Command, View> {
  return {
    ...module,
    create: (input) => call("create", [input], () => module.create(input)),
    onCommand: (state, command, time) =>
      call("onCommand", [state, command, time], () => module.onCommand(state, command, time)),
    ...(module.tick !== undefined && {
      tick: (state, time) => call("tick", [state, time], () => module.tick?.(state, time) ?? state),
    }),
    status: (state) =>
      call("status", [state], () => {
        // Nothing else asks for them in every state.
        call("view", [state], () => module.view(state));
        call("result", [state], () => module.result(state));
        return module.status(state);
      }),
    view: (state) => call("view", [state], () => module.view(state)),
    result: (state) => call("result", [state], () => module.result(state)),
    continue: (state) => call("continue", [state], () => module.continue(state)),
  };
}

function call<Result>(operation: string, args: readonly unknown[], run: () => Result): Result {
  const before = structuredClone(args);
  const { result, used } = withoutForbidden(run);
  // A module could catch the error of what it used, so this does not depend on it.
  if (used !== undefined) throw new Error(`\`${operation}\` uses \`${used}\``);
  if (!isDeepStrictEqual(args, before)) throw new Error(`\`${operation}\` changes its arguments`);
  if (result instanceof Promise) throw new Error(`\`${operation}\` returns a promise`);
  return result;
}

function withoutForbidden<Result>(run: () => Result): { result: Result; used: string | undefined } {
  let used: string | undefined;
  const originals = FORBIDDEN.map(([owner, name]) => {
    const original = Object.getOwnPropertyDescriptor(owner, name);
    Object.defineProperty(owner, name, {
      configurable: true,
      get: () => {
        used ??= name;
        return original?.get === undefined ? original?.value : original.get.call(owner);
      },
    });
    return { owner, name, original };
  });
  try {
    return { result: run(), used };
  } finally {
    for (const { owner, name, original } of originals) {
      if (original === undefined) Reflect.deleteProperty(owner, name);
      else Object.defineProperty(owner, name, original);
    }
  }
}
