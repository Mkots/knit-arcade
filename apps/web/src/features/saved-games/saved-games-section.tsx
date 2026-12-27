import { type SavedGameList, savedGameListSchema } from "@knit-arcade/contracts";
import { Button, Dialog } from "@knit-arcade/ui";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useState } from "react";
import { z } from "zod";

import { failureTexts, sectionTexts } from "../../texts/errors.ts";
import { savedGamesTexts } from "../../texts/saved-games.ts";
import { describeFailure } from "../app-shell/failure.ts";
import { useNotices } from "../app-shell/notices.tsx";
import { LoadedSection, loadInTime } from "../app-shell/section.tsx";
import { untilShown } from "../app-shell/until-shown.ts";
import { askPlatform } from "../gateway/ask-platform.ts";
import { Instant } from "../language/instant.tsx";
import type { Language } from "../language/languages.ts";
import { useLanguage, useTexts } from "../language/texts.ts";

type SavedGame = SavedGameList["savedGames"][number];

const savedGamesQuery = (language: Language) =>
  queryOptions({
    queryKey: ["saved-games", language],
    queryFn: ({ signal }) =>
      loadInTime(
        (limited) =>
          askPlatform(`/game-storage?${new URLSearchParams({ locale: language })}`, {
            schema: savedGameListSchema,
            signal: limited,
          }),
        signal,
      ),
    retry: false,
  });

/** What games have saved for the player, who can delete each of it. */
export function SavedGamesSection(): ReactElement {
  const texts = useTexts(savedGamesTexts);
  const query = useQuery(savedGamesQuery(useLanguage()));
  const [asked, setAsked] = useState<SavedGame>();
  return (
    <>
      <LoadedSection
        query={query}
        lines={4}
        isEmpty={({ savedGames }) => savedGames.length === 0}
        empty={{ text: texts.empty }}
      >
        {({ savedGames }) => (
          <>
            <p>{texts.intro}</p>
            <ul className="flex flex-col gap-4">
              {savedGames.map((game) => (
                <li key={game.gameId}>
                  <Entry game={game} onDelete={() => setAsked(game)} />
                </li>
              ))}
            </ul>
          </>
        )}
      </LoadedSection>
      {asked !== undefined && <Question game={asked} onClose={() => setAsked(undefined)} />}
    </>
  );
}

function Entry({
  game: { title, sizeBytes, savedAt },
  onDelete,
}: {
  readonly game: SavedGame;
  readonly onDelete: () => void;
}): ReactElement {
  const texts = useTexts(savedGamesTexts);
  const kilobytes = new Intl.NumberFormat(useLanguage(), {
    style: "unit",
    unit: "kilobyte",
    maximumFractionDigits: 1,
  });
  return (
    <article className="stitched rounded-patch bg-linen flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <h3 className="grow basis-40 text-lg font-bold wrap-anywhere">{title}</h3>
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        <div>
          <dt className="text-bark text-sm">{texts.savedAt}</dt>
          <dd>
            <Instant value={savedAt} />
          </dd>
        </div>
        <div>
          <dt className="text-bark text-sm">{texts.size}</dt>
          {/* The smallest document has 2 bytes, which should not look like nothing. */}
          <dd>{kilobytes.format(Math.max(0.1, sizeBytes / 1000))}</dd>
        </div>
      </dl>
      <Button aria-label={texts.deleteThis(title)} onClick={onDelete}>
        {texts.delete}
      </Button>
    </article>
  );
}

function Question({
  game: { gameId, title },
  onClose,
}: {
  readonly game: SavedGame;
  readonly onClose: () => void;
}): ReactElement {
  const texts = useTexts(savedGamesTexts);
  const failures = useTexts(failureTexts);
  const { unknown } = useTexts(sectionTexts);
  const { show } = useNotices();
  const client = useQueryClient();
  const { mutate, error, isPending } = useMutation({
    mutationFn: () =>
      askPlatform(`/game-storage/${encodeURIComponent(gameId)}`, {
        method: "DELETE",
        schema: z.undefined(),
      }),
    onSuccess: async () => {
      // Before the dialog closes, so that the focus does not return to a button that is about to disappear.
      await client.invalidateQueries({ queryKey: ["saved-games"] });
      await untilShown();
      show(texts.deleted(title));
      onClose();
    },
  });
  const failure = error === null ? undefined : describeFailure(error);
  return (
    <Dialog open title={texts.question(title)} closeLabel={texts.keep} onClose={onClose}>
      <p>{texts.warning}</p>
      {failure !== undefined && (
        <p role="alert" className="text-berry-deep font-bold">
          {failure.kind === "unknown" ? unknown : failures[failure.code]}
        </p>
      )}
      <Button disabled={isPending} onClick={() => mutate()}>
        {texts.confirm}
      </Button>
    </Dialog>
  );
}
