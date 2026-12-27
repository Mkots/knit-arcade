import { type ReceivedDay, receivedDaySchema } from "@knit-arcade/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import { dayOverTexts, receiveRefusalTexts } from "../../texts/rewards.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { textsIn, useLanguage } from "../language/texts.ts";
import { refreshRewards, showReceived } from "./calendar-queries.ts";

/** How often a request whose answer got lost is repeated by itself. */
const REPETITIONS = 2;
const PAUSE_MS = 500;

const PATHS = { claimed: "claim", bought_back: "buy-back" } as const;

interface ReceiveOptions {
  readonly day: string;
  readonly way: ReceivedDay["way"];
  readonly onReceived: (received: ReceivedDay) => void;
  readonly onRefused?: (error: Error) => void;
}

/** Claims a day or buys it back. One intent keeps its key until the platform has decided about it. */
export function useReceiveDay({ day, way, onReceived, onRefused }: ReceiveOptions) {
  const client = useQueryClient();
  const language = useLanguage();
  const intent = useRef<string>(undefined);
  return useMutation({
    mutationFn: () => {
      intent.current ??= crypto.randomUUID();
      return askPlatform(`/calendar/${day}/${PATHS[way]}`, {
        method: "POST",
        idempotencyKey: intent.current,
        schema: receivedDaySchema,
      });
    },
    retry: (count, error) => count < REPETITIONS && readCode(error) === "unavailable",
    retryDelay: PAUSE_MS,
    onSuccess: (received) => {
      intent.current = undefined;
      showReceived(client, language, received);
      onReceived(received);
    },
    onError: (error) => {
      if (![undefined, "unavailable"].includes(readCode(error))) intent.current = undefined;
      onRefused?.(error);
    },
    // The page never calculates a balance. After a refusal, it knew something old.
    onSettled: () => {
      void refreshRewards(client);
    },
  });
}

export const readCode = (error: Error | null): string | undefined =>
  error instanceof PlatformError ? error.code : undefined;

type KnownCode = keyof typeof receiveRefusalTexts.en;

const isKnown = (code: string | undefined): code is KnownCode =>
  code !== undefined && Object.hasOwn(receiveRefusalTexts.en, code);

/** Why the day was not received, and what the player can do. */
export function describeRefusal(error: Error, way: ReceivedDay["way"], language: Language): string {
  const code = readCode(error);
  if (code === "day_not_available") return textsIn(dayOverTexts, language)[way];
  return textsIn(receiveRefusalTexts, language)[isKnown(code) ? code : "unknown"];
}
