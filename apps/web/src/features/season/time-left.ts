import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { formatsFor } from "../language/formats.ts";
import type { Language } from "../language/languages.ts";
import { SEASON_KEY } from "./season-query.ts";

const MINUTE_SECONDS = 60;
const DAY_SECONDS = 24 * 60 * MINUTE_SECONDS;
const TICK_MS = 1000;
const REPEAT_MS = 10_000;

/** Days, hours and minutes. A minute that has begun counts. */
export function describeTimeLeft(language: Language, seconds: number): string {
  const { duration } = formatsFor(language);
  const whole = Math.ceil(Math.max(0, seconds) / MINUTE_SECONDS) * MINUTE_SECONDS;
  const days = Math.floor(whole / DAY_SECONDS);
  const rest = whole % DAY_SECONDS;
  if (days === 0) return duration(rest);
  const named = new Intl.NumberFormat(language, {
    style: "unit",
    unit: "day",
    unitDisplay: "long",
  }).format(days);
  return rest === 0 ? named : `${named} ${duration(rest)}`;
}

/**
 * Seconds until the end of the season. They follow from the clock of the platform at the time of its answer, so a wrong clock of
 * the device does not matter. At the end, everything about seasons is read again until the platform names the next one.
 */
export function useTimeLeft({
  now,
  endsAt,
}: {
  readonly now: string;
  readonly endsAt: string;
}): number {
  const client = useQueryClient();
  const total = Date.parse(endsAt) - Date.parse(now);
  const [passed, setPassed] = useState({ since: now, milliseconds: 0 });
  useEffect(() => {
    const answeredAt = performance.now();
    const timer = setInterval(() => {
      setPassed({ since: now, milliseconds: performance.now() - answeredAt });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [now]);
  // What passed since an older answer says nothing about this one.
  const left = Math.max(0, total - (passed.since === now ? passed.milliseconds : 0));

  const isOver = left === 0;
  useEffect(() => {
    if (!isOver) return;
    const readAgain = (): void => void client.invalidateQueries({ queryKey: SEASON_KEY });
    readAgain();
    const timer = setInterval(readAgain, REPEAT_MS);
    return () => clearInterval(timer);
  }, [client, isOver]);
  return left / 1000;
}
