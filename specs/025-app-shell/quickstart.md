# Quickstart: App Shell

## Prepare

```sh
pnpm install
pnpm infra:up
pnpm db:migrate
pnpm --filter @knit-arcade/ui ladle
```

Expected: Ladle shows every shared part in both themes.

## Check by hand

```sh
WEB_TEST_PAGES=true pnpm dev
```

| Step | Expected |
|---|---|
| Open `/` with a width of 320 pixels | Five entries at the bottom, nothing to scroll sideways |
| Widen the window to 1024 pixels | A sidebar, no bar |
| Press Tab, then Enter | The focus is at the content |
| Choose the dark theme on `/settings` and reload | Dark from the first frame |
| Stop the API and open `/` | The page appears. Sections say that a service is unavailable |
| Sign in, claim a day with a booster on `/rewards`, and look at the header | Both balances, and the booster with its remaining time |
| Publish the settings with a notice and an address in the CMS, and wait 30 seconds | The notice is above the content of every page, and the address on `/settings` |
| Open `/test/parts` | Every shared part in every state |
| Look at the header, a card and a divider in both themes | A knitted band, a stitched edge and a yarn line, with the same shape |
| Open `/en-XA/settings` | Every text is between `⟦` and `⟧`, and one is plain English |
| Open `/xx/settings` | Page not found |

## Run the tests

```sh
pnpm test:unit
pnpm test:tooling
pnpm test:e2e
pnpm exec specknit lint
pnpm exec specknit trace --feature app-shell
```

Expected: all exit with 0.

## By a person

Read the header with VoiceOver on a phone and on a desktop, and show the five moods of Purl to five people without text.
