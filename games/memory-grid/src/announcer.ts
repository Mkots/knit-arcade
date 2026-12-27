import { type MemoryGridView, PAIRS, PAIR_POINTS } from "@knit-arcade/memory-grid-server/messages";

import { describePosition } from "./board.ts";
import type { ClientState } from "./client-state.ts";
import { create } from "./dom.ts";
import { nameMotif } from "./motifs.ts";
import type { Texts } from "./texts/index.ts";

const ANNOUNCED_SECONDS = [10, 30, 60];

type Playing = Extract<ClientState, { screen: "playing" }>;

/** The highest score after a continue, because there is no bonus any more. */
export const HIGHEST_AFTER_CONTINUE = PAIRS * PAIR_POINTS;

/** What a screen reader says about a change. Empty if there is nothing new. */
export function describeChange(previous: ClientState, next: ClientState, texts: Texts): string {
  if (previous === next) return "";
  switch (next.screen) {
    case "playing":
      return describePlaying(previous, next, texts);
    case "paused":
      return `${texts.paused}. ${texts.pausedDetail}`;
    case "offered": {
      const seconds = Math.ceil(next.remainingMs / 1000);
      return texts.offerAnnounced(next.view.score, HIGHEST_AFTER_CONTINUE, seconds);
    }
    case "ended":
      return `${titleOfEnd(next, texts)} ${texts.resultScore(next.score)}.`;
    case "lost":
      return `${texts.lostTitle}. ${next.mode === "demo" ? texts.lostDemo : texts.lostPaid}`;
    default:
      return describeWaiting(next, texts);
  }
}

/** What is shown instead of a board. */
export function describeWaiting(state: ClientState, texts: Texts): string {
  switch (state.screen) {
    case "connecting":
      return texts.connecting;
    case "loading":
      return texts.loading;
    case "unreachable":
      return state.reason === "not_embedded" ? texts.notEmbedded : texts.notConnected;
    case "outdated":
      return texts.outdated;
    case "closed":
      return texts.closed;
    default:
      return "";
  }
}

/** Why the attempt is over, as a sentence. */
export function titleOfEnd(
  { outcome, view }: Extract<ClientState, { screen: "ended" }>,
  texts: Texts,
): string {
  if (outcome === "defeated" && view.remainingSeconds === 0) return `${texts.timeIsUp}.`;
  return outcome === "completed" ? texts.outcomes.completed : `${texts.outcomes[outcome]}.`;
}

function describePlaying(previous: ClientState, { view }: Playing, texts: Texts): string {
  const left = view.allowance - view.mismatches;
  if (previous.screen === "loading" && !previous.resumed) {
    return texts.dealt(left, view.remainingSeconds);
  }
  // After a return, the last turn is an old one.
  if (previous.screen !== "playing") {
    return texts.goesOn(view.pairs, left, view.remainingSeconds);
  }
  return [
    ...describeTurn(previous.view, view, texts),
    ...describeTime(previous.view, view, texts),
  ].join(" ");
}

function describeTurn(previous: MemoryGridView, view: MemoryGridView, texts: Texts): string[] {
  const { lastTurn, cards, pairs, allowance, mismatches } = view;
  const known = previous.lastTurn?.number ?? 0;
  if (lastTurn === null || lastTurn.number <= known) return [];
  // A slow connection leaves states out. Then both cards of the turn are new.
  const opened = lastTurn.cards.slice(known - lastTurn.number).flatMap((number) => {
    const card = cards[number - 1];
    if (card === undefined || card.state === "closed") return [];
    return [`${describePosition(number, texts)}: ${nameMotif(card.motif, texts)}.`];
  });
  const left = allowance - mismatches;
  if (lastTurn.kind === "pair") return [...opened, texts.pairFound(pairs, left)];
  if (lastTurn.kind === "mismatch") return [...opened, texts.noMatch(left)];
  return opened;
}

function describeTime(previous: MemoryGridView, view: MemoryGridView, texts: Texts): string[] {
  const { remainingSeconds: now } = view;
  const isPassed = ANNOUNCED_SECONDS.some(
    (limit) => now > 0 && now <= limit && previous.remainingSeconds > limit,
  );
  return isPassed ? [texts.timeLeft(now)] : [];
}

/** Two changes within this time are read together, such as the last pair and the end. */
const TOGETHER_MS = 300;

/** One element that gets one sentence for each change. */
// [impl:memory-grid/fr-017#1]
export function createAnnouncer() {
  const element = create("output", { class: "only-heard" });
  let announcedAt = -TOGETHER_MS;
  return {
    element,
    announce: (previous: ClientState, next: ClientState, texts: Texts): void => {
      const sentence = describeChange(previous, next, texts);
      if (sentence === "") return;
      const now = performance.now();
      const isTogether = now - announcedAt < TOGETHER_MS;
      element.textContent = isTogether ? `${element.textContent} ${sentence}` : sentence;
      announcedAt = now;
    },
  };
}
