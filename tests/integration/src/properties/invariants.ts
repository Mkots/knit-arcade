import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

/** What has to hold after every sequence of operations. */
interface Invariant {
  /** The feature that owns the rule, as in FR-004 of platform quality. */
  readonly owner: string;
  readonly rule: string;
  /** Returns whatever breaks the rule for these players, or in the whole platform. */
  readonly findBreaches: (
    database: Database,
    players: readonly string[],
  ) => Promise<readonly unknown[]>;
}

/** Every later feature with value adds its line here. */
const INVARIANTS: readonly Invariant[] = [
  {
    owner: "008 wallet",
    rule: "each transaction adds up to zero in each currency",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select transaction_id, currency, sum(amount) from platform.ledger_posting
        where transaction_id in (
          select id from platform.ledger_transaction where account_id = any(${players}::uuid[])
        )
        group by transaction_id, currency having sum(amount) <> 0 or count(*) < 2`.execute(
        database,
      );
      return rows;
    },
  },
  {
    owner: "008 wallet",
    rule: "each balance equals the sum of its postings",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select account_id, beads, stitches from platform.wallet as wallet
        where account_id = any(${players}::uuid[]) and row(beads, stitches) is distinct from (
          select row(
            coalesce(sum(amount) filter (where currency = 'beads'), 0)::bigint,
            coalesce(sum(amount) filter (where currency = 'stitches'), 0)::bigint
          )
          from platform.ledger_posting as posting where posting.account_id = wallet.account_id
        )`.execute(database);
      return rows;
    },
  },
  {
    owner: "008 wallet",
    rule: "no balance of a player was ever below zero, and each follows from the one before",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select account_id, sequence, currency, amount, balance_after,
            sum(amount) over (partition by account_id, currency order by sequence) as running
          from platform.ledger_posting
          join platform.ledger_transaction using (account_id)
          where id = transaction_id and account_id = any(${players}::uuid[])
        ) as history
        where running < 0 or running <> balance_after`.execute(database);
      return rows;
    },
  },
  {
    owner: "008 wallet",
    rule: "each escrow holds what was paid into it, and never less than zero",
    findBreaches: async (database) => {
      const { rows } = await sql`
        select tournament_id, coalesce(beads, 0) as beads, coalesce(total, 0) as total
        from platform.ledger_escrow full join (
          select tournament_id, sum(amount) as total from platform.ledger_posting
          where side = 'escrow' group by tournament_id
        ) as history using (tournament_id)
        where coalesce(beads, 0) <> coalesce(total, 0) or beads < 0`.execute(database);
      return rows;
    },
  },
  {
    owner: "015 shop",
    rule: "each debit of the shop belongs to one owned item, and each compensation to one grant",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select coalesce(recorded.id, item.transaction_id) as id, recorded.kind, item.kind as reason
        from (
          select id, kind from platform.ledger_transaction
          where kind in ('shop_purchase', 'item_compensation') and account_id = any(${players}::uuid[])
        ) as recorded
        full join (
          select ledger_transaction_id as transaction_id, 'shop_purchase' as kind
          from platform.owned_item
          where source = 'purchase' and account_id = any(${players}::uuid[])
          union all
          select ledger_transaction_id, 'item_compensation' from platform.item_grant
          where outcome = 'compensated' and account_id = any(${players}::uuid[])
        ) as item on item.transaction_id = recorded.id and item.kind = recorded.kind
        where recorded.id is null or item.transaction_id is null`.execute(database);
      return rows;
    },
  },
  {
    owner: "010 exchange",
    rule: "each exchange took 20 stitches for each bead, exactly as the ledger has it",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select transaction_id, stitches, beads from platform.currency_exchange as exchange
        where account_id = any(${players}::uuid[]) and (
          stitches <> 20 * beads
          or (
            select array_agg(array[currency, amount::text] order by currency)
            from platform.ledger_posting as posting
            where posting.transaction_id = exchange.transaction_id and side = 'player'
          ) is distinct from array[array['beads', beads::text], array['stitches', (-stitches)::text]]
        )`.execute(database);
      return rows;
    },
  },
  {
    owner: "010 exchange",
    rule: "nobody exchanged more than 10 000 stitches on one day in UTC",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select account_id, (created_at at time zone 'UTC')::date as day, sum(stitches) as total
        from platform.currency_exchange where account_id = any(${players}::uuid[])
        group by 1, 2 having sum(stitches) > 10000 or bool_or(day <> (created_at at time zone 'UTC')::date)`.execute(
        database,
      );
      return rows;
    },
  },
  {
    owner: "014 daily rewards",
    rule: "each bundle and each price of a day is in the ledger with its amount, and nothing else is",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select recorded.key, posting.amount
          from platform.ledger_transaction as recorded
          join platform.ledger_posting as posting on posting.transaction_id = recorded.id
          where posting.side = 'player' and recorded.account_id = any(${players}::uuid[])
            and (recorded.key like 'bundle:' || recorded.account_id || ':%'
              or recorded.kind = 'calendar_buyback')
        ) as recorded
        full join (
          select 'bundle:' || account_id || ':' || source || ':' || source_key || ':' || currency
            as key, expected
          from platform.reward_grant
          cross join lateral (values ('beads', beads), ('stitches', stitches))
            as part (currency, expected)
          where expected > 0 and account_id = any(${players}::uuid[])
          union all
          select 'calendar:' || account_id || ':' || to_char(day, 'YYYY-MM-DD') || ':price', -price
          from platform.calendar_day
          where way = 'bought_back' and account_id = any(${players}::uuid[])
        ) as granted using (key)
        where amount is distinct from expected`.execute(database);
      return rows;
    },
  },
  {
    owner: "009 loyalty",
    rule: "each grant and each correction is in the ledger with its amount, and nothing else is",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select recorded.kind, recorded.reference_id as grant_id, posting.amount
          from platform.ledger_transaction as recorded
          join platform.ledger_posting as posting on posting.transaction_id = recorded.id
          where posting.side = 'player' and recorded.account_id = any(${players}::uuid[])
            and recorded.kind like 'loyalty\\_%'
        ) as recorded
        full join (
          select id::text as grant_id, amount as expected, case cause
            when 'session' then 'loyalty_session'
            when 'active_day' then 'loyalty_activity'
            else 'loyalty_tournament' end as kind
          from platform.loyalty_grant where account_id = any(${players}::uuid[])
          union all
          select id::text, correction, 'loyalty_season_topup'
          from platform.loyalty_grant
          where correction > 0 and account_id = any(${players}::uuid[])
        ) as granted using (kind, grant_id)
        where amount is distinct from expected`.execute(database);
      return rows;
    },
  },
  {
    owner: "011 progression",
    rule: "the XP of a season are the sum of its awards",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select account_id, season_id, progress.xp, awarded.xp as awarded
        from (select * from platform.season_progress where account_id = any(${players}::uuid[]))
          as progress
        full join (
          select account_id, season_id, sum(xp) as xp from platform.xp_award
          where account_id = any(${players}::uuid[]) group by account_id, season_id
        ) as awarded using (account_id, season_id)
        where progress.xp is distinct from awarded.xp`.execute(database);
      return rows;
    },
  },
  {
    owner: "011 progression",
    rule: "each reached level has one reward with its bundle, and no other level has one",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select account_id, season_id, level from platform.season_progress
          cross join generate_series(2, 60) as level
          where account_id = any(${players}::uuid[])
            and xp >= 200 * (level - 1) + 25 * (level - 1) * (level - 2)
        ) as reached
        full join (
          select account_id, season_id, level::integer from platform.level_reward
          where account_id = any(${players}::uuid[])
        ) as rewarded using (account_id, season_id, level)
        full join (
          select account_id, split_part(source_key, ':', 2) as season_id,
            split_part(source_key, ':', 3)::integer as level, beads
          from platform.reward_grant
          where source = 'level' and account_id = any(${players}::uuid[])
        ) as granted using (account_id, season_id, level)
        where reached is null or rewarded is null or beads is distinct from 50`.execute(database);
      return rows;
    },
  },
  {
    owner: "021 tournaments",
    rule: "each entry, prize and returned entry is in the ledger with its amount, and nothing else is",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        with entry as (
          select entry.*, state from platform.tournament_entry as entry
          join platform.tournament on tournament.id = tournament_id
          where tournament_id in (
            select tournament_id from platform.tournament_entry
            where account_id = any(${players}::uuid[])
          )
        )
        select * from (
          select recorded.key, posting.amount
          from platform.ledger_transaction as recorded
          join platform.ledger_posting as posting on posting.transaction_id = recorded.id
          where posting.side = 'escrow' and posting.tournament_id in (select tournament_id from entry)
        ) as recorded
        full join (
          select 'tournament:' || tournament_id || ':entry:' || account_id as key, paid_beads as expected
          from entry
          union all
          select 'tournament:' || tournament_id || ':refund:' || id, -paid_beads
          from entry where state = 'cancelled'
          union all
          select 'tournament:' || tournament_id || ':prize:' || place, -prize_beads
          from platform.tournament_result
          where prize_beads > 0 and tournament_id in (select tournament_id from entry)
        ) as expected using (key)
        where amount is distinct from expected`.execute(database);
      return rows;
    },
  },
  {
    owner: "021 tournaments",
    rule: "a tournament that ended holds nothing",
    findBreaches: async (database) => {
      const { rows } = await sql`
        select id, state, beads from platform.tournament
        join platform.ledger_escrow on tournament_id = id
        where state in ('finalized', 'cancelled') and beads <> 0`.execute(database);
      return rows;
    },
  },
  {
    owner: "012 achievements",
    rule: "a tier is unlocked exactly if the value reached its threshold",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select progress.account_id, achievement_id, period_key, tier
          from platform.achievement_progress as progress
          join platform.achievement_definition as definition on definition.id = achievement_id
          cross join lateral (values ('bronze', bronze), ('silver', silver), ('gold', gold))
            as step (tier, threshold)
          where value >= threshold and account_id = any(${players}::uuid[])
        ) as reached
        full join (
          select account_id, achievement_id, period_key, tier from platform.achievement_tier
          where account_id = any(${players}::uuid[])
        ) as unlocked using (account_id, achievement_id, period_key, tier)
        where reached is null or unlocked is null`.execute(database);
      return rows;
    },
  },
  {
    owner: "012 achievements",
    rule: "each unlocked tier has its bundle and its XP with the fixed amounts",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select key, bundle.stitches, award.base_xp from (
          select account_id, concat_ws(':', achievement_id, period_key, tier) as key,
            case tier when 'bronze' then 100 when 'silver' then 300 else 1000 end as stitches,
            case tier when 'bronze' then 100 when 'silver' then 250 else 500 end as xp
          from platform.achievement_tier where account_id = any(${players}::uuid[])
        ) as unlocked
        left join platform.reward_grant as bundle on bundle.source = 'achievement'
          and bundle.account_id = unlocked.account_id and bundle.source_key = key
        left join platform.xp_award as award on award.source = 'achievement_tier'
          and award.account_id = unlocked.account_id and award.source_id = key
        where unlocked.stitches is distinct from bundle.stitches
          or unlocked.xp is distinct from award.base_xp`.execute(database);
      return rows;
    },
  },
  {
    owner: "013 daily quests",
    rule: "each completed quest was paid once, with its stitches and its XP",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select quest.id from platform.quest as quest
        left join platform.reward_grant as bundle on bundle.account_id = quest.account_id
          and bundle.source = 'quest' and bundle.source_key = quest.id::text
        left join platform.xp_award as award on award.account_id = quest.account_id
          and award.source = 'quest' and award.source_id = quest.id::text
        where quest.account_id = any(${players}::uuid[])
          and (quest.state = 'completed') is distinct from
            (bundle.stitches is not null and award.source_id is not null)`.execute(database);
      return rows;
    },
  },
];

/** Every broken rule with what breaks it. Nothing if all of them hold. */
export async function findBreaches(
  database: Database,
  players: readonly string[],
): Promise<string[]> {
  const breaches: string[] = [];
  for (const { owner, rule, findBreaches: find } of INVARIANTS) {
    const found = await find(database, players);
    if (found.length > 0) breaches.push(`${owner}: ${rule}, but ${JSON.stringify(found)}`);
  }
  return breaches;
}
