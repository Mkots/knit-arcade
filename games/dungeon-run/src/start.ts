import { button, element, heading, pictureOf, setText, toAddress } from "./elements.ts";
import { createJournalPage } from "./journal-page.ts";
import { HERO_COLOURS, type HeroColour } from "./journal.ts";
import type { Part } from "./model.ts";
import { drawBeetle, drawHero, drawMoth } from "./pictures.ts";
import { createProgress } from "./progress.ts";

interface StartActions {
  readonly start: () => void;
  readonly openTutorial: () => void;
  readonly chooseColour: (colour: HeroColour) => void;
}

/** The first screen: what the game is about, the journal, and the wool of the hero. */
export function createStart({ start, openTutorial, chooseColour }: StartActions): Part {
  const title = heading("h1");
  const intro = element("p");
  const hero = pictureOf(drawHero("berry"));
  const run = button(start, { class: "main" });
  const howTo = button(openTutorial);
  const colours = createColours(chooseColour);
  const parts = [colours, createJournalPage(), createProgress()];

  return {
    element: element(
      "section",
      { class: "screen" },
      element("div", { class: "scenery" }, pictureOf(drawMoth()), hero, pictureOf(drawBeetle())),
      title,
      intro,
      element("div", { class: "row" }, run, howTo),
      ...parts.map((part) => part.element),
    ),
    show: (model) => {
      const { texts } = model.language;
      setText(title, texts.title);
      setText(intro, texts.start.intro);
      setText(run, texts.start.run);
      setText(howTo, texts.start.howTo);
      const picture = toAddress(drawHero(model.journal.heroColour));
      if (hero.src !== picture) hero.src = picture;
      for (const part of parts) part.show(model);
    },
  };
}

function createColours(choose: (colour: HeroColour) => void): Part {
  const legend = element("legend");
  const choices = HERO_COLOURS.map((colour) => {
    const input = element("input", { type: "radio", name: "colour", value: colour });
    input.addEventListener("change", () => choose(colour));
    const name = element("span");
    const label = element("label", {}, input, pictureOf(drawHero(colour)), name);
    return { colour, input, name, label };
  });
  return {
    element: element(
      "fieldset",
      { class: "colours" },
      legend,
      ...choices.map(({ label }) => label),
    ),
    show: ({ journal, language: { texts } }) => {
      setText(legend, texts.start.colour);
      for (const { colour, input, name } of choices) {
        setText(name, texts.start.colours[colour]);
        input.checked = journal.heroColour === colour;
      }
    },
  };
}
