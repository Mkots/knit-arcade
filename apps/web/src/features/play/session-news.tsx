import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect } from "react";

import { questNewsQuery, refreshQuests } from "../daily-quests/queries.ts";
import { QuestNews } from "../daily-quests/quest-news.tsx";
import { useLanguage } from "../language/texts.ts";
import { refreshProgression } from "../progression/progression-queries.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import { NEWS_AFTER_MS } from "./result-schedule.ts";

interface SessionNewsProps {
  readonly sessionId: string;
  /** Only then something can follow from the session. */
  readonly isSettled: boolean;
}

/** What else a settled session led to. If it is not decided soon, the result says nothing about it. */
export function SessionNews({ sessionId, isSettled }: SessionNewsProps): ReactElement {
  const client = useQueryClient();
  const { data: quests = [], refetch } = useQuery({
    ...questNewsQuery(sessionId, useLanguage()),
    enabled: false,
  });
  const hasNews = quests.length > 0;
  useEffect(() => {
    if (!isSettled || hasNews) return;
    const timers = NEWS_AFTER_MS.map((delay) => setTimeout(() => void refetch(), delay));
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [isSettled, hasNews, refetch]);
  useEffect(() => {
    if (!hasNews) return;
    // Their rewards came after the page had read these.
    void refreshQuests(client);
    void refreshWallet(client);
    void refreshProgression(client);
  }, [hasNews, client]);
  return <QuestNews quests={quests} />;
}
