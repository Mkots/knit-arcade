import {
  type OwnProfile,
  ownProfileSchema,
  type PublicProfile,
  publicProfileSchema,
} from "@knit-arcade/contracts";

import { askForPlayer } from "../gateway/ask-on-server.server.ts";
import type { Language } from "../language/languages.ts";
import { askPublic } from "../public-content/ask-public.server.ts";

/** The backend gives each part 2 seconds, and then answers without it. */
const PROFILE_TIMEOUT_MS = 5000;
const OWN_TIMEOUT_MS = 1000;

type ProfileAnswer =
  | { readonly status: "current"; readonly profile: PublicProfile }
  | { readonly status: "missing" }
  | { readonly status: "unavailable" };

/** The profile as it is now. It is never kept, because a block has to work with the next request. */
export async function loadPublicProfile(
  nickname: string,
  page: number,
  language: Language,
): Promise<ProfileAnswer> {
  const query = new URLSearchParams({ locale: language, tournamentPage: String(page) });
  try {
    const profile = await askPublic(
      `/players/${encodeURIComponent(nickname)}?${query}`,
      publicProfileSchema,
      { timeoutMs: PROFILE_TIMEOUT_MS },
    );
    return profile === undefined ? { status: "missing" } : { status: "current", profile };
  } catch (error) {
    console.error("The profile was not read", error);
    return { status: "unavailable" };
  }
}

/** For the first view of the editor. The browser asks for what is missing. */
export async function readOwnProfileOnServer(language: Language): Promise<OwnProfile | undefined> {
  try {
    return await askForPlayer(`/profile?locale=${language}`, {
      schema: ownProfileSchema,
      timeoutMs: OWN_TIMEOUT_MS,
    });
  } catch {
    return undefined;
  }
}
