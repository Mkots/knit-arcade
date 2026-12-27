import back from "./motifs/back.svg?raw";
import ballOfYarn from "./motifs/ball-of-yarn.svg?raw";
import button from "./motifs/button.svg?raw";
import hat from "./motifs/hat.svg?raw";
import mitten from "./motifs/mitten.svg?raw";
import needle from "./motifs/needle.svg?raw";
import scissors from "./motifs/scissors.svg?raw";
import sheep from "./motifs/sheep.svg?raw";
import thimble from "./motifs/thimble.svg?raw";
import type { Texts } from "./texts/index.ts";

/** By the number of the motif. The texts have a name for each `id`. */
// [impl:memory-grid/fr-018#1]
const motifs = [
  { id: "ballOfYarn", drawing: ballOfYarn },
  { id: "button", drawing: button },
  { id: "needle", drawing: needle },
  { id: "thimble", drawing: thimble },
  { id: "scissors", drawing: scissors },
  { id: "mitten", drawing: mitten },
  { id: "hat", drawing: hat },
  { id: "sheep", drawing: sheep },
] as const;

/** A drawing inside of the page, so that its colors come from the theme. Its name belongs to the card. */
function draw(source: string): Element {
  const drawing = document.importNode(
    new DOMParser().parseFromString(source, "image/svg+xml").documentElement,
    true,
  );
  drawing.setAttribute("aria-hidden", "true");
  return drawing;
}

export const drawBack = (): Element => draw(back);

export const drawMotif = (motif: number): Element => draw(find(motif).drawing);

export const nameMotif = (motif: number, texts: Texts): string => texts.motifs[find(motif).id];

function find(motif: number): (typeof motifs)[number] {
  const found = motifs[motif];
  if (found === undefined) throw new RangeError(`There is no motif ${motif}`);
  return found;
}
