# Research: Player Identity

Checked on 2026-12-27, on the development machine and in the documentation. Nothing was measured on the production server.

## Accounts of our own

- **Decision**: a module of the Platform API, without a library. Proposed in [ADR-0031](../../.specify/memory/adr/0031-keep-accounts-in-the-platform-api-and-their-sessions-in-a.md).
- **Why**: account, nickname, wallet and starting balance are one transaction (FR-002).
- **Alternatives**: see the record.

## Passwords

- **Decision**: Argon2id from `node:crypto` with 19 456 KiB, 2 passes, parallelism 1, a salt of 16 bytes and a tag of 32 bytes. Stored as
  `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<tag>`, so that the parameters can rise later. A sign-in with older parameters stores a new hash.
- **Why**: these are the minimum values that OWASP recommends for Argon2id (from memory, not looked up again).
- **Checked**: `crypto.argon2` works in Node.js 26.15 with these parameters. Ten runs took 29 ms each on the development machine. 47 104 KiB with 1 pass took 49 ms.
- **Memory**: at most 2 hashes run at once, so 38 MB. Others wait in the process for up to 3 seconds and are then refused as `unavailable`. This also keeps two of the
  four threads of libuv free.
- **Unknown address**: the password is checked against a fixed hash, so that the work is the same.
- **Alternatives**: `scrypt`, which is older and needs more memory for the same strength. Packages for Argon2 with native code, which are not needed any more.

## Common passwords

- **Decision**: a text file in the module with at least 1000 common passwords of 10 or more characters, compared in lower case. It is made once from the lists of SecLists (MIT), with its
  source named in the file.
- **Alternatives**: the service Have I Been Pwned, which would be a dependency on another service during a registration. A meter for strength, which is advice and no rule.

## Sign-in sessions

- **Decision**: 32 random bytes in base64url, stored as SHA-256. A plain hash is enough, because the input cannot be guessed.
- **Writing the last use**: only when it is older than 1 hour, so a page with many requests writes nothing.
- **Checked**: Chromium 160 stores a cookie with `__Host-` and `Secure` from `http://localhost` and returns it, so development and browser tests need no certificate. Other browsers
  were not checked. A developer with Safari may need HTTPS.
- **Alternatives**: signed tokens without a store, which cannot be ended at once.

## Gateway

- **Decision**: a server route `/api/$` of TanStack Start with handlers for each method, which sends the request on with `fetch`.
- **Checked**: the documentation of server routes describes splat routes with `params._splat` and handlers that return a `Response`.
- **A key between web and API**: the limits of FR-020 need the real network address. Without a key, everybody could send `x-client-address` to the public name of the API.
- **Alternatives**: a route of the proxy from `/api` to the API. It cannot turn a cookie into a header or check the origin without another component.

## Origin check

- **Decision**: the exact header `Origin` for all methods except `GET` and `HEAD`. Browsers send it with every such request.
- **Why not only `SameSite=Lax`**: games are on subdomains and therefore belong to the same site, so their requests would carry the cookie.
- **Alternatives**: tokens in forms, which need state and protect against nothing more here.

## Limits

- **Decision**: a sorted set in Valkey for each key, changed by one Lua script: remove what is older than the window, count, add. An attempt is counted before the password is checked, and removed
  again if it was right, so parallel guesses do not pass the limit.
- **Without Valkey**: the same algorithm in a map of the process with at most 10 000 keys, where the oldest goes first. It takes over when a command fails or needs longer than 200 ms.
- **IPv6**: the first 64 bits count, because one visitor has at least so many addresses.
- **Alternatives**: a fixed window with `INCR`, which allows twice the limit around its border. PostgreSQL, which would get a write for each guess.

## Email

- **Decision**: `nodemailer` 11.2 (MIT-0, no dependencies) over SMTP, from a queue in PostgreSQL. Proposed in
  [ADR-0035](../../.specify/memory/adr/0035-send-email-through-smtp-from-a-durable-queue.md). Mailpit 1.35 for development and tests.
- **Time limits**: `connectionTimeout` 10 s, `greetingTimeout` 10 s, `socketTimeout` 20 s. The defaults are 2 minutes, 30 seconds and 10 minutes.
- **Encryption**: `requireTLS` in production. In development the address of Mailpit is `smtp://localhost:1025`.
- **Token when it is sent**: the queue holds the address and the kind, but no link. The token is created and its hash stored just before an attempt. A dump of the database therefore opens
  no account, and the time of a link does not run while the mail server is down. A repeated attempt adds another link, and both work.
- **A request for a reset writes the same row for every address**. Whether an account exists is only looked up when it is sent, so neither answer nor time reveals it.
- **Checked**: versions with `npm view` and Docker Hub, options in the documentation. **Assumed**: every provider that the owner may choose offers SMTP with STARTTLS or TLS.

## Nicknames

- **Decision**: 256 adjectives and 256 nouns with at most 10 letters each, and 0000 to 9999. That is 655 million nicknames. With 100 000 players the chance that a single one is taken is below 0.02 %.
- **Unique**: `insert … on conflict (nickname_key) do nothing`, and another try. A conflict does not break the transaction.
- **Alternatives**: a number that counts up, which reveals how many players there are.

## Forms

- **Decision**: forms with `method="post"` whose button is enabled when the page is ready. Without that, an early click could send the password in the address.
- **Attributes**: `autocomplete="username"`, `current-password` and `new-password`, so that password managers work. Pasting is allowed.
