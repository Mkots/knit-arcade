import type { Database } from "@knit-arcade/database";
import { sql } from "kysely";

/** What has to hold after every sequence of operations. */
interface Invariant {
  /** The rows behind it stay when an account is deleted. All other rules only count for accounts that exist. */
  readonly staysAfterDeletion?: true;
  /** Compares with what a session or a tournament left behind. */
  readonly needsPlayedSessions?: true;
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
// [impl:platform-quality/fr-004#1]
const INVARIANTS: readonly Invariant[] = [
  {
    owner: "008 wallet",
    staysAfterDeletion: true,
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
    staysAfterDeletion: true,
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
    staysAfterDeletion: true,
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
    staysAfterDeletion: true,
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
    owner: "007 game-sessions",
    staysAfterDeletion: true,
    needsPlayedSessions: true,
    rule: "each paid session has its stake and its continues in the ledger, and exactly one end with its amount",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select recorded.key, recorded.kind, posting.amount
          from platform.ledger_transaction as recorded
          join platform.ledger_posting as posting on posting.transaction_id = recorded.id
          where posting.side = 'player' and recorded.account_id = any(${players}::uuid[])
            and recorded.reference_type = 'game_session'
        ) as recorded
        full join (
          select 'session:' || session.id || ':' || part.name as key, part.amount as expected
          from (select * from platform.game_session where account_id = any(${players}::uuid[])) as session
          left join lateral (
            select coalesce(sum(price), 0) as paid,
              coalesce(sum(price) filter (where state = 'returned'), 0) as returned
            from platform.game_session_continue where session_id = session.id
          ) as bought on true
          cross join lateral (values
            ('stake', -stake),
            ('payout', case when state = 'settled' then payout end),
            ('continue-refund', case when state = 'settled' then returned end),
            ('refund', case when state = 'refunded' then stake + paid end)
          ) as part (name, amount)
          where part.amount <> 0
          union all
          select 'session:' || session_id || ':continue:' || number, -price
          from platform.game_session_continue
          join platform.game_session on id = session_id
          where account_id = any(${players}::uuid[])
        ) as expected using (key)
        where amount is distinct from expected`.execute(database);
      return rows;
    },
  },
  {
    owner: "007 game-sessions",
    staysAfterDeletion: true,
    needsPlayedSessions: true,
    rule: "a refund returns what was paid, and a settlement keeps the spend",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select id, state, spend, refund_amount, paid, returned from platform.game_session
        left join lateral (
          select coalesce(sum(price), 0) as paid,
            coalesce(sum(price) filter (where platform.game_session_continue.state = 'returned'), 0) as returned
          from platform.game_session_continue where session_id = id
        ) as bought on true
        where account_id = any(${players}::uuid[]) and case state
          when 'refunded' then refund_amount is distinct from stake + paid or paid <> returned
          when 'settled' then spend is distinct from stake + paid - returned
          else returned <> 0 end`.execute(database);
      return rows;
    },
  },
  {
    owner: "007 game-sessions",
    staysAfterDeletion: true,
    rule: "a payout is at most 1.5 stakes, and never falls when the performance rises",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select id, stake, performance, payout,
            max(payout) over (partition by stake order by performance) as most
          from platform.game_session
          where state = 'settled' and account_id = any(${players}::uuid[])
        ) as settled
        where payout < 0 or payout > 1.5 * stake or payout < most`.execute(database);
      return rows;
    },
  },
  {
    owner: "015 shop",
    rule: "what was paid for an item equals its price",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select item_id, rarity, price_stitches, amount from platform.owned_item
        join platform.item on platform.item.id = item_id
        left join platform.ledger_posting as posting
          on posting.transaction_id = ledger_transaction_id and side = 'player'
        where source = 'purchase' and platform.owned_item.account_id = any(${players}::uuid[]) and (
          price_stitches is distinct from
            case rarity when 'common' then 1500 when 'rare' then 5000 else 15000 end
          or -amount is distinct from price_stitches
        )`.execute(database);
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
    staysAfterDeletion: true,
    rule: "nothing turns beads into stitches",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select transaction_id from platform.ledger_posting
        where side = 'player' and transaction_id in (
          select transaction_id from platform.ledger_posting where account_id = any(${players}::uuid[])
        )
        group by transaction_id
        having bool_or(currency = 'beads' and amount < 0) and bool_or(currency = 'stitches' and amount > 0)`.execute(
        database,
      );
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
    owner: "014 daily rewards",
    rule: "each day of the calendar has one bundle with its reward, whether claimed or bought back",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select source_key, day, stitches, price from (
          select account_id, to_char(day, 'YYYY-MM-DD') as day, 'calendar:' || to_char(day, 'YYYY-MM-DD') as source_key,
            grant_id, price, way, 40 + 4 * extract(day from day) as reward,
            case extract(day from day) when 7 then '{xp}' when 14 then '{loyalty}' when 21 then '{xp}'
              when 28 then '{loyalty}' else '{}' end::text[] as booster
          from platform.calendar_day where account_id = any(${players}::uuid[])
        ) as received
        full join (
          select * from platform.reward_grant
          where source = 'calendar' and account_id = any(${players}::uuid[])
        ) as bundle using (account_id, source_key)
        where bundle.id is distinct from grant_id or stitches is distinct from reward
          or boosters is distinct from booster
          or price is distinct from case way when 'bought_back'
            then 2 * reward + case when booster = '{}' then 0 else 200 end end`.execute(database);
      return rows;
    },
  },
  {
    owner: "014 daily rewards",
    rule: "boosters of the same kind never overlap, and each lasts one day",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select account_id, kind, starts_at, ends_at,
            lag(ends_at) over (partition by account_id, kind order by starts_at, ends_at) as before
          from platform.booster where account_id = any(${players}::uuid[])
        ) as booster
        where starts_at < before or ends_at - starts_at <> interval '24 hours'`.execute(database);
      return rows;
    },
  },
  {
    owner: "009 loyalty",
    rule: "stitches follow the formula, never fall when the spend rises, and a later top-up is the difference",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select id, cause, base, multiplier, booster, amount, final_multiplier, correction,
            max(amount) over (partition by multiplier, booster order by base) as most,
            floor(base::bigint * multiplier * booster / 1000000.0) as exact,
            floor(base::bigint * final_multiplier * booster / 1000000.0) as final
          from platform.loyalty_grant where account_id = any(${players}::uuid[])
        ) as given
        where amount < 0 or amount < most or amount <> exact
          or coalesce(correction, 0) <> coalesce(final - amount, 0)`.execute(database);
      return rows;
    },
  },
  {
    owner: "009 loyalty",
    needsPlayedSessions: true,
    rule: "only settled sessions, active days and entries of finalized tournaments are worth stitches",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select given.* from platform.loyalty_grant as given
        left join platform.game_session as session
          on cause in ('session', 'active_day') and session.id::text = given.reference_id::text
        left join platform.tournament_entry as entry
          on cause = 'tournament_entry' and entry.id::text = given.cause_id
        left join platform.tournament as tournament on tournament.id = entry.tournament_id
        where given.account_id = any(${players}::uuid[]) and not coalesce(case cause
          when 'session' then session.state = 'settled' and session.spend = given.base
            and session.account_id = given.account_id
          when 'active_day' then session.state = 'settled' and given.base = 50
            and session.account_id = given.account_id
            and to_char(session.charged_at at time zone 'UTC', 'YYYY-MM-DD') = given.cause_id
          else tournament.state = 'finalized' and entry.paid_beads = given.base
            and entry.account_id = given.account_id end, false)`.execute(database);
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
    rule: "XP only grow, and each award starts from the sum of those before",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select account_id, season_id, source, source_id, xp, season_xp,
            sum(xp) over (partition by account_id, season_id order by season_xp) as total
          from platform.xp_award where account_id = any(${players}::uuid[])
        ) as award
        where xp < 0 or season_xp <> total`.execute(database);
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
    staysAfterDeletion: true,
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
    staysAfterDeletion: true,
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
    owner: "021 tournaments",
    staysAfterDeletion: true,
    rule: "the places follow from the attempts, in whatever order their results arrived",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select result.tournament_id, result.account_id, place, score, attempts, total, count,
            row_number() over (
              partition by result.tournament_id order by total desc, count, last_charged_at, entered_at, entry.id
            ) as expected
          from platform.tournament_result as result
          join platform.tournament_entry as entry using (tournament_id, account_id)
          left join lateral (
            select sum(session.performance) as total, count(*) as count, max(session.charged_at) as last_charged_at
            from platform.game_session as session
            where session.tournament_id = result.tournament_id
              and session.account_id = result.account_id and session.state = 'settled'
          ) as played on true
          where result.tournament_id in (
            select tournament_id from platform.tournament_entry where account_id = any(${players}::uuid[])
          )
        ) as placed
        where place <> expected or score is distinct from total or attempts is distinct from count`.execute(
        database,
      );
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
            (bundle.stitches is not null and award.source_id is not null)
          or bundle.stitches <> case difficulty when 'easy' then 60 when 'medium' then 90 else 150 end`.execute(
        database,
      );
      return rows;
    },
  },
  {
    owner: "013 daily quests",
    rule: "only sessions of its own day count for a quest",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select quest.id, quest.day, quest.kind, quest.progress, quest.target, (
            select case quest.kind
              when 'total_performance' then coalesce(sum(performance), 0)
              when 'reach_performance' then coalesce(max(performance), 0)
              when 'different_games' then count(distinct game_id)
              else count(*) end
            from platform.game_session as session
            where session.account_id = quest.account_id and session.state = 'settled'
              and session.charged_at >= quest.counts_from
              and (session.charged_at at time zone 'UTC')::date = quest.day
              and (quest.game_id is null or session.game_id = quest.game_id)
          ) as reached
          from platform.quest as quest where quest.account_id = any(${players}::uuid[])
        ) as counted
        where progress > least(reached, target)`.execute(database);
      return rows;
    },
  },
  {
    owner: "026 seasons",
    rule: "a multiplier is between 1 and 1.5, and follows from the level at the end of the season before",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select given.id, given.season_id, multiplier, final_multiplier, provisional, level
        from platform.loyalty_grant as given
        left join platform.season_result as result on result.account_id = given.account_id
          and result.season_id =
            to_char(to_date(given.season_id, 'YYYY-MM') - interval '1 month', 'YYYY-MM')
        where given.account_id = any(${players}::uuid[]) and (
          multiplier not between 1000 and 1500 or final_multiplier not between 1000 and 1500
          or case when provisional then multiplier <> 1000
            else coalesce(final_multiplier, multiplier) <>
              1000 + 10 * (least(coalesce(level, 1), 51) - 1) end
        )`.execute(database);
      return rows;
    },
  },
  {
    owner: "026 seasons",
    needsPlayedSessions: true,
    rule: "a final season has the XP and the level of everybody, and nothing changes them afterwards",
    findBreaches: async (database, players) => {
      const { rows } = await sql`
        select * from (
          select account_id, season_id, xp, (
            select max(level) from generate_series(1, 60) as level
            where xp >= 200 * (level - 1) + 25 * (level - 1) * (level - 2)
          ) as level
          from platform.season_progress join platform.season on season.id = season_id
          where finalized_at is not null and xp > 0 and account_id = any(${players}::uuid[])
        ) as reached
        full join (
          select * from platform.season_result where account_id = any(${players}::uuid[])
        ) as result using (account_id, season_id)
        where row(reached.xp, reached.level) is distinct from row(result.xp, result.level)`.execute(
        database,
      );
      return rows;
    },
  },
  {
    owner: "026 seasons",
    needsPlayedSessions: true,
    staysAfterDeletion: true,
    rule: "a season is announced once, and nobody with fewer XP has a better place",
    findBreaches: async (database) => {
      const { rows } = await sql`
        select season_id, place, xp from (
          select season_id, place, xp,
            lag(xp) over (partition by season_id order by place) as before,
            count(*) over (partition by season_id, place) as sharing
          from platform.season_result where place is not null
        ) as placed
        where xp > before or sharing > 1
        union all
        select payload ->> 'seasonId', null, count(*)::integer from platform.outbox_event
        where name = 'season.finalized' group by 1 having count(*) > 1`.execute(database);
      return rows;
    },
  },
];

/**
 * Every broken rule with what breaks it. Nothing if all of them hold. A suite whose fixture has stand-ins for sessions or
 * tournaments, instead of playing them, has none of their movements, so it cannot look at the rules about them.
 */
export async function findBreaches(
  database: Database,
  players: readonly string[],
  { sessions = "played" }: { readonly sessions?: "played" | "stand-ins" } = {},
): Promise<string[]> {
  const existing = await findExisting(database, players);
  const rules = INVARIANTS.filter(
    ({ needsPlayedSessions = false }) => sessions === "played" || !needsPlayedSessions,
  );
  const breaches = await Promise.all(
    rules.map(async ({ owner, rule, staysAfterDeletion, findBreaches: find }) => {
      const found = await find(database, staysAfterDeletion === true ? players : existing);
      return found.length === 0 ? [] : [`${owner}: ${rule}, but ${JSON.stringify(found)}`];
    }),
  );
  return breaches.flat();
}

async function findExisting(database: Database, players: readonly string[]): Promise<string[]> {
  const rows = await database
    .selectFrom("platform.wallet")
    .select("account_id")
    .where("account_id", "in", players)
    .where("closed_at", "is", null)
    .execute();
  return rows.map(({ account_id: id }) => id);
}
