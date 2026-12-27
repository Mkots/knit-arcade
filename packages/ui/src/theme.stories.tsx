import type { ReactElement } from "react";

export default { title: "Theme" };

const THEMES = ["light", "dark"] as const;
const SEASONS = ["classic", "spring", "summer", "autumn", "winter"] as const;
// Tailwind only finds complete names of classes.
const TEXTS = {
  ink: "text-ink",
  bark: "text-bark",
  berry: "text-berry",
  "berry-deep": "text-berry-deep",
  moss: "text-moss",
  honey: "text-honey",
  ember: "text-ember",
};

function Samples({ background }: { readonly background: string }): ReactElement {
  return (
    <ul className={`rounded-patch border-seam border p-4 ${background}`}>
      {Object.entries(TEXTS).map(([name, color]) => (
        <li key={name} className={color}>
          {name}
        </li>
      ))}
    </ul>
  );
}

/** Both themes next to each other, whatever the toolbar says. */
export function Colors(): ReactElement {
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Colors</h1>
      {THEMES.map((theme) => (
        <section key={theme} data-theme={theme} className="bg-wool text-ink p-4">
          <h2 className="text-xl font-bold">{theme}</h2>
          <div className="grid grid-cols-2 gap-4">
            <Samples background="bg-wool" />
            <Samples background="bg-linen" />
          </div>
        </section>
      ))}
    </main>
  );
}

export function Seasons(): ReactElement {
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Seasons</h1>
      {THEMES.map((theme) => (
        <section
          key={theme}
          data-theme={theme}
          className="bg-wool text-ink flex flex-wrap gap-4 p-4"
        >
          <h2 className="text-xl font-bold">{theme}</h2>
          {SEASONS.map((season) => (
            <p key={season} data-season={season} className="bg-season-soft rounded-patch p-4">
              A page in <strong className="text-season">{season}</strong>
            </p>
          ))}
        </section>
      ))}
    </main>
  );
}
