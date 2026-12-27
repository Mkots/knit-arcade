import type { ReactElement } from "react";

import * as symbols from "./symbols.tsx";

export default { title: "Symbols" };

export function Symbols(): ReactElement {
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Symbols</h1>
      <ul className="flex flex-wrap gap-6">
        {Object.entries(symbols).map(([name, Drawn]) => (
          <li key={name} className="flex items-center gap-2">
            <Drawn />
            <span aria-current="page">
              <Drawn />
            </span>
            {name}
          </li>
        ))}
      </ul>
    </main>
  );
}
