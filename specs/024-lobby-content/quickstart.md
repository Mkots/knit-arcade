# Quickstart: Lobby, Banners, Targeting, Editorial Pages and Search Engines

> The daily block, tournaments, levels and the forms of the CMS for this content come with their features.

## Start

```sh
pnpm infra:up
pnpm db:migrate
pnpm dev
```

The lobby is at `http://localhost:3000`. Without content it shows the built-in banner and the games of the catalog.

## Check by hand

| Step | Expected |
|---|---|
| Publish a banner for guests in the CMS, load the lobby in a private window after 90 seconds | The banner is the first one |
| Sign in, load the lobby | The daily block is there. The banner for guests is gone |
| Give the banner an end one minute from now, publish, wait, load as a guest after 90 seconds more | It is gone without a change in the CMS |
| Publish a page with the slug `help` | `/pages/help` shows it, and the footer links to it |
| Open a preview of a draft | A bar says that it is a preview. The lobby in another window does not show the draft |
| Stop the CMS | Nothing changes |
| Stop the API with Ctrl+C, load the lobby as a guest | The last content with a remark. As a player: the built-in banner and a message |

## Check the headers

```sh
curl -sI http://localhost:3000/ | grep -iE 'cache-control|vary|x-robots'
curl -sI -H 'Cookie: __Host-knit_session=anything' http://localhost:3000/ | grep -iE 'cache-control'
curl -sI http://localhost:3000/settings | grep -i 'x-robots-tag'
curl -s http://localhost:3000/sitemap.xml
```

Expected: `public, max-age=60` with `Vary: Cookie` and no `X-Robots-Tag`. Then `private, no-store`. Then `noindex`. Then the lobby, the games, the tournaments and the pages with absolute addresses.

## Check by tests

```sh
pnpm test:unit
pnpm test:integration
pnpm test:e2e
pnpm exec specknit lint
pnpm exec specknit trace --feature lobby-content
pnpm exec specknit scenarios --feature 024-lobby-content
```

Expected: everything passes, and each scenario has a linked test with a result. A person still has to review the tests.

## Check in production

Look at the outcomes checked by hand in the [specification](spec.md#outcomes-checked-by-hand). The report of a search engine needs weeks.
