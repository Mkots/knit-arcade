import { accountStateSchema } from "@knit-arcade/contracts";
import type { QueryClient } from "@tanstack/react-query";

import { askPlatform } from "../gateway/ask-platform.ts";

/** A random value that changes with the player. It says nothing about the account. */
const MARKER = "knit-player-marker";

/** The state of one open page. The server never uses it. */
const page: {
  /** The nickname of the player for whom the page was loaded, null for a guest, or undefined as long as nobody knows. */
  player: string | null | undefined;
  isLeaving: boolean;
  clearData: () => void;
} = { player: undefined, isLeaving: false, clearData: () => undefined };

/** Lets a change of the player remove everything that this client holds. */
export function clearOnPlayerChange(client: QueryClient): void {
  page.clearData = () => client.clear();
}

/** Tells all pages of this browser that a session has started or ended, and loads the target as a new document. */
// [impl:player-identity/fr-021#1]
export function changePlayer(target: string): void {
  try {
    localStorage.setItem(MARKER, crypto.randomUUID());
  } catch {
    // Without a storage, the other pages ask when they are looked at.
  }
  leave(target);
}

/** Compares who the player is now with the one for whom the page was loaded. */
export function observePlayer(nickname: string | null): void {
  if (page.player === undefined) page.player = nickname;
  else if (page.player !== nickname) changePlayer(findAddress());
}

/** Handles an answer that treats the request as that of a guest. It means nothing on a page for a guest. */
export function observeGuest(): void {
  if (page.player !== undefined) observePlayer(null);
}

/** Notices what other pages do. Called once for each document. */
export function watchPlayer(): void {
  const markerAtStart = readMarker();
  addEventListener("storage", ({ key }) => {
    if (key === MARKER) leave(findAddress());
  });
  // The browser may bring back a page from its memory that slept through the change.
  addEventListener("pageshow", ({ persisted }) => {
    if (persisted && (page.isLeaving || readMarker() !== markerAtStart)) location.reload();
  });
  if (hasStorage()) return;

  void readPlayer();
  addEventListener("focus", () => void readPlayer());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void readPlayer();
  });
}

function leave(target: string): void {
  if (page.isLeaving) return;
  page.isLeaving = true;
  document.documentElement.hidden = true;
  page.clearData();
  const url = new URL(target, location.href);
  if (url.pathname === location.pathname && url.search === location.search) {
    // Another fragment alone would not load anything.
    history.replaceState(null, "", url);
    location.reload();
  } else {
    location.assign(url);
  }
}

function findAddress(): string {
  return `${location.pathname}${location.search}${location.hash}`;
}

async function readPlayer(): Promise<void> {
  try {
    const { account } = await askPlatform("/account", { schema: accountStateSchema });
    observePlayer(account?.nickname ?? null);
  } catch {
    // Nobody knows more than before. The next look asks again.
  }
}

function readMarker(): string | null {
  try {
    return localStorage.getItem(MARKER);
  } catch {
    return null;
  }
}

function hasStorage(): boolean {
  try {
    localStorage.getItem(MARKER);
    return true;
  } catch {
    return false;
  }
}
