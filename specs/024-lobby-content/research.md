# Research: Lobby, Banners, Targeting, Editorial Pages and Search Engines

Checked on 2026-12-27: the documentation of TanStack Start on [server routes](https://tanstack.com/start/latest/docs/framework/react/guide/server-routes), [headers of a page](https://tanstack.com/start/latest/docs/framework/react/guide/isr) and
[search engines](https://tanstack.com/start/latest/docs/framework/react/guide/seo), and the code of this repository. Nothing was built or measured.

## No new dependency

- **Decision**: banners, structured text, site map and the short store of public data are written with the libraries that exist.
- **Rationale**: the carousel is a list that scrolls and snaps, which CSS does. A site map is one short XML document. Structured text has four kinds of blocks.
- **Alternatives**: a carousel library costs script budget and brings movement that has to be switched off. A renderer for the editor of the CMS would tie the web application to the CMS.

## Structured text instead of HTML

- **Decision**: the CMS turns its text into the closed list of blocks, the Platform API checks it, and the web application makes React elements from it. HTML is never stored, sent or inserted.
- **Rationale**: there is nothing to clean, so nothing can be forgotten. Another CMS could write the same form.
- **Alternatives**: HTML with a sanitizer needs a dependency on both sides, and a defect in it is a hole. Markdown allows HTML and needs a parser.

## Selection on the server, both pictures in the page

- **Decision**: the Platform API selects by visitor and instant. The page contains both pictures, and the browser takes one by the width of the layout.
- **Rationale**: business rules run on the backend. No guess of the device from its name, and one guest page for all screens.
- **Alternatives**: selecting in the browser would send banners that are not meant for the visitor. One page for each class of device doubles the stored pages.

## What may be stored

- **Decision**: a guest page is `public, max-age=60` with `Vary: Cookie`, everything else is `private, no-store`.
- **Rationale**: a browser uses a stored page without asking anybody. `Vary: Cookie` makes a page of the time before the sign-in unusable, because the request then has another cookie. A shared store that ignores `Vary` would
  still only hold guest pages, because a response for a player is never stored. In production there is no shared store today.
- **Alternatives**: no storing at all is simpler, but every visitor of a banner that was shared costs a rendering. A separate address for players would show in links.
- **Not covered by headers**: the page that a browser keeps alive for going back. See [the plan](plan.md#going-back-in-the-browser).

## Last public copy in the memory of the web application

- **Decision**: one entry for each address and language in the process, fresh for 30 seconds, usable for 1 hour while the backend does not answer.
- **Where**: `createPublicCopy`, which game-catalog uses as well. Visitors who ask at the same time share one request, and a failed backend rests for 5 seconds.
- **Rationale**: the web application has no store, and must not get one. After a restart during an outage the built-in banner is enough.
- **Alternatives**: a file on a volume survives a restart, but adds state to a container that is read-only today. Valkey is not reachable for the web application by design.

## Previews as a record

- **Decision**: a random token whose hash is stored with the draft for 10 minutes.
- **Rationale**: the Platform API never calls the CMS, so the draft has to be handed over. Then a signature adds nothing to a random token.
- **Alternatives**: a signed link that contains the draft is too long. Reading the draft from the CMS reverses the direction of requests.

## Description for search engines

- **Decision**: every response says `noindex` unless its route is in the table of listed pages. `robots.txt` only excludes `/api/`.
- **Rationale**: a forgotten page is then not listed. A page that `robots.txt` blocks cannot tell that it does not want to be listed.
- **Alternatives**: marking the excluded pages, where a forgotten one is public.

## Assumed

- The object storage delivers `public/cms/` with a long time for storing, because a file is never replaced under the same key. This belongs to content-management.
- The feature app-shell applies the theme with a small script in the page before the first frame, so the HTML is the same for all guests.
- The numbers of the specification fit the budgets of platform-quality. That is measured there.
