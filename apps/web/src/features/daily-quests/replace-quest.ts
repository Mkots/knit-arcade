import { type QuestReplacement, questReplacementSchema } from "@knit-arcade/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import { replaceRefusalTexts } from "../../texts/daily-quests.ts";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import type { Language } from "../language/languages.ts";
import { textsIn, useLanguage } from "../language/texts.ts";
import { refreshQuests, showReplaced } from "./queries.ts";

/** How often a request whose answer got lost is repeated by itself. */
const REPETITIONS = 2;
const PAUSE_MS = 500;

interface ReplaceOptions {
  readonly questId: string;
  readonly onReplaced: (replacement: QuestReplacement) => void;
}

/** Replaces a quest. All attempts have the same key, so a lost answer never costs a second quest. */
export function useReplaceQuest({ questId, onReplaced }: ReplaceOptions) {
  const client = useQueryClient();
  const language = useLanguage();
  const intent = useRef<string>(undefined);
  return useMutation({
    mutationFn: () => {
      intent.current ??= crypto.randomUUID();
      return askPlatform(`/quests/${questId}/replace?locale=${language}`, {
        method: "POST",
        idempotencyKey: intent.current,
        schema: questReplacementSchema,
      });
    },
    retry: (count, error) => count < REPETITIONS && isUndecided(error),
    retryDelay: PAUSE_MS,
    onSuccess: (replacement) => {
      showReplaced(client, language, replacement);
      onReplaced(replacement);
    },
    // After a refusal, the page knew something old.
    onSettled: () => refreshQuests(client),
  });
}

/** Without a decision of the platform, the same request can be sent again. */
export const isUndecided = (error: Error): boolean =>
  !(error instanceof PlatformError) || error.code === "unavailable";

type KnownCode = keyof typeof replaceRefusalTexts.en;

const isKnown = (code: string): code is KnownCode => Object.hasOwn(replaceRefusalTexts.en, code);

/** Why the quest was not replaced, and what the player can do. */
export function describeRefusal(error: Error, language: Language): string {
  const code = error instanceof PlatformError ? error.code : "unknown";
  return textsIn(replaceRefusalTexts, language)[isKnown(code) ? code : "unknown"];
}
