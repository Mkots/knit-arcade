import {
  type EditorialPage,
  editorialPageSchema,
  type LobbyContent,
  MAX_BANNERS,
  MAX_PROMOTIONS,
  pageDocumentSchema,
  type Preview,
  previewSchema,
} from "@knit-arcade/contracts";
import { setResponseHeader } from "@tanstack/react-start/server";

import type { PublicAnswer } from "../../public-copy.server.ts";
import type { Language } from "../language/languages.ts";
import { askPublic, describeLanguage, keepAnswers } from "./ask-public.server.ts";
import { collectLobby, guestSources, type LobbyAnswer } from "./load-lobby.server.ts";

const askForPage = keepAnswers(editorialPageSchema);

/** One page of the editors. Nobody is asked about an address that no page can have. */
export function loadPage(slug: string, language: Language): Promise<PublicAnswer<EditorialPage>> {
  if (!pageDocumentSchema.shape.slug.safeParse(slug).success) {
    return Promise.resolve({ status: "missing" });
  }
  return askForPage(`/pages/${slug}?${describeLanguage(language)}`);
}

type PreviewAnswer =
  | {
      readonly status: "current";
      readonly preview: Preview;
      /** What a banner or a promo tile appears in. */
      readonly lobby: LobbyAnswer | undefined;
    }
  | { readonly status: "missing" }
  | { readonly status: "unavailable" };

/** One draft, which is never kept. The address of the page is a secret, so no link on it may tell others where it was. */
export async function loadPreview(token: string, language: Language): Promise<PreviewAnswer> {
  setResponseHeader("referrer-policy", "no-referrer");
  try {
    const preview = await askPublic(`/preview?${describeLanguage(language)}`, previewSchema, {
      headers: { "x-preview-token": token },
    });
    if (preview === undefined) return { status: "missing" };
    if (preview.kind === "page") return { status: "current", preview, lobby: undefined };
    const lobby = await collectLobby(guestSources(language));
    return { status: "current", preview, lobby: showDraft(lobby, preview) };
  } catch (error) {
    console.error("The preview was not read", error);
    return { status: "unavailable" };
  }
}

/** The lobby of a guest with the draft in the first place of its kind. */
function showDraft(
  lobby: LobbyAnswer,
  preview: Exclude<Preview, { readonly kind: "page" }>,
): LobbyAnswer {
  const { content } = lobby;
  const { banners, promotions } =
    content.status === "unavailable" ? { banners: [], promotions: [] } : content.value;
  const value: LobbyContent = {
    viewer: "guest",
    banners: preview.kind === "banner" ? putFirst(preview.content, banners, MAX_BANNERS) : banners,
    promotions:
      preview.kind === "promotion"
        ? putFirst(preview.content, promotions, MAX_PROMOTIONS)
        : promotions,
  };
  return { ...lobby, content: { status: "current", value } };
}

/** In place of the version in force, if there is one. */
const putFirst = <Entry extends { readonly id: string }>(
  draft: Entry,
  entries: readonly Entry[],
  max: number,
): Entry[] => [draft, ...entries.filter(({ id }) => id !== draft.id)].slice(0, max);
