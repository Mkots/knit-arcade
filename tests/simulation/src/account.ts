import {
  ACTIVE_DAY_BASE,
  type AchievementRule,
  advance,
  BOOSTER_PERMILLE,
  type Bundle,
  calculateStitches,
  type Cause as Happening,
  chooseTrio,
  DAILY_LIMIT,
  DEFAULT_TRACK,
  EMAIL_BONUS,
  type Goal,
  HISTORY_DAYS,
  type Interval,
  ITEM_COMPENSATION,
  largestAmount,
  measureProgress,
  multiplierOfLevel,
  nextBooster,
  numberOfDay,
  PLAIN_PERMILLE,
  type PlayedSession,
  STARTING_BEADS,
  toDay,
  XP_AMOUNTS,
} from "@knit-arcade/api/rules";
import { type BoosterKind, QUEST_KINDS, type Stake } from "@knit-arcade/contracts";

import type { Book, Cause, Wallet } from "./book.ts";
import { GAMES } from "./profiles.ts";
import type { Rules } from "./rules.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
const ALL_KINDS = new Set(QUEST_KINDS);

/** Where accounts live. The order of what happens to an account is that of the modules of the platform. */
export interface World {
  readonly rules: Rules;
  readonly book: Book;
  readonly achievementsAt: (instant: Date) => readonly AchievementRule[];
}

interface Quests {
  readonly day: string;
  readonly goals: readonly Goal[];
  readonly done: Set<Goal>;
  readonly sessions: PlayedSession[];
}

/** One player as the platform sees them. */
export interface Account {
  readonly id: string;
  readonly wallet: Wallet;
  readonly items: Set<string>;
  readonly achievements: { readonly values: Map<string, number>; readonly marks: Set<string> };
  readonly boosters: Record<BoosterKind, Interval[]>;
  /** Days of the calendar that were claimed or bought back. */
  readonly claimed: Set<string>;
  readonly registeredOn: string;
  seasonXp: number;
  level: number;
  multiplier: number;
  settledSessions: number;
  /** The last ones, which decide about quests. */
  history: PlayedSession[];
  quests: Quests | undefined;
  activeOn: string | undefined;
  refilledOn: string | undefined;
  exchanged: { readonly day: string; readonly stitches: number };
}

/** Registers a player who confirms the address at once. */
export function openAccount({ book }: Pick<World, "book">, id: string, now: Date): Account {
  const wallet = book.open();
  book.move(wallet, "beads", "start", STARTING_BEADS);
  book.move(wallet, "beads", "address", EMAIL_BONUS);
  return {
    id,
    wallet,
    items: new Set(),
    achievements: { values: new Map(), marks: new Set() },
    boosters: { xp: [], loyalty: [] },
    claimed: new Set(),
    registeredOn: toDay(now),
    seasonXp: 0,
    level: 1,
    multiplier: multiplierOfLevel(1),
    settledSessions: 0,
    history: [],
    quests: undefined,
    activeOn: undefined,
    refilledOn: undefined,
    exchanged: { day: "", stitches: 0 },
  };
}

/** The level of the season that ends is worth something in the next one. */
export function endSeason(account: Account): void {
  account.multiplier = multiplierOfLevel(account.level);
  account.seasonXp = 0;
  account.level = 1;
}

/** When something happened, and when the platform learned of it. */
interface Times {
  readonly occurredAt: Date;
  readonly now: Date;
}

function boosterAt(account: Account, kind: BoosterKind, instant: Date): number {
  const isActive = account.boosters[kind].some(
    ({ startsAt, endsAt }) => startsAt <= instant && instant < endsAt,
  );
  return isActive ? BOOSTER_PERMILLE : PLAIN_PERMILLE;
}

function grantBundle(
  { book }: World,
  account: Account,
  cause: Cause,
  { beads, stitches, boosters, items }: Bundle,
  now: Date,
): void {
  const { wallet } = account;
  if (beads > 0) book.move(wallet, "beads", cause, beads);
  if (stitches > 0) book.move(wallet, "stitches", cause, stitches);
  for (const item of items) {
    if (account.items.has(item)) book.move(wallet, "stitches", "compensation", ITEM_COMPENSATION);
    account.items.add(item);
  }
  for (const kind of boosters) {
    const known = account.boosters[kind];
    const booster = nextBooster(known.at(-1)?.endsAt, now);
    // Those that are over are never asked for again.
    account.boosters[kind] = [
      ...known.filter(({ endsAt }) => endsAt.getTime() > now.getTime() - DAY_MS),
      booster,
    ];
  }
}

/** Counts XP, and gives the rewards of all levels that they reach. */
function awardXp(world: World, account: Account, xp: number, times: Times): void {
  const before = account.level;
  account.seasonXp += xp;
  account.level = world.rules.levelForXp(account.seasonXp);
  for (let level = before + 1; level <= account.level; level += 1) {
    grantBundle(
      world,
      account,
      "level",
      world.rules.bundleOfLevel(DEFAULT_TRACK.get(level)),
      times.now,
    );
  }
  if (account.level > before) {
    count(world, account, {
      kind: "level",
      level: account.level,
      occurredAt: times.occurredAt,
      recordedAt: times.now,
    });
  }
}

/** Brings the achievements forward, and pays each tier that is reached. */
function count(world: World, account: Account, happening: Happening): void {
  const { values, marks } = account.achievements;
  const progress = {
    valueOf: (id: string, period: string) => values.get(`${id} ${period}`) ?? 0,
    hasMark: (id: string, period: string, mark: string) => marks.has(`${id} ${period} ${mark}`),
  };
  const { occurredAt, recordedAt: now } = happening;
  const advances = advance(progress, world.achievementsAt(occurredAt), happening);
  // Before any reward, because its XP can reach a level, which counts as well.
  for (const { achievementId, periodKey, value, mark } of advances) {
    values.set(`${achievementId} ${periodKey}`, value);
    if (mark !== null) marks.add(`${achievementId} ${periodKey} ${mark}`);
  }
  for (const tier of advances.flatMap(({ tiers }) => tiers)) {
    grantBundle(world, account, "achievement", world.rules.bundleOfTier(tier), now);
    awardXp(world, account, XP_AMOUNTS.achievementTier[tier], { occurredAt, now });
  }
}

export interface PaidSession {
  readonly gameId: string;
  readonly stake: Stake;
  readonly continues: number;
  readonly performance: number;
  readonly chargedAt: Date;
  readonly settledAt: Date;
}

export function payStake({ book }: World, { wallet }: Account, stake: Stake): void {
  book.move(wallet, "beads", "stake", -stake);
}

/** What the next continue costs. */
export const priceOfContinue = ({ rules }: Pick<World, "rules">, stake: Stake): number =>
  rules.spend(stake, 1) - stake;

export function payContinue(world: World, { wallet }: Account, stake: Stake): void {
  world.book.move(wallet, "beads", "continue", -priceOfContinue(world, stake));
}

/** A session that ends without a result returns its price, and is worth nothing. */
export function refundStake({ book }: World, { wallet }: Account, stake: Stake): void {
  book.move(wallet, "beads", "refund", stake);
}

/** Ends a session that was paid before: payout, stitches, XP, and then what other features make of it. */
export function settleSession(world: World, account: Account, session: PaidSession): void {
  const { rules, book } = world;
  const { wallet, multiplier } = account;
  const { gameId, stake, continues, performance, chargedAt, settledAt } = session;
  const times = { occurredAt: chargedAt, now: settledAt };
  const day = toDay(chargedAt);
  const payout = rules.payout(stake, performance);
  if (payout > 0) book.move(wallet, "beads", "payout", payout);

  const spent = rules.spend(stake, continues);
  const loyalty = { multiplier, booster: boosterAt(account, "loyalty", chargedAt) };
  book.move(wallet, "stitches", "spend", rules.stitchesOfSpend(spent, loyalty));
  const isFirstOfDay = account.activeOn !== day;
  account.activeOn = day;
  if (isFirstOfDay) {
    const plain = { multiplier, booster: PLAIN_PERMILLE };
    book.move(wallet, "stitches", "active day", calculateStitches(ACTIVE_DAY_BASE, plain));
  }
  awardXp(world, account, rules.xpOfSpend(spent, boosterAt(account, "xp", chargedAt)), times);
  if (isFirstOfDay) awardXp(world, account, XP_AMOUNTS.activeDay, times);

  account.settledSessions += 1;
  const played = {
    gameSessionId: String(account.settledSessions),
    gameId,
    performance,
    chargedAt,
  };
  advanceQuests(world, account, played, times);
  count(world, account, {
    kind: "session",
    gameId,
    performance,
    occurredAt: chargedAt,
    recordedAt: settledAt,
  });
}

/** The quests of a day follow from the days before. The first look or session of the day creates them. */
function questsOf(account: Account, day: string): Quests {
  if (account.quests?.day === day) return account.quests;
  const from = new Date(Date.parse(day) - HISTORY_DAYS * DAY_MS);
  account.history = [...account.history, ...(account.quests?.sessions ?? [])].filter(
    ({ chargedAt }) => chargedAt >= from,
  );
  const goals = chooseTrio({
    accountId: account.id,
    day,
    history: account.history,
    offered: GAMES,
    enabled: ALL_KINDS,
  });
  account.quests = { day, goals, done: new Set(), sessions: [] };
  return account.quests;
}

function advanceQuests(world: World, account: Account, played: PlayedSession, times: Times): void {
  const { goals, done, sessions } = questsOf(account, toDay(played.chargedAt));
  sessions.push(played);
  for (const goal of goals) {
    if (done.has(goal) || measureProgress(goal, sessions).completedBy === undefined) continue;
    done.add(goal);
    const stitches = world.rules.stitchesOfQuest(goal.difficulty);
    grantBundle(world, account, "quest", { ...NOTHING, stitches }, times.now);
    awardXp(world, account, XP_AMOUNTS.quest, times);
  }
}

const NOTHING: Bundle = { beads: 0, stitches: 0, boosters: [], items: [] };

/** Gives a day of the calendar, once. */
export function claimDay(world: World, account: Account, day: string, now: Date): void {
  if (account.claimed.has(day)) return;
  account.claimed.add(day);
  const { stitches, booster } = world.rules.rewardOfDay(numberOfDay(day));
  const boosters = booster === null ? [] : [booster];
  grantBundle(world, account, "calendar", { ...NOTHING, stitches, boosters }, now);
}

/** Buys a missed day, or says that the stitches are not enough. */
export function buyBackDay(world: World, account: Account, day: string, now: Date): boolean {
  const price = world.rules.priceOfDay(numberOfDay(day));
  if (account.claimed.has(day) || account.wallet.stitches < price) return false;
  world.book.move(account.wallet, "stitches", "buying back", -price);
  claimDay(world, account, day, now);
  return true;
}

/** Fills up a balance that is nearly empty, once a day. */
export function takeRefill({ rules, book }: World, account: Account, now: Date): boolean {
  const { below, upTo } = rules.refill;
  const day = toDay(now);
  if (account.refilledOn === day || account.wallet.beads >= below) return false;
  account.refilledOn = day;
  book.move(account.wallet, "beads", "refill", upTo - account.wallet.beads);
  return true;
}

/** Exchanges as much as possible, but no more than asked for. */
export function exchangeStitches(
  { rules, book }: World,
  account: Account,
  most: number,
  now: Date,
): void {
  const day = toDay(now);
  const before = account.exchanged.day === day ? account.exchanged.stitches : 0;
  const stitches = largestAmount(Math.min(account.wallet.stitches, most), DAILY_LIMIT - before);
  if (stitches === 0) return;
  account.exchanged = { day, stitches: before + stitches };
  book.move(account.wallet, "stitches", "exchange", -stitches);
  book.move(account.wallet, "beads", "exchange", rules.beadsFor(stitches));
}

export function buyItem({ book }: World, account: Account, item: string, price: number): void {
  book.move(account.wallet, "stitches", "shop", -price);
  account.items.add(item);
}

export function payEntry({ book }: World, { wallet }: Account, beads: number): void {
  book.move(wallet, "beads", "entry", -beads);
}

/** Too few took part, so nothing happened. */
export function returnEntry({ book }: World, { wallet }: Account, beads: number): void {
  book.move(wallet, "beads", "entry", beads);
}

interface TournamentEnd {
  readonly paidBeads: number;
  /** Nothing without a valid attempt. */
  readonly place: number | undefined;
  readonly prize: number;
  readonly endsAt: Date;
}

/** What a finalized tournament means for somebody who paid. It counts for the last instant before its end. */
export function finishTournament(
  world: World,
  account: Account,
  { paidBeads, place, prize, endsAt }: TournamentEnd,
): void {
  const { book } = world;
  const { wallet, multiplier } = account;
  const occurredAt = new Date(endsAt.getTime() - 1);
  if (prize > 0) book.move(wallet, "beads", "prize", prize);
  const plain = { multiplier, booster: PLAIN_PERMILLE };
  book.move(wallet, "stitches", "entry", calculateStitches(paidBeads, plain));
  if (place === undefined) return;
  const times = { occurredAt, now: endsAt };
  awardXp(world, account, XP_AMOUNTS.tournamentParticipation, times);
  const placeXp = XP_AMOUNTS.tournamentPlaces[place - 1];
  if (placeXp !== undefined) awardXp(world, account, placeXp, times);
  count(world, account, { kind: "tournament", place, occurredAt, recordedAt: endsAt });
}
