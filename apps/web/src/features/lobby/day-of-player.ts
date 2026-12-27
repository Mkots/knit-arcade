import { lazyRouteComponent } from "@tanstack/react-router";

/**
 * Only players have a day. For a guest, its scripts would delay the picture of the banner. Whoever renders it loads it before with
 * `preload`, because it would otherwise come after the rest of the page, and never without scripts.
 */
export const DayOfPlayer = lazyRouteComponent(() => import("./daily-block.tsx"), "DailyBlock");
