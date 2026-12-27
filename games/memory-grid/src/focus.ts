const COLUMNS = 4;
const LAST = 15;

/** How a key moves the focus from this card, both from 0. Nothing for every other key. */
function findTarget(index: number, key: string): number | undefined {
  const rowStart = index - (index % COLUMNS);
  const rowEnd = rowStart + COLUMNS - 1;
  switch (key) {
    case "ArrowLeft":
      return Math.max(rowStart, index - 1);
    case "ArrowRight":
      return Math.min(rowEnd, index + 1);
    case "ArrowUp":
      return index >= COLUMNS ? index - COLUMNS : index;
    case "ArrowDown":
      return index + COLUMNS <= LAST ? index + COLUMNS : index;
    case "Home":
      return rowStart;
    case "End":
      return rowEnd;
    default:
      return undefined;
  }
}

/** Makes these buttons one stop of the Tab key, in which the arrow keys move the focus. */
// [impl:memory-grid/fr-016#1]
export function shareFocus(grid: HTMLElement, buttons: readonly HTMLButtonElement[]): void {
  const setStop = (stop: number): void => {
    for (const [index, button] of buttons.entries()) button.tabIndex = index === stop ? 0 : -1;
  };
  setStop(0);
  const indexOf = (target: EventTarget | null): number =>
    buttons.findIndex((button) => button === target);

  grid.addEventListener("focusin", ({ target }) => {
    const index = indexOf(target);
    if (index !== -1) setStop(index);
  });
  grid.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = findTarget(indexOf(event.target), event.key);
    if (target === undefined) return;
    // The page must not scroll.
    event.preventDefault();
    buttons[target]?.focus();
  });
}
