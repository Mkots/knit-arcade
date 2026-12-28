# Contract: CMS for Programs

What `knit-cms` uses. The requirements are in the [specification](../spec.md). All paths are below `https://cms.knit-arcade.win/api`. The schemas of the answers are in
`packages/contracts/src/cms-api.ts`, and both sides use them.

| | |
|---|---|
| Sender → receiver | `knit-cms`, or another program → CMS |
| Rights | `Authorization: Bearer knitcms_…`, or the cookie of the panel |
| Failures | `{ "errors": [{ "message", "data"? }] }`, the form of Payload |

## Tokens

| Request | Who | Answer |
|---|---|---|
| `POST /access-tokens/issue` with `{ name, days?, permissions }` | Signed in, never with a token | 201 `{ id, name, permissions, expiresAt, token }`. The only answer with the value |
| `GET /access-tokens` | Signed in, never with a token | A page of Payload. Own tokens, and with `administrators.manage` all |
| `POST /access-tokens/:id/revoke` | The same people | 200 `{ id, revokedAt, scheduled }`. `scheduled` counts publications that stay. Repeating it changes nothing |
| `GET /access-tokens/current` | With a token | 200 `{ id, name, administrator: { id, name }, permissions, expiresAt }`. `permissions` are the effective ones. 401 without a valid token, and 503 if it cannot be checked now |

A request with a token only reaches the requests of this page, except `issue`, `revoke` and the list of tokens, and only with the paths as they are written here. Everywhere else it
counts as not signed in, also with a filter or an order that looks into another collection, such as `where[administrator.email]`.

## Kinds

| Request | Answer |
|---|---|
| `GET /document-kinds` | `{ kinds: [{ name, kind, label, title, single, withdrawable, previewable, mayEdit, mayPublish }] }`. `name` is the collection, `title` the field that names a document or `null`, `single` the identifier of the only document or `null` |
| `GET /document-kinds/:name` | The same entry with `schema`, a JSON Schema of the document |

## Documents

`:kind` is the name of a collection, such as `banners`.

| Request | Answer |
|---|---|
| `GET /:kind?depth=0&limit=&page=` | A page of Payload: `docs`, `totalDocs`, `page`, `totalPages` |
| `GET /:kind/:id/draft` | 200 `{ id, version, savedAt, savedBy, document }`. `savedBy` is a name or `null` |
| `POST /:kind/draft` with `{ document }` | 201, the same form |
| `POST /:kind/:id/draft` with `{ version, document }` | 200, the same form. 409 if `version` is not the latest one |
| `POST /:kind/:id/publish`, `…/withdraw` with `{ version }` | 200, the publication |
| `POST /:kind/:id/schedule` with `{ version, publishAt?, withdrawAt? }` | 200 `{ publications, version }` |
| `POST /:kind/:id/cancel` with `{ publication }` | 200 `{ state: "cancelled" }` |
| `POST /:kind/:id/preview` with `{ version }` | 200 with the address of a page |
| `POST /:kind/take-over` | 200 `{ takenOver }` |
| `GET /publications?where[documentId][equals]=…`, `GET /publications/:id` | Publications with `state`, `version`, `operation`, `reasons`, `currentVersion`, `dueAt`, `answeredAt` |

A picture in a `document` is `{ "id": "<picture>" }`. One that was taken over from the platform has no upload, and appears with its `path` as the platform has it. It can be sent back
unchanged. A text of a page is the list of blocks of the kind `page`, with `{ "kind": "picture", "picture": { "id": … } }` for a picture.

A document that does not fit is answered with 400, and `errors[0].data.reasons` has `{ field, code, message }` for each place, with the codes `unknown_field` and `invalid_value`. A conflict has
`errors[0].data.latest` with `{ version, savedAt, savedBy }`.

## Pictures

| Request | Answer |
|---|---|
| `POST /pictures?depth=0`, multipart with `file` and `_payload` | 201 `{ doc }`, whose `publicUrl` is the address for players. `url` needs a sign-in. `_payload` is JSON with `alt` or `decorative`, and `uploadKey` |
| `GET /pictures?where[uploadKey][equals]=…` | The picture of one upload |
| `GET /pictures`, `GET /pictures/:id`, `PATCH /pictures/:id`, `DELETE /pictures/:id` | As in the panel |

`uploadKey` is a UUID that the sender chooses for each upload. It is unique, never changes, and is only there to find a picture whose answer was lost. The answer has it too, and `knit-cms` compares it.
