import { createTransport } from "nodemailer";

export interface Email {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

/** Hands an email to a mail server, and rejects if that did not accept it. */
export interface Mailer {
  send(email: Email): Promise<void>;
}

export interface MailSettings {
  readonly url: string;
  readonly from: string;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function createMailer({ url, from }: MailSettings): Mailer {
  const { protocol, hostname, port, username, password } = new URL(url);
  const secure = protocol === "smtps:";
  const transport = createTransport({
    host: hostname.replace(/^\[|\]$/g, ""),
    port: port === "" ? (secure ? 465 : 587) : Number(port),
    secure,
    // Without encryption, a network could read the links. Only a server on the same machine may do without.
    requireTLS: !secure && !LOOPBACK.has(hostname),
    ...(username !== "" && {
      auth: { user: decodeURIComponent(username), pass: decodeURIComponent(password) },
    }),
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return {
    send: async (email) => {
      await transport.sendMail({ from, ...email });
    },
  };
}
