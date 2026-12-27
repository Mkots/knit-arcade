import { bannerDocumentSchema, promotionDocumentSchema } from "@knit-arcade/contracts";
import { z } from "zod";

const KILOBYTE = 1024;
/** How far the sides may be from the ratio. */
const RATIO_TOLERANCE_PERCENT = 1;

interface Broken {
  readonly path: readonly string[];
  readonly code: string;
  readonly message: string;
}

interface RuleOptions {
  readonly path: string[];
  readonly error: string;
  readonly params: { readonly code: string };
  readonly when: () => boolean;
}

/**
 * A rule about some fields of a document. It is checked as soon as these have their form, whatever is wrong with the others, so that
 * no reason hides another one.
 */
const rule = <Part>(
  part: z.ZodType<Part>,
  holds: (value: Part) => boolean,
  { path, code, message }: Broken,
): [check: (document: unknown) => boolean, options: RuleOptions] => [
  (document) => {
    const { success, data } = part.safeParse(document);
    return !success || holds(data);
  },
  { path: [...path], error: message, params: { code }, when: () => true },
];

const period = rule(
  z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() }),
  ({ startsAt, endsAt }) => Date.parse(startsAt) < Date.parse(endsAt),
  { path: ["endsAt"], code: "invalid_period", message: "The end must be after the start" },
);
const range = rule(
  z.object({ levels: z.object({ from: z.number(), to: z.number() }) }),
  ({ levels: { from, to } }) => from <= to,
  { path: ["levels", "to"], code: "out_of_range", message: "Must not be below the first level" },
);
const levelsOfPlayers = rule(
  z.object({ audience: z.string(), levels: z.unknown() }),
  ({ audience, levels }) => audience === "players" || levels === null || levels === undefined,
  {
    path: ["levels"],
    code: "levels_need_players",
    message: "Only the audience players can have a range of levels",
  },
);

interface PictureRule {
  readonly ratio: readonly [width: number, height: number];
  readonly minWidth: number;
  readonly maxKilobytes: number;
}

const readField = (value: unknown, name: string): unknown =>
  z.record(z.string(), z.unknown()).safeParse(value).data?.[name];

/** The size of the file is what the CMS measured. Nobody here can see it. */
const picture = (path: readonly string[], { ratio, minWidth, maxKilobytes }: PictureRule) => {
  const [across, down] = ratio;
  return rule(
    z
      .unknown()
      .transform((document) => path.reduce(readField, document))
      .pipe(z.object({ width: z.number(), height: z.number(), bytes: z.number() })),
    ({ width, height, bytes }) =>
      Math.abs(width * down - height * across) * 100 <= RATIO_TOLERANCE_PERCENT * height * across &&
      width >= minWidth &&
      bytes <= maxKilobytes * KILOBYTE,
    {
      path,
      code: "invalid_picture",
      message: `Must be ${across}:${down}, at least ${minWidth} pixels wide, and have at most ${maxKilobytes} KB`,
    },
  );
};

const textAlternative = z.object({ alt: z.object({ en: z.string() }).nullable() });
const sameAlternative = rule(
  z.object({ pictures: z.object({ phone: textAlternative, desktop: textAlternative }) }),
  ({ pictures: { phone, desktop } }) => phone.alt?.en === desktop.alt?.en,
  {
    path: ["pictures", "desktop", "alt"],
    code: "invalid_picture",
    message: "Must be the same as the one for phones, because a visitor sees one of both",
  },
);

/** Everything that a banner has to follow. */
// [impl:lobby-content/fr-005#1]
export const bannerSchema = bannerDocumentSchema
  .refine(...period)
  .refine(...range)
  .refine(...levelsOfPlayers)
  .refine(...picture(["pictures", "phone"], { ratio: [4, 3], minWidth: 800, maxKilobytes: 300 }))
  .refine(...picture(["pictures", "desktop"], { ratio: [3, 1], minWidth: 1920, maxKilobytes: 300 }))
  .refine(...sameAlternative);

/** Everything that a promo tile has to follow. */
export const promotionSchema = promotionDocumentSchema
  .refine(...period)
  .refine(...range)
  .refine(...levelsOfPlayers)
  .refine(...picture(["picture"], { ratio: [3, 2], minWidth: 600, maxKilobytes: 100 }));
