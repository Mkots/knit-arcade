import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { FOOTER_SLUGS } from "../editorial-pages/footer-slugs.ts";
import { offeredLanguages } from "../language/languages.ts";
import { describeLobby, loadLobby } from "./load-lobby.server.ts";
import { loadPage, loadPreview } from "./load-page.server.ts";
import { loadSite } from "./load-site.server.ts";

const languageSchema = z.enum(offeredLanguages(true));

export const getLobby = createServerFn({ method: "GET" })
  .validator(languageSchema)
  .handler(async ({ data: language }) => {
    const lobby = await loadLobby(language);
    return { lobby, status: describeLobby(lobby) };
  });

export const getEditorialPage = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().max(100), language: languageSchema }))
  .handler(({ data: { slug, language } }) => loadPage(slug, language));

export const getPreview = createServerFn({ method: "GET" })
  .validator(z.object({ token: z.string().max(100), language: languageSchema }))
  .handler(({ data: { token, language } }) => loadPreview(token, language));

/** For the frame of all pages. Without an answer, they work without it. */
export const getSite = createServerFn({ method: "GET" })
  .validator(languageSchema)
  .handler(async ({ data: language }) => {
    const answer = await loadSite(language);
    if (answer.status === "missing" || answer.status === "unavailable") {
      return { isCurrent: false, site: undefined };
    }
    const { value: site, status } = answer;
    // There can be hundreds of pages, and the footer needs five.
    const pages = site.pages.filter(({ slug }) => FOOTER_SLUGS.includes(slug));
    return { isCurrent: status === "current", site: { ...site, pages } };
  });
