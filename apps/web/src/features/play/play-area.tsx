import {
  type ConfirmPurchase,
  type GameSession,
  type GameSessionState,
  openGame,
  openWebSocket,
  type PlayState,
} from "@knit-arcade/game-host";
import type { GameManifest } from "@knit-arcade/game-protocol";
import { Button } from "@knit-arcade/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { type ReactElement, type RefObject, useEffect, useRef, useState } from "react";

import { sessionTexts } from "../../texts/play.ts";
import { gameSessionQuery } from "../game-sessions/session-queries.ts";
import { useLanguage, useTexts } from "../language/texts.ts";
import { refreshWallet } from "../wallet/wallet-query.ts";
import type { Launch } from "./launch-choice.ts";
import { LeaveDialog, useLeaveQuestion } from "./leave-dialog.tsx";
import { createPaidSession } from "./platform-services.ts";
import { PlayMessage } from "./play-message.tsx";
import { useGamePreferences } from "./preferences.ts";
import { createGameProgress, type GameProgress } from "./progress.ts";
import { PurchaseDialog, usePurchaseQuestion } from "./purchase-dialog.tsx";
import { createSavedGames } from "./saved-games.ts";

interface PlayAreaProps {
  readonly launch: Exclude<Launch, { kind: "game_page" | "withdrawn" }>;
  readonly manifest: GameManifest;
  readonly trustedOrigins: readonly string[];
  readonly gameServerUrl: string;
  readonly isGuest: boolean;
}

/** Keeps its first props, because the choice and the game never change while the page is open. */
export function PlayArea(initial: PlayAreaProps): ReactElement {
  const [props] = useState(initial);
  const [attempt, setAttempt] = useState(1);
  return <PlayFrame key={attempt} {...props} onReopen={() => setAttempt(attempt + 1)} />;
}

interface PlayFrameProps extends PlayAreaProps {
  /** Opens the frame again, from the beginning. */
  readonly onReopen: () => void;
}

/** The frame of a game with its sessions, and everything about them that stays outside of the frame. */
function PlayFrame(props: PlayFrameProps): ReactElement {
  const { launch, manifest, isGuest, onReopen } = props;
  const texts = useTexts(sessionTexts);
  const { question: purchase, confirm } = usePurchaseQuestion();
  const { area, container, message, session, game, play, sessionId } = usePlay(props, confirm);
  const isPaid = launch.kind !== "demo";
  const isOpen = game.status === "loading" || game.status === "connected";
  const isRunning = isOpen && ["active", "paused", "offered"].includes(play.status);
  const question = useLeaveQuestion(isPaid && isRunning);
  useReturnToGame(purchase !== undefined, container);

  // [impl:game-integration/fr-009#1]
  const mayLeave = async (): Promise<boolean> => !(isPaid && isRunning) || question.ask();
  useBlocker({
    // Leaving the page removes the frame, so the game hears about the end before.
    shouldBlockFn: async () => {
      if (!(await mayLeave())) return true;
      await (isPaid ? session.current?.leave() : session.current?.close());
      return false;
    },
    enableBeforeUnload: () => isPaid && isRunning,
  });

  return (
    <>
      <output className="font-bold">{texts[describeStatus(isOpen, play, isPaid)]}</output>
      <div ref={area} hidden={!isOpen} className="flex w-full flex-col items-start gap-6">
        <div
          ref={container}
          // An inert frame still gets the keys of the player if its game takes the focus. A frame without a box cannot take it.
          className={`bg-linen sm:rounded-patch shadow-patch -mx-4 h-120 w-[calc(100%+2rem)] overflow-hidden *:size-full sm:mx-0 sm:aspect-video sm:h-auto sm:w-full ${purchase === undefined ? "" : "*:hidden"}`}
        />
        {isOpen && (
          <Button
            onClick={async () => {
              if (await mayLeave()) await session.current?.leave();
            }}
          >
            {texts.leave}
          </Button>
        )}
      </div>
      <PlayMessage
        heading={message}
        game={game}
        play={play}
        isPaid={isPaid}
        sessionId={sessionId}
        onReopen={onReopen}
        onStart={() => (isOpen ? session.current?.start() : onReopen())}
        signInTo={isGuest ? `/play/${manifest.id}` : undefined}
      />
      <LeaveDialog {...question} />
      <PurchaseDialog question={purchase} game={manifest.title} />
    </>
  );
}

/** Gives the focus back to the game after a question. The dialog cannot do that, because the frame was hidden meanwhile. */
function useReturnToGame(isAsked: boolean, container: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    if (!isAsked) return;
    const frame = container.current?.querySelector("iframe");
    return () => frame?.focus();
  }, [isAsked, container]);
}

/** Opens the game, and follows what happens in its frame. */
function usePlay(
  { launch, manifest, trustedOrigins, gameServerUrl }: PlayAreaProps,
  confirmPurchase: ConfirmPurchase,
) {
  const queryClient = useQueryClient();
  const language = useLanguage();
  const [progress] = useState(() =>
    createGameProgress({ gameId: manifest.id, language, queryClient }),
  );
  /** The frame and its control, which disappear together. */
  const area = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const message = useRef<HTMLHeadingElement>(null);
  const session = useRef<GameSession>(null);
  const [isFocusLost, setIsFocusLost] = useState(false);
  const [game, setGame] = useState<GameSessionState>({ status: "loading" });
  const [play, setPlay] = useState<PlayState>({ status: "preparing" });
  const [sessionId, setSessionId] = useState(
    launch.kind === "resume" ? launch.session.id : undefined,
  );

  useEffect(() => {
    if (container.current === null) return;
    const opened = openGame({
      manifest,
      trustedOrigins,
      container: container.current,
      play: {
        openSocket: openWebSocket(gameServerUrl),
        onPlayChange: setPlay,
        confirmPurchase,
        ...(launch.kind !== "demo" && {
          savedGames: createSavedGames(),
          listProgress: progress.list,
          paid: createPaidSession({
            launch,
            gameId: manifest.id,
            onSession: (known) => {
              queryClient.setQueryData(gameSessionQuery(known.id).queryKey, known);
              setSessionId(known.id);
              // The stake is charged, or given back.
              void refreshWallet(queryClient);
            },
          }),
        }),
      },
      onStateChange: (state) => {
        const isOver = state.status === "closed" || state.status === "failed";
        setIsFocusLost(isOver && area.current?.contains(document.activeElement) === true);
        setGame(state);
      },
    });
    session.current = opened;
    return () => void opened.close();
  }, [launch, manifest, trustedOrigins, gameServerUrl, queryClient, confirmPurchase, progress]);

  useGamePreferences(session, game);
  useProgressUpdates({ session, game, sessionId, progress });

  // The frame would take the focus with it. The message in its place gets it, and any other focus stays.
  // [impl:game-integration/fr-021#1]
  useEffect(() => {
    if (isFocusLost) message.current?.focus();
  }, [isFocusLost]);

  return { area, container, message, session, game, play, sessionId };
}

interface ProgressUpdates {
  readonly session: RefObject<GameSession | null>;
  readonly game: GameSessionState;
  /** The paid session, if there is one. */
  readonly sessionId: string | undefined;
  readonly progress: GameProgress;
}

/** Tells a game that may know the progress what a settled session changed. */
function useProgressUpdates({ session, game, sessionId, progress }: ProgressUpdates): void {
  // The result asks for the session until it is settled. This only listens to the answers.
  const { data } = useQuery({ ...gameSessionQuery(sessionId ?? ""), enabled: false });
  const settledId = data?.state === "settled" ? data.id : undefined;
  const isListening = game.status === "connected" && game.capabilities.includes("progress");
  useEffect(() => {
    if (!isListening || settledId === undefined) return;
    progress.follow((name, payload) => session.current?.send(name, payload));
  }, [isListening, settledId, progress, session]);
  useEffect(() => (isListening ? progress.stop : undefined), [isListening, progress]);
}

function describeStatus(isOpen: boolean, play: PlayState, isPaid: boolean) {
  if (play.status === "ended") return "ended";
  if (!isOpen || play.status === "closed") return "closed";
  if (play.status === "preparing") return isPaid ? "loadingPaid" : "loading";
  if (play.status === "active") return isPaid ? "paid" : "demo";
  return play.status;
}
