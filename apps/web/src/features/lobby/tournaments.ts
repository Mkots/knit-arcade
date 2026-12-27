import { z } from "zod";

// What the lobby reads of the answer of 021. The complete contract comes to packages/contracts with that feature.

const instant = z.iso.datetime();

export const tournamentListSchema = z.object({
  tournaments: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      games: z.array(z.object({ id: z.string(), title: z.string() })),
      startsAt: instant,
      endsAt: instant,
      entryBeads: z.int(),
    }),
  ),
});

export type Tournament = z.infer<typeof tournamentListSchema>["tournaments"][number];

export const MAX_TOURNAMENTS = 4;
export const TOURNAMENT_STATES = ["running", "scheduled"] as const;

/** The running ones by their end, and then the next ones by their start. One whose end has passed is not among them. */
export function chooseTournaments(all: readonly Tournament[], now: number): Tournament[] {
  const by = (field: "startsAt" | "endsAt") => (one: Tournament, other: Tournament) =>
    Date.parse(one[field]) - Date.parse(other[field]);
  const hasStarted = ({ startsAt }: Tournament) => Date.parse(startsAt) <= now;
  const open = all.filter(({ endsAt }) => Date.parse(endsAt) > now);
  return [
    ...open.filter(hasStarted).toSorted(by("endsAt")),
    ...open.filter((one) => !hasStarted(one)).toSorted(by("startsAt")),
  ].slice(0, MAX_TOURNAMENTS);
}
