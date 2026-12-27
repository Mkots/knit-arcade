import type { GameDetails, PublicPicture } from "@knit-arcade/contracts";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { gamePageTexts } from "../../texts/games.ts";
import { useTexts } from "../language/texts.ts";
import { GameSections } from "./game-sections.tsx";
import { LaunchPanel } from "./launch-panel.tsx";
import { OpenSession } from "./open-session.tsx";
import { usePlayerState, useVisitorKind } from "./player-state.ts";

interface GamePageProps {
  readonly game: GameDetails;
  /** What is shown is a copy, because the backend does not answer. */
  readonly isOutdated: boolean;
}

// [impl:game-catalog/fr-011#1]
export function GamePage({ game, isOutdated }: GamePageProps): ReactElement {
  const texts = useTexts(gamePageTexts);
  const { id, title, shortDescription, description, controls, category, cover } = game;
  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="max-w-[70ch] text-lg">{shortDescription}</p>
      </header>
      <div className="grid items-start gap-8 lg:grid-cols-[2fr_1fr]">
        <Picture picture={cover.landscape} isFirst />
        <LaunchPanel game={game} isOutdated={isOutdated} />
      </div>
      <Paragraphs text={description} />
      <section aria-labelledby="controls" className="flex flex-col gap-4">
        <h2 id="controls" className="text-xl font-bold">
          {texts.controls}
        </h2>
        <Paragraphs text={controls} />
        <dl className="grid items-center gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
          <dt className="font-bold">{texts.inputs}</dt>
          <dd>{game.inputs.map((input) => texts[input]).join(", ")}</dd>
          <dt className="font-bold">{texts.category}</dt>
          <dd>
            <Link
              to="/games"
              search={{ category: category.id }}
              className="inline-flex min-h-11 items-center underline"
            >
              {category.name}
            </Link>
          </dd>
        </dl>
      </section>
      {game.screenshots.length > 0 && (
        <section aria-labelledby="pictures" className="flex flex-col gap-4">
          <h2 id="pictures" className="text-xl font-bold">
            {texts.pictures}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {game.screenshots.map((picture) => (
              <li key={picture.url}>
                <Picture picture={picture} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <GameSections gameId={id} />
    </article>
  );
}

/** A game that was published once. Its title is known, and an open session of it can go on. */
export function WithdrawnGame({
  game: { id, title },
}: {
  readonly game: { readonly id: string; readonly title: string };
}): ReactElement {
  const texts = useTexts(gamePageTexts);
  const { data } = usePlayerState({ enabled: useVisitorKind() === "player" });
  const session = data?.session;
  return (
    <div className="flex flex-col items-start gap-6">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p>{texts.withdrawn}</p>
      {session?.game.id === id && <OpenSession session={session} gameId={id} />}
      <Link to="/games" className="inline-flex min-h-11 items-center underline">
        {texts.others}
      </Link>
    </div>
  );
}

function Picture({
  picture: { url, width, height, alt },
  isFirst = false,
}: {
  readonly picture: PublicPicture;
  /** At the top of the page, where every visitor sees it. */
  readonly isFirst?: boolean;
}): ReactElement {
  return (
    <img
      src={url}
      width={width}
      height={height}
      alt={alt ?? ""}
      loading={isFirst ? "eager" : "lazy"}
      className="rounded-patch bg-season-soft shadow-patch h-auto w-full"
    />
  );
}

/** Plain text, in which an empty line starts a new paragraph. */
function Paragraphs({ text }: { readonly text: string }): ReactElement {
  return (
    <div className="flex max-w-[70ch] flex-col gap-4">
      {splitParagraphs(text).map((paragraph, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the same text can appear twice, and nothing is ever moved
        <p key={index} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </div>
  );
}

const splitParagraphs = (text: string): string[] =>
  text.split(/\r?\n[^\S\n]*\r?\n/).filter((paragraph) => paragraph.trim() !== "");
