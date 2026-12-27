import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useState } from "react";

import { AchievementNews, findNewTiers } from "../achievements/achievement-news.tsx";
import { achievementNewsQuery, refreshAchievements } from "../achievements/achievement-queries.ts";
import { refreshBoosters } from "../calendar/calendar-queries.ts";
import { useLanguage } from "../language/texts.ts";
import { refreshProgression } from "../progression/progression-queries.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import { nextNewsMs } from "./result-schedule.ts";

interface ResultNewsProps {
  readonly sessionId: string;
  readonly chargedAt: string;
}

/**
 * What a settled session brought in other parts of the platform. They only hear of it after the settlement, so they are asked a few times. A
 * failure is no matter, because the pages of these parts show everything later.
 */
export function ResultNews({ sessionId, chargedAt }: ResultNewsProps): ReactElement {
  const [settledAt] = useState(() => Date.now());
  const { data } = useQuery({
    ...achievementNewsQuery(sessionId, useLanguage()),
    // Nothing is there at the moment of the settlement, so the first question waits for its time as well.
    initialData: { achievements: [] },
    staleTime: Infinity,
    refetchInterval: () => nextNewsMs(Date.now() - settledAt) ?? false,
  });
  const tiers = findNewTiers(data, chargedAt);

  const client = useQueryClient();
  const { length } = tiers;
  useEffect(() => {
    if (length === 0) return;
    // A tier brings stitches, XP and a booster, and through a level also beads.
    void refreshWallet(client);
    void refreshBoosters(client);
    void refreshProgression(client);
    void refreshAchievements(client);
  }, [length, client]);

  return <AchievementNews tiers={tiers} />;
}
