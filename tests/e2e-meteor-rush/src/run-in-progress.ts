import { meteorViewSchema, type MeteorView } from "@knit-arcade/meteor-rush-server/messages";
import type { Page } from "@playwright/test";
import { z } from "zod";

const messageSchema = z.looseObject({ view: z.unknown().optional() });

/** Collects the states that a real Game Server sends to this page. */
export function watchRun(page: Page) {
  const views: MeteorView[] = [];
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  page.on("websocket", (socket) => {
    hosts.add(new URL(socket.url()).host);
    socket.on("framereceived", ({ payload }) => {
      const { view } = messageSchema.parse(JSON.parse(payload.toString()));
      // Strict, because a player may not learn more than this.
      if (view !== undefined) views.push(meteorViewSchema.strict().parse(view));
    });
  });
  return {
    views: (): readonly MeteorView[] => views,
    /** Where the ship is now, from 16 to 344. */
    shipX: (): number | undefined => views.at(-1)?.ship.x,
    /** Every host that the page asked for something. */
    hosts: (): string[] => [...hosts].toSorted(),
  };
}
