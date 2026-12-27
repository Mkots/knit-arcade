# Contract: Documents for Banners, Promo Tiles and Pages

> **State**: designed, not built.

| | |
|---|---|
| **Sender** | CMS, by the [publications](../../023-content-management/contracts/publications.md) of the feature content-management |
| **Receiver** | Module `content` of the Platform API: `applyDefinition` of the three kinds, and `createPreview` |
| **Version** | 1. Additions keep it, but the receiver has to know a field before the CMS sends it |
| **Rights** | As the publications define them: `content.publish` to publish and withdraw, `content.edit` for a preview |

Transport, proof, order of versions, time limits, retries, the shape of the answer, and the forms *localized text* and *picture* belong to the publications. This page has the content of `document` and the
rules about it. The schemas will be in `packages/contracts/src/content.ts`. An unknown field is refused.

## Kind `banner`

| Field | Type | Rule |
|---|---|---|
| `title`, `text`, `button` | localized text | 1 to 60, 1 to 140, 1 to 24 characters |
| `pictures.phone` | picture and `bytes` | 4:3, width at least 800, at most 300 KB |
| `pictures.desktop` | picture and `bytes` | 3:1, width at least 1920, at most 300 KB. The same `alt` as `pictures.phone`, because a page shows one of both |
| `target` | target | See below |
| `audience` | `guests`, `players` or `everybody` | |
| `levels` | `{ from, to }` or null | Integers, 1 ≤ `from` ≤ `to` ≤ 60. Only with the audience `players` |
| `startsAt`, `endsAt` | instant or null | `startsAt` before `endsAt` if both are there |
| `priority` | integer | 0 to 100, higher first |

`alt` has at most 125 characters for each language, or is null for decoration. 1 KB is 1024 bytes. The ratio may differ by at most 1 percent. `bytes` is the size of the file, which the CMS measures. The Platform API
calls neither the CMS nor the object storage, so it relies on these values.

## Kind `promotion`

As a banner, with these differences: `title` has at most 40 and `text` at most 80 characters, there is no `button`, and `picture` replaces `pictures`: 3:2, width at least 600, at most 100 KB.

## Kind `page`

| Field | Type | Rule |
|---|---|---|
| `slug` | text | `^[a-z0-9]+(-[a-z0-9]+)*$`, 1 to 60 characters. The same in every version after the first acceptance |
| `title`, `description` | localized text | 1 to 60, 1 to 160 characters |
| `blocks` | object with a list for each language | `en` is required. Each list has 1 to 200 blocks and at most 50 000 characters |

The footer looks for the slugs `about`, `help`, `tournament-rules`, `privacy` and `terms`. At most 500 pages can be published.

| Block | Fields |
|---|---|
| `heading` | `level` 2 or 3, `content` |
| `paragraph` | `content` |
| `list` | `ordered`, `items`: 1 to 100 lists of `content` |
| `picture` | `picture` with `bytes`, at most 300 KB |

`content` is a list of 1 to 200 pieces: `{ "text": "…", "bold"?: true, "italic"?: true, "target"?: target, "href"?: "https://…" }`. A piece has at most one of `target` and `href`. `href` is
an absolute address with the scheme `https`, without a user name or password. The CMS turns the text of its editor into this form.

## Target

`{ "kind": "game", "id": "meteor-rush" }`, `{ "kind": "tournament", "id": "<uuid>" }`, `{ "kind": "page", "id": "<uuid>" }` or `{ "kind": "place", "id": "…" }` with one of `games`, `tournaments`, `rewards`,
`shop`, `rankings`, `profile`, `register`. Whether the target is public is decided at each request, and not at the publication.

## Reasons of a refusal

The common codes of the publications, used like this: `not_unique` for a `slug` that another published page has, `not_changeable` for another `slug` than the accepted one, `limit_reached` for page 501. In addition:

| Code | When |
|---|---|
| `invalid_period` | `startsAt` is not before `endsAt` |
| `levels_need_players` | `levels` with another audience than `players` |
| `invalid_picture` | Ratio, width or size, or two different `alt` |
| `content_not_allowed` | A block or piece that is not listed here, or an address that is not `https`. `field` names its place, such as `blocks.en.3.content.0.href` |

## Preview

`POST /internal/v1/content/{kind}/{id}/previews` of the publications calls `createPreview`. The document is checked by the same rules, including the slug. `url` in the answer is `WEB_ORIGIN` and `/preview/{token}`, and
`expiresAt` is 10 minutes after the creation. Repeating the request creates another link and changes nothing else.

## Examples

Accepted, as `document` of a `banner`:

```json
{
  "title": { "en": "Meteor weekend" },
  "text": { "en": "Three days, one sky full of buttons." },
  "button": { "en": "To the tournament" },
  "pictures": {
    "phone": { "path": "public/cms/1b2c-phone.webp", "type": "image/webp", "width": 800, "height": 600, "bytes": 61200, "alt": null },
    "desktop": { "path": "public/cms/1b2c-desktop.webp", "type": "image/webp", "width": 1920, "height": 640, "bytes": 143000, "alt": null }
  },
  "target": { "kind": "tournament", "id": "01986f2e-0d5c-7b1a-9f53-3f1f4d5a7c10" },
  "audience": "players",
  "levels": { "from": 10, "to": 20 },
  "startsAt": "2027-03-05T00:00:00.000Z",
  "endsAt": "2027-03-08T00:00:00.000Z",
  "priority": 50
}
```

Refused, with `"audience": "guests"` and `"endsAt": "2027-03-01T00:00:00.000Z"` in the same document:

```json
[
  { "field": "levels", "code": "levels_need_players", "message": "Only the audience players can have a range of levels" },
  { "field": "endsAt", "code": "invalid_period", "message": "The end must be after the start" }
]
```
