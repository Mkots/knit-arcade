/** What the player can choose in a panel. */
export type Choice = "continue" | "extra_attempt" | "exit" | "play_on" | "another_demo";

export interface PanelContent {
  /** Another name is another panel, which gets the focus if it has buttons. */
  readonly name: string;
  readonly title: string;
  readonly lines: readonly string[];
  /** Why something did not happen, or that it takes a moment. */
  readonly message?: string | undefined;
  readonly buttons: readonly {
    readonly choice: Choice;
    readonly label: string;
    readonly isWaiting?: boolean;
  }[];
  /** Whether the first button gets the focus instead of the title. */
  readonly focusesButton?: boolean;
}

interface Panel {
  readonly element: HTMLElement;
  /** Shows this panel, or none. */
  readonly show: (content: PanelContent | undefined) => void;
}

/** One place above the field for every message and question. */
export function createPanel(choose: (choice: Choice) => void): Panel {
  const element = document.createElement("section");
  const title = document.createElement("h2");
  const lines = document.createElement("div");
  const message = document.createElement("p");
  const buttons = document.createElement("div");
  element.className = "panel";
  element.hidden = true;
  title.id = "panel-title";
  title.tabIndex = -1;
  element.setAttribute("aria-labelledby", title.id);
  message.className = "message";
  buttons.className = "buttons";
  element.append(title, lines, message, buttons);
  let shown: PanelContent | undefined;

  const createButton = (choice: Choice): HTMLButtonElement => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset["choice"] = choice;
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-disabled") !== "true") choose(choice);
    });
    return button;
  };
  const showButtons = (content: PanelContent): void => {
    const existing = [...buttons.querySelectorAll("button")];
    const wanted = content.buttons.map(({ choice, label, isWaiting = false }) => {
      const button =
        existing.find(({ dataset }) => dataset["choice"] === choice) ?? createButton(choice);
      setText(button, label);
      // Unlike `disabled`, this keeps the focus.
      button.setAttribute("aria-disabled", String(isWaiting));
      return button;
    });
    const hadFocus = buttons.contains(document.activeElement);
    for (const button of existing) if (!wanted.includes(button)) button.remove();
    for (const [index, button] of wanted.entries()) {
      // A button that moves loses the focus, so only those move that have to.
      const present = buttons.children[index] ?? null;
      if (present !== button) buttons.insertBefore(button, present);
    }
    if (hadFocus && !buttons.contains(document.activeElement)) title.focus();
  };
  const showLines = (content: PanelContent): void => {
    while (lines.childElementCount > content.lines.length) lines.lastElementChild?.remove();
    for (const [index, line] of content.lines.entries()) {
      setText(lines.children[index] ?? lines.appendChild(document.createElement("p")), line);
    }
  };

  return {
    element,
    show: (content) => {
      const isNew = content?.name !== shown?.name;
      shown = content;
      element.hidden = content === undefined;
      if (content === undefined) return;
      element.dataset["name"] = content.name;
      setText(title, content.title);
      showLines(content);
      setText(message, content.message ?? "");
      message.hidden = content.message === undefined;
      showButtons(content);
      // A visitor who is elsewhere on the page stays there.
      if (!isNew || content.buttons.length === 0 || !document.hasFocus()) return;
      const [first] = buttons.children;
      if (content.focusesButton === true && first instanceof HTMLElement) first.focus();
      else title.focus();
    },
  };
}

/** Leaves a text alone that is the same, so that nothing is announced or laid out again. */
export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
