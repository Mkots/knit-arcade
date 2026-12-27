# Contract: HTTP API of the Shop

**Owner**: shop. **Version**: 1, under `/v1`. **Sender**: the web application on behalf of the browser, through the
[gateway](../../003-player-identity/contracts/gateway.md). **Receiver**: Platform API.

[Shared rules](../../../docs/design/contracts.md#shared-rules) and the [error envelope](../../001-engineering-foundation/contracts/http-api.md) apply. The schemas will be in
`packages/contracts/src/shop.ts`. Every answer is `private, no-store`, and the query parameter `locale` chooses the language, both as in the shared rules. The time limit is 5 seconds.

| Request | Right | Purpose |
|---|---|---|
| `GET /v1/shop?type=avatar` | everybody | Items for sale, with the state of a signed-in player |
| `POST /v1/shop/{itemId}/purchase` | player | Buy an item |
| `GET /v1/inventory` | player | Own collection |

## Item

| Field | Rule |
|---|---|
| `id` | UUID |
| `type` | `avatar`, `frame` or `background` |
| `rarity` | `common`, `rare` or `epic` |
| `name`, `description` | Text in the language of `locale`, English without a translation |
| `picture` | `{ url, width, height, alt }`. `url` is the complete public address: `MEDIA_PUBLIC_URL` with the path of the definition, or the address of the web application with `items/…` for a picture that came with the platform. `alt` is in the language of `locale` |

## Items for sale

`GET /v1/shop`. `type` is optional and filters. `locale` is optional here and for `/v1/inventory`. The newest start of sale comes first, then the name.

| Field | Rule |
|---|---|
| `open` | False while purchases are switched off |
| `stitches` | Balance of the player, or null for a guest |
| `items` | List of an item with `price`, `saleEndsAt` (instant or null), and for a player `owned` and `missing`: the stitches that the balance lacks, 0 if it is enough or the item is owned |

```json
{
  "open": true,
  "stitches": 1700,
  "items": [
    { "id": "0197f2a0-0000-7000-8000-00000000000a", "type": "avatar", "rarity": "common", "name": "Pocket Otter", "description": "Keeps a spare button.",
      "picture": { "url": "https://media.example/public/cms/pocket-otter.webp", "width": 512, "height": 512, "alt": "A knitted otter with a pocket" },
      "price": 1500, "saleEndsAt": "2027-02-01T00:00:00.000Z", "owned": false, "missing": 0 }
  ]
}
```

Errors: 400 `invalid_request` for an unknown type, 503 `unavailable`.

## Purchase

`POST /v1/shop/{itemId}/purchase` with the header `Idempotency-Key` (UUID, one for each confirmation of the player, kept for its repetitions) and the price that the player saw.

```json
{ "price": 1500 }
```

Success: 201. A repetition of it: 200 with the same body and the header `Idempotent-Replay: true`.

```json
{ "itemId": "0197f2a0-0000-7000-8000-00000000000a", "price": 1500, "stitches": 200 }
```

`stitches` is the balance right after the purchase. The rules are checked in the order of this table, and the first broken one is the answer. A repetition of a success is recognized after the first
three.

| Status | Code | `details` | When |
|---|---|---|---|
| 400 | `invalid_request` | | Header missing or no UUID, price missing or no positive integer |
| 401 | `sign_in_required` | | No session |
| 403 | `account_blocked` | | The account is blocked |
| 409 | `idempotency_conflict` | | The key belongs to a purchase of another item or price |
| 503 | `part_closed` | | Purchases are switched off |
| 409 | `item_not_for_sale` | | Unknown, not yet, no longer or never for sale. All look the same |
| 409 | `price_changed` | `{ price }` | The price is another one now |
| 409 | `already_owned` | | The player owns the item |
| 409 | `insufficient_balance` | `{ missing }` | Number of missing stitches |
| 503 | `unavailable` | | The database is not available |

```json
{ "error": { "code": "insufficient_balance", "message": "The balance is too low", "requestId": "…", "details": { "missing": 1 } } }
```

`details` is an optional addition to the error envelope. The browser repeats automatically only after a lost answer or `unavailable`, with the same key. A refused purchase does not use up its key.

## Collection

`GET /v1/inventory` returns `items`: a list of an item with `acquiredAt` (instant, null for the starter set) and `source`: `purchase`, `level` or `starter`. It is ordered by type, then the newest first, and
the starter set last. It contains no price and no identifier of the operation.

Errors: 401 `sign_in_required`, 403 `account_blocked`, 503 `unavailable`.
