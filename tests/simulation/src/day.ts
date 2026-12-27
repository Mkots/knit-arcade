import {
  BOOSTER_PERMILLE,
  ITEM_PRICES,
  MAX_CONTINUES,
  numberOfDay,
  PLAIN_PERMILLE,
  toDay,
} from "@knit-arcade/api/rules";
import { SESSIONS_BEFORE_ENTRY, type Stake } from "@knit-arcade/contracts";

import {
  type Account,
  buyBackDay,
  buyItem,
  claimDay,
  exchangeStitches,
  payContinue,
  payStake,
  priceOfContinue,
  refundStake,
  settleSession,
  takeRefill,
  type World,
} from "./account.ts";
import { Instant } from "./instant.ts";
import {
  BETWEEN_SESSIONS,
  CONTINUE_GAIN,
  DEFEAT_BELOW,
  ENTRY_BEADS,
  FAVOURITE_PERCENT,
  GAMES,
  HABITS,
  type Profile,
  REGULAR_EXCHANGE,
  SHORT_OF_BEADS,
  STAKES,
} from "./profiles.ts";
import type { Luck } from "./random.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** From one charge to the next, and from a charge to its settlement. */
const SESSION_MS = 4 * MINUTE_MS;
const GAME_MS = 3 * MINUTE_MS;
/** So early that even the longest day of sessions ends before midnight. */
const LATEST_START_MINUTE = 12 * 60;

/** What an optimizer tries on purpose, to see whether it pays. */
export interface Tricks {
  /** Cancels a session before each real one, which is a failure without a game. */
  readonly provokesFailures?: boolean;
  /** Loses on purpose until the refill is available. */
  readonly emptiesBalance?: boolean;
  /** Misses each third day without a booster in the calendar. */
  readonly missesDays?: boolean;
  /** Buys back the missed days without a booster. */
  readonly buysBackPlainDays?: boolean;
}

/** A tournament that somebody can enter today. */
export interface OpenTournament {
  readonly gameId: string;
  readonly enter: (player: Player, now: Date) => void;
  readonly attempt: (player: Player, performance: number, chargedAt: Date) => void;
}

/** What a player did in one season. */
export interface Tally {
  wished: number;
  played: number;
  activeDays: number;
}

export interface Player {
  readonly account: Account;
  readonly profile: Profile;
  readonly tricks: Tricks;
  /** How much better the player is than the mean of the profile. */
  readonly talent: number;
  readonly favourite: number;
  tally: Tally;
  itemsBought: number;
  /** The rarity that the player saves for. */
  wish: keyof typeof ITEM_PRICES;
}

const RARITIES = ["common", "rare", "epic"] as const;

/** The next thing in the shop that somebody wants. Each rarity is as likely as the others. */
export const chooseWish = (luck: Luck): Player["wish"] =>
  RARITIES[luck.below(RARITIES.length)] ?? "common";

interface Today {
  readonly world: World;
  readonly player: Player;
  readonly luck: Luck;
  readonly startsAt: number;
  readonly tournament: OpenTournament | undefined;
  /** Whether the player wants to take part this week. */
  readonly wantsTournament: boolean;
}

/** One day of a player: calendar, quests, sessions one after the other, exchange and shop. */
export function playDay(today: Today): void {
  const { world, player, luck, startsAt } = today;
  const { account, profile, tally } = player;
  const habits = HABITS[profile];
  if (!luck.percent(habits.activeDays)) return;
  let clock = startsAt + luck.below(LATEST_START_MINUTE) * MINUTE_MS;
  visitCalendar(today, new Instant(clock));
  const wished = luck.poisson(habits.sessions);
  tally.wished += wished;
  if (wished > 0) tally.activeDays += 1;
  const lost = player.tricks.emptiesBalance === true ? emptyBalance(today, clock, wished) : 0;
  tally.played += lost;
  clock += lost * SESSION_MS;
  for (let left = wished - lost; left > 0; left -= 1) {
    if (!playSession(today, new Instant(clock))) break;
    tally.played += 1;
    clock += SESSION_MS;
  }
  const now = new Instant(clock);
  if (habits.exchange === "first") exchangeStitches(world, account, Infinity, now);
  if (habits.buysItems) goShopping(today);
}

/** Returns whether the player could pay. */
function playSession(today: Today, chargedAt: Date): boolean {
  const { world, player, luck, tournament } = today;
  const { account, profile } = player;
  const habits = HABITS[profile];
  // All of it is drawn in any case, so that the luck of the next session does not depend on the balance.
  const usual = habits.stakes[luck.below(habits.stakes.length)] ?? 10;
  const gameId = chooseGame(player, luck);
  const mean = habits.performance(account.settledSessions) * world.rules.skill + player.talent;
  const drawn = clamp(Math.round(mean + BETWEEN_SESSIONS * luck.normal()));
  const chances = Array.from({ length: MAX_CONTINUES }, () => ({
    wants: luck.uniform() * 100,
    gain: luck.below(CONTINUE_GAIN + 1),
  }));

  if (habits.exchange === "when short" && account.wallet.beads < SHORT_OF_BEADS) {
    exchangeStitches(world, account, REGULAR_EXCHANGE, chargedAt);
  }
  enterTournament(today, chargedAt);
  const stake = findStake(world, player, usual, chargedAt);
  if (stake === undefined) return false;
  if (player.tricks.provokesFailures === true) {
    payStake(world, account, stake);
    refundStake(world, account, stake);
  }
  payStake(world, account, stake);
  let performance = drawn;
  let continues = 0;
  for (const { wants, gain } of chances) {
    if (performance >= DEFEAT_BELOW || !wantsContinue(today, { stake, performance, wants })) break;
    payContinue(world, account, stake);
    continues += 1;
    performance = clamp(performance + gain);
  }
  const settledAt = new Instant(chargedAt.getTime() + GAME_MS);
  settleSession(world, account, { gameId, stake, continues, performance, chargedAt, settledAt });
  if (tournament?.gameId === gameId) tournament.attempt(player, performance, chargedAt);
  return true;
}

const clamp = (performance: number): number => Math.min(1000, Math.max(0, performance));

function chooseGame({ favourite }: Player, luck: Luck): string {
  const others = GAMES.length - 1;
  const drawn = luck.uniform() * 100;
  const step =
    drawn < FAVOURITE_PERCENT
      ? 0
      : 1 + Math.floor(((drawn - FAVOURITE_PERCENT) / (100 - FAVOURITE_PERCENT)) * others);
  return GAMES[(favourite + step) % GAMES.length] ?? GAMES[0];
}

/** The usual stake or the next smaller one that the balance allows, then the refill, then the exchange. */
function findStake(
  world: World,
  { account, profile }: Player,
  usual: Stake,
  now: Date,
): Stake | undefined {
  const payable = (): Stake | undefined =>
    STAKES.findLast((stake) => stake <= usual && stake <= account.wallet.beads);
  const stake = payable();
  if (stake !== undefined) return stake;
  if (takeRefill(world, account, now)) return payable();
  if (HABITS[profile].exchange === "never") return undefined;
  exchangeStitches(world, account, REGULAR_EXCHANGE, now);
  return payable();
}

function wantsContinue(
  { world, player }: Today,
  {
    stake,
    performance,
    wants,
  }: { readonly stake: Stake; readonly performance: number; readonly wants: number },
): boolean {
  const { continues } = HABITS[player.profile];
  const price = priceOfContinue(world, stake);
  if (player.account.wallet.beads < price) return false;
  if (continues !== "only with a gain") return wants < continues;
  const expected = clamp(performance + CONTINUE_GAIN / 2);
  const { payout } = world.rules;
  return payout(stake, expected) - payout(stake, performance) > price;
}

function enterTournament({ player, tournament, wantsTournament }: Today, now: Date): void {
  const { account } = player;
  if (tournament === undefined || !wantsTournament) return;
  if (account.settledSessions < SESSIONS_BEFORE_ENTRY || account.wallet.beads < ENTRY_BEADS) return;
  tournament.enter(player, now);
}

/** Claims today, and buys back what pays for itself or what the player tries on purpose. */
function visitCalendar(today: Today, now: Date): void {
  const { world, player } = today;
  const { account, profile, tricks } = player;
  const day = toDay(now);
  const isPlain = (other: string): boolean =>
    world.rules.rewardOfDay(numberOfDay(other)).booster === null;
  const misses = tricks.missesDays === true && numberOfDay(day) % 3 === 0 && isPlain(day);
  if (!misses) claimDay(world, account, day, now);
  if (profile !== "optimizer") return;
  for (const missed of listMissed(account, now)) {
    const isTried = tricks.buysBackPlainDays === true && isPlain(missed);
    if (isTried || paysToBuyBack(today, missed)) buyBackDay(world, account, missed, now);
  }
}

/** The earlier days of this month since the registration without a claim. */
function listMissed(account: Account, now: Date): string[] {
  const today = toDay(now);
  return Array.from({ length: numberOfDay(today) - 1 }, (_, index) =>
    toDay(new Date(now.getTime() - (index + 1) * DAY_MS)),
  ).filter((day) => day >= account.registeredOn && !account.claimed.has(day));
}

/** Compares the price with the stitches, and with what the booster adds to a day of usual spend. */
function paysToBuyBack({ world, player }: Today, day: string): boolean {
  const { rules } = world;
  const { account, profile } = player;
  const { stitches, booster } = rules.rewardOfDay(numberOfDay(day));
  const stake = STAKES.findLast((each) => each <= account.wallet.beads) ?? 0;
  const spend = HABITS[profile].sessions * stake;
  const { multiplier, level } = account;
  let gain = stitches;
  if (booster === "loyalty") {
    gain +=
      rules.stitchesOfSpend(spend, { multiplier, booster: BOOSTER_PERMILLE }) -
      rules.stitchesOfSpend(spend, { multiplier, booster: PLAIN_PERMILLE });
  } else if (booster === "xp") {
    const xp = rules.xpOfSpend(spend, BOOSTER_PERMILLE) - spend;
    const levels = xp / (rules.xpForLevel(level + 1) - rules.xpForLevel(level));
    gain += (levels * rules.bundleOfLevel(undefined).beads * 100) / rules.beadsFor(100);
  }
  return gain > rules.priceOfDay(numberOfDay(day));
}

/** Loses with the largest stakes until the refill is possible. Returns how many sessions of the day it took. */
function emptyBalance({ world, player, luck }: Today, from: number, wished: number): number {
  const { account } = player;
  let lost = 0;
  for (; lost < wished; lost += 1) {
    const clock = from + lost * SESSION_MS;
    const chargedAt = new Instant(clock);
    const stake = STAKES.findLast((each) => each <= account.wallet.beads);
    if (stake === undefined) break;
    payStake(world, account, stake);
    settleSession(world, account, {
      gameId: chooseGame(player, luck),
      stake,
      continues: 0,
      performance: 0,
      chargedAt,
      settledAt: new Instant(clock + GAME_MS),
    });
  }
  takeRefill(world, account, new Instant(from + lost * SESSION_MS));
  return lost;
}

/** Buys what the player saved for. The shop always has something else that nobody owns yet. */
function goShopping({ world, player, luck }: Today): void {
  const { account } = player;
  while (account.wallet.stitches >= ITEM_PRICES[player.wish]) {
    player.itemsBought += 1;
    buyItem(world, account, `${player.wish} ${player.itemsBought}`, ITEM_PRICES[player.wish]);
    player.wish = chooseWish(luck);
  }
}
