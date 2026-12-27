import { gameListSchema, lobbyContentSchema, tournamentListSchema } from "@knit-arcade/contracts";
import { z } from "zod";

import { ANSWER_TIMEOUT_MS } from "./command-times.ts";
import { type Ask, nameFailure, toSample } from "./requests.ts";
import type { Sample } from "./samples.ts";

const PAGES = ["/", "/games", "/games/meteor-rush", "/tournaments", "/rankings"] as const;

/** What pages ask for after they were rendered. */
const DATA: readonly { readonly path: string; readonly schema: z.ZodType }[] = [
  { path: "/games?locale=en", schema: gameListSchema },
  { path: "/lobby?locale=en", schema: lobbyContentSchema },
  { path: "/tournaments?state=running&locale=en", schema: tournamentListSchema },
  { path: "/leaderboards/season?locale=en", schema: z.object({ entries: z.array(z.unknown()) }) },
];

interface VisitorsOptions {
  readonly web: string;
  readonly ask: Ask;
  readonly count: number;
  /** Each visitor sends one request in this time. */
  readonly everyMs: number;
  readonly record: (sample: Sample) => void;
}

/** Guests who only look around. Every second one asks for pages, the others for data. */
export function startVisitors({ web, ask, count, everyMs, record }: VisitorsOptions): Disposable {
  const visit = async (visitor: number, round: number): Promise<void> => {
    // Half of the visitors, so that both kinds have the same share.
    const step = Math.floor(visitor / 2) + round;
    if (visitor % 2 === 0) {
      record(await readPage(web, PAGES[step % PAGES.length] ?? "/"));
      return;
    }
    const wanted = DATA[step % DATA.length];
    if (wanted !== undefined) record(toSample("data", await ask(wanted)));
  };
  const timers = new Set<NodeJS.Timeout>();
  for (let visitor = 0; visitor < count; visitor += 1) {
    let round = 0;
    const next = (): void => {
      void visit(visitor, round);
      round += 1;
    };
    // They come one after the other, and not all at the same instant.
    const first = setTimeout(
      () => {
        timers.delete(first);
        timers.add(setInterval(next, everyMs));
        next();
      },
      (everyMs * visitor) / count,
    );
    timers.add(first);
  }
  return {
    [Symbol.dispose]: () => {
      for (const timer of timers) clearTimeout(timer);
    },
  };
}

/** The time counts until the last byte. */
async function readPage(web: string, path: string): Promise<Sample> {
  const at = performance.now();
  const finish = (result: Pick<Sample, "outcome" | "code">): Sample => ({
    measure: "page",
    at,
    ms: performance.now() - at,
    ...result,
  });
  try {
    const answer = await fetch(new URL(path, web), {
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
    const text = await answer.text();
    if (!answer.ok) return finish({ outcome: "failed", code: `http_${answer.status}` });
    return text.includes("</html>")
      ? finish({ outcome: "answered" })
      : finish({ outcome: "failed", code: "incomplete_page" });
  } catch (error) {
    return finish({ outcome: "failed", code: nameFailure(error) });
  }
}
