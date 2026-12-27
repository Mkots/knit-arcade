import type { Currency } from "@knit-arcade/contracts";

import { currencyTexts } from "../../texts/wallet.ts";
import { formatsFor } from "../language/formats.ts";
import type { Language } from "../language/languages.ts";
import { textsIn } from "../language/texts.ts";

/** An amount with the name of its currency, such as "1 bead". */
export function describeAmount(amount: number, currency: Currency, language: Language): string {
  const { bead, beads, stitch, stitches } = textsIn(currencyTexts, language);
  const forms = { beads: { one: bead, other: beads }, stitches: { one: stitch, other: stitches } };
  return formatsFor(language).plural(amount, forms[currency]);
}
