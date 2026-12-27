import { createTicketKeys } from "../src/index.ts";

// Prints the settings for a new pair of keys. The identifier only has to differ from the one before.
const { privateKey, publicKey } = createTicketKeys();
const keyId = new Date().toISOString().slice(0, 10);

console.log(`TICKET_PRIVATE_KEY=${privateKey}
TICKET_KEY_ID=${keyId}
TICKET_PUBLIC_KEYS=${JSON.stringify({ [keyId]: publicKey })}`);
