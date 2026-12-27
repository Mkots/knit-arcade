import { type ReactElement, useState } from "react";

import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

export default { title: "Dialog" };

export function Question(): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <main className="flex flex-col items-start gap-4">
      <h1 className="text-2xl font-bold">Dialog</h1>
      <Button onClick={() => setIsOpen(true)}>Unravel</Button>
      <Dialog
        open={isOpen}
        title="Unravel the scarf?"
        closeLabel="Keep it"
        onClose={() => setIsOpen(false)}
      >
        <p>All its stitches are gone afterwards.</p>
      </Dialog>
    </main>
  );
}
