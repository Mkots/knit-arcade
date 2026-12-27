import {
  QUEST_KINDS,
  type QuestDifficulty,
  type QuestKind,
  type QuestTemplateDocument,
} from "@knit-arcade/contracts";

type Text = QuestTemplateDocument["text"];

const TEXTS: Readonly<Record<QuestKind, Text>> = {
  play_sessions: { en: "Finish paid games, {target} in total" },
  total_performance: { en: "Collect a performance of {target} in all games together" },
  reach_performance: { en: "Reach a performance of {target} in {game}" },
  favourite_game: { en: "Play your favourite {game}, {target} times" },
  rare_game: { en: "Give {game} a try, {target} times" },
  different_games: { en: "Finish a paid game in {target} different games" },
};

/** What the platform ships with. Administrators can change it later, so the identifiers never change. */
export const DEFAULT_TEMPLATES: readonly {
  readonly id: string;
  readonly document: QuestTemplateDocument;
}[] = QUEST_KINDS.map((kind, index) => ({
  id: `00000000-0000-7000-8013-${String(index + 1).padStart(12, "0")}`,
  document: { kind, enabled: true, text: TEXTS[kind] },
}));

export const defaultText = (kind: QuestKind): Text => TEXTS[kind];

/** Nobody can change these, because the hard one names no game. */
export const FIRST_STEPS_TEXTS: Readonly<Record<QuestDifficulty, Text>> = {
  easy: TEXTS.play_sessions,
  medium: TEXTS.total_performance,
  hard: { en: "Reach a performance of {target} in one game of your choice" },
};
