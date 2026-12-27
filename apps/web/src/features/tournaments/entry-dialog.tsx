import {
  missingSessionsDetailsSchema,
  type Tournament,
  tournamentEntrySchema,
} from "@knit-arcade/contracts";
import { Dialog } from "@knit-arcade/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { entryDialogTexts, entryRefusalTexts, ownEntryTexts } from "../../texts/tournaments.ts";
import { ActionButton } from "../app-shell/action-button.tsx";
import { useNotices } from "../app-shell/notices.tsx";
import { askPlatform, PlatformError } from "../gateway/ask-platform.ts";
import { formatsFor } from "../language/formats.ts";
import type { Language } from "../language/languages.ts";
import { textsIn, useLanguage, useTexts } from "../language/texts.ts";
import { describeAmount } from "../wallet/amounts.ts";
import { refreshWallet, walletQuery } from "../wallet/wallet-query.ts";
import { FACTS } from "./facts.tsx";
import { refreshTournaments, tournamentQuery } from "./requests.ts";
import { Rules } from "./rules.tsx";

/** An entry whose answer got lost is repeated by itself after these pauses. Afterwards the player decides. */
const PAUSES_MS = [1000, 2000, 4000];

/** One opening of the dialog. */
export interface EntryIntent {
  readonly tournament: Pick<Tournament, "id" | "name" | "entryBeads">;
  /** The key that all repetitions of the entry share. */
  readonly operationId: string;
}

interface EntryDialogProps {
  readonly intent: EntryIntent;
  readonly onClose: () => void;
  /** The entry succeeded while the dialog was open, and the page knows it. */
  readonly onEntered: () => void;
}

/** The question before an entry. Only its button pays, and only the price that it names. */
// [impl:tournaments/fr-020#1]
export function EntryDialog({ intent, onClose, onEntered }: EntryDialogProps): ReactElement {
  const texts = useTexts(entryDialogTexts);
  const language = useLanguage();
  const [price, setPrice] = useState(intent.tournament.entryBeads);
  const { data: wallet } = useQuery(walletQuery);
  const { mutate, error, isPending } = useEntry({ intent, onEntered, onPriceChange: setPrice });
  const describe = (amount: number): string => describeAmount(amount, "beads", language);
  const isPossible = !isPending && canTryAgain(error);
  const refusal =
    readCode(error) === "price_changed"
      ? texts.price_changed(describe(price))
      : error && describeRefusal(error, language);

  return (
    <Dialog
      open
      title={texts.title(intent.tournament.name)}
      closeLabel={texts.cancel}
      onClose={onClose}
    >
      <dl className={FACTS}>
        <dt>{texts.price}</dt>
        <dd className="font-bold">{describe(price)}</dd>
        <dt>{texts.now}</dt>
        <dd>{wallet === undefined ? texts.unknownBalance : describe(wallet.beads)}</dd>
        {wallet !== undefined && wallet.beads >= price && (
          <>
            <dt>{texts.afterwards}</dt>
            <dd>{describe(wallet.beads - price)}</dd>
          </>
        )}
      </dl>
      <Rules />
      <output className="font-bold">{isPending ? texts.running : refusal}</output>
      {/* Stays where it is while it cannot be used, so that nobody loses the focus. */}
      <ActionButton
        {...(!isPossible && { "aria-disabled": true })}
        onClick={() => {
          if (isPossible) mutate(price);
        }}
      >
        {texts.confirm(describe(price))}
      </ActionButton>
    </Dialog>
  );
}

interface EntryOptions {
  readonly intent: EntryIntent;
  readonly onEntered: () => void;
  readonly onPriceChange: (price: number) => void;
}

/** It also ends well if the player closes the dialog before the answer. */
function useEntry({ intent, onEntered, onPriceChange }: EntryOptions) {
  const { tournament, operationId } = intent;
  const texts = useTexts(entryDialogTexts);
  const language = useLanguage();
  const client = useQueryClient();
  const notices = useNotices();
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  // The page never calculates what an entry changes. It waits for this, so that its button is gone when the dialog closes.
  const readAgain = async (): Promise<void> => {
    await Promise.all([refreshTournaments(client), refreshWallet(client)]);
  };
  return useMutation({
    mutationFn: (confirmedEntryBeads: number) =>
      askPlatform(`/tournaments/${tournament.id}/entry`, {
        method: "POST",
        body: { confirmedEntryBeads },
        idempotencyKey: operationId,
        schema: tournamentEntrySchema,
      }),
    retry: (count, error) => count < PAUSES_MS.length && readCode(error) === "unavailable",
    retryDelay: (count) => PAUSES_MS[count] ?? 0,
    onSuccess: async () => {
      await readAgain();
      notices.show(texts.entered(tournament.name));
      if (isShown.current) onEntered();
    },
    onError: async (error) => {
      await readAgain();
      if (!isShown.current) {
        notices.show(texts.failed(tournament.name, describeRefusal(error, language)));
        return;
      }
      if (readCode(error) !== "price_changed") return;
      const current = client.getQueryData(tournamentQuery(tournament.id, language).queryKey);
      if (current !== undefined) onPriceChange(current.entryBeads);
    },
  });
}

const readCode = (error: Error | null): string | undefined =>
  error instanceof PlatformError ? error.code : undefined;

/** Everything else is decided, and stays the same for this intent. */
function canTryAgain(error: Error | null): boolean {
  const code = readCode(error);
  return code === undefined || ["unavailable", "price_changed"].includes(code);
}

type RefusalCode = keyof typeof entryRefusalTexts.en;

const isKnown = (code: string | undefined): code is RefusalCode =>
  code !== undefined && Object.hasOwn(entryRefusalTexts.en, code);

/** Why the player did not enter, and what they can do. */
function describeRefusal(error: Error, language: Language): string {
  const texts = textsIn(entryRefusalTexts, language);
  const details = error instanceof PlatformError ? error.details : undefined;
  const missing = missingSessionsDetailsSchema.safeParse(details);
  if (missing.success) return describeMissing(missing.data.missingSessions, language);
  const code = readCode(error);
  return isKnown(code) ? texts[code] : texts.unknown;
}

/** How many games a player still has to finish before the first entry. */
export function describeMissing(sessions: number, language: Language): string {
  const texts = textsIn(ownEntryTexts, language);
  const { plural } = formatsFor(language);
  return texts.missingSessions(plural(sessions, { one: texts.session, other: texts.sessions }));
}
