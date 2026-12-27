import type { Email } from "../../mailer.ts";
import type { EmailKind } from "./email-queue.ts";

interface EmailText {
  readonly subject: string;
  readonly paragraphs: readonly string[];
  /** The words on the link. Without them, the message has none. */
  readonly action?: string;
  readonly end: string;
}

const TEXTS: Readonly<Record<EmailKind, EmailText>> = {
  confirm: {
    subject: "Confirm your address for Knit Arcade",
    paragraphs: [
      "Welcome to Knit Arcade.",
      "Confirm this address, so that you can get back into your account whenever you forget your password. The link works for 24 hours.",
    ],
    action: "Confirm the address",
    end: "If you did not create an account, ignore this message.",
  },
  reset: {
    subject: "Choose a new password for Knit Arcade",
    paragraphs: [
      "Somebody asked for a new password for your account. The link works for 60 minutes.",
    ],
    action: "Choose a new password",
    end: "If that was not you, ignore this message. Your password stays as it is.",
  },
  change: {
    subject: "Confirm your new address for Knit Arcade",
    paragraphs: [
      "You asked to use this address for your account at Knit Arcade.",
      "It takes effect when you confirm it. The link works for 24 hours.",
    ],
    action: "Use this address",
    end: "If that was not you, ignore this message.",
  },
  change_notice: {
    subject: "Your address at Knit Arcade is about to change",
    paragraphs: ["Somebody asked to use another address for your account."],
    end: "If that was not you, change your password now. That also cancels the change of the address.",
  },
};

/** Writes the message in both forms. Nothing in it comes from a visitor, apart from the recipient. */
export function writeEmail(kind: EmailKind, to: string, link: string | undefined): Email {
  const { subject, paragraphs, action, end } = TEXTS[kind];
  const hasLink = action !== undefined && link !== undefined;
  const text = [...paragraphs, ...(hasLink ? [`${action}: ${link}`] : []), end].join("\n\n");
  const html = [
    ...paragraphs.map((paragraph) => `<p>${paragraph}</p>`),
    ...(hasLink ? [`<p><a href="${link}">${action}</a></p>`] : []),
    `<p>${end}</p>`,
  ].join("\n");
  return { to, subject, text: `${text}\n`, html };
}
