# Quickstart: Daily Rewards

Step 7 needs paid sessions with XP and stitches (007, 009, 011), and step 8 the form for calendars in the CMS (023). Everything else works.

## Automated

| Command | Expected |
|---|---|
| `pnpm infra:up`, `pnpm db:migrate` | The migration of this feature is applied |
| `pnpm test:unit` | Rules, prices and the order of boosters pass |
| `pnpm test:integration` | Claims, buy-backs, bundles, boosters, themes, export and deletion pass against PostgreSQL |
| `pnpm test:e2e` | The page of the rewards passes on `desktop` and `phone` |
| `pnpm exec specknit trace --feature daily-rewards` | Exit code 0 |

## By hand

1. Start the services, the Platform API and the web application, and register an account.
2. Open `/rewards`. Today is available, earlier days are before the registration, later ones are upcoming.
3. Claim today. The stitches in the wallet rise by the shown amount, and the day is claimed.
4. Claim the same day in a tab that was opened before. The page says that the reward was received, and the balance stays.
5. Move the registration of the account to the start of the month in the local database: `update platform.account set registered_at = date_trunc('month', now(), 'UTC')`.
   Reload. From the 2nd of a month on, earlier days are missed and have a price.
6. Buy one back. The dialog names price, reward and balance. The history of the wallet then has one debit and one reward.
7. Claim or buy back a day with a booster, and look at the display of the boosters: kind and end are there, and a paid session after that has 1.5 times the XP or
   stitches of its spend.
8. Publish a calendar for this month in the CMS. The page shows its name and texts, and the rewards are unchanged.
