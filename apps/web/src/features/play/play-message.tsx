import type { GameSessionState, PlayState } from "@knit-arcade/game-host";
import { Button } from "@knit-arcade/ui";
import type { ReactElement, ReactNode, RefObject } from "react";

import { playTexts, reasonTexts, resultTexts, sessionTexts } from "../../texts/play.ts";
import { useTexts } from "../language/texts.ts";
import { DemoResult, PaidResult } from "./result-panel.tsx";

interface PlayMessageProps {
  /** Gets the focus when the frame disappears with it. */
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly game: GameSessionState;
  readonly play: PlayState;
  readonly isPaid: boolean;
  readonly sessionId: string | undefined;
  readonly signInTo: string | undefined;
  /** Opens the frame again. */
  readonly onReopen: () => void;
  /** Starts a session again, in the open frame if there is one. */
  readonly onStart: () => void;
}

/** What happened, and what the visitor can do now. Nothing while the game is played. */
export function PlayMessage(props: PlayMessageProps): ReactElement | null {
  const { heading, game, play, onReopen } = props;
  const isClosed = game.status === "closed" || game.status === "failed";
  // Without a last word of the Game Server, the platform still decides about the session.
  if (play.status === "ended" || (isClosed && isPlayed(play))) return <Result {...props} />;
  if (play.status === "closed" && play.reason === "replaced") {
    return <Replaced heading={heading} />;
  }
  if (play.status === "idle" && !isClosed) return <NotStarted {...props} code={play.reason} />;
  if (play.status === "closed") return <NotReady {...props} />;
  return isClosed ? <Closed heading={heading} game={game} onReopen={onReopen} /> : null;
}

function isPlayed({ status }: PlayState): boolean {
  return status === "active" || status === "paused" || status === "offered";
}

function Result(props: Omit<PlayMessageProps, "game" | "onReopen">): ReactElement {
  const { heading, play, isPaid, sessionId, signInTo, onStart } = props;
  const { title } = useTexts(resultTexts);
  const result = play.status === "ended" ? play.result : undefined;
  return (
    <Message heading={heading} title={title}>
      {isPaid && sessionId !== undefined && <PaidResult sessionId={sessionId} result={result} />}
      {!isPaid && <DemoResult result={result} onAgain={onStart} signInTo={signInTo} />}
    </Message>
  );
}

function Replaced({ heading }: Pick<PlayMessageProps, "heading">): ReactElement {
  const texts = useTexts(sessionTexts);
  return (
    <Message heading={heading} title={texts.replaced}>
      <p>{texts.replacedText}</p>
    </Message>
  );
}

function NotStarted({
  heading,
  play,
  code,
  onStart,
}: Pick<PlayMessageProps, "heading" | "play" | "onStart"> & {
  readonly code: string;
}): ReactElement {
  const texts = useTexts(sessionTexts);
  const reasons: Readonly<Record<string, string>> = useTexts(reasonTexts);
  return (
    <Message heading={heading} title={texts.idle}>
      <p role="alert">{reasons[code] ?? reasons["other"]}</p>
      {play.status === "idle" && play.canRetry && (
        <Button onClick={onStart}>{texts.tryAgain}</Button>
      )}
    </Message>
  );
}

function NotReady({
  heading,
  isPaid,
  onReopen,
}: Pick<PlayMessageProps, "heading" | "isPaid" | "onReopen">): ReactElement {
  const texts = useTexts(sessionTexts);
  return (
    <Message heading={heading} title={texts.notReady}>
      <p>
        {texts.notReadyText} {isPaid && texts.nothingCharged}
      </p>
      <Button onClick={onReopen}>{texts.tryAgain}</Button>
    </Message>
  );
}

function Closed({
  heading,
  game,
  onReopen,
}: Pick<PlayMessageProps, "heading" | "game" | "onReopen">): ReactElement {
  const texts = useTexts(sessionTexts);
  const failures = useTexts(playTexts);
  const title = game.status === "failed" ? failures[game.reason] : texts.closed;
  return (
    <Message heading={heading} title={title}>
      {game.status === "closed" && <p>{texts.leftText}</p>}
      <Button onClick={onReopen}>{texts.tryAgain}</Button>
    </Message>
  );
}

function Message({
  heading,
  title,
  children,
}: Pick<PlayMessageProps, "heading"> & {
  readonly title: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <section className="flex flex-col items-start gap-3">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
