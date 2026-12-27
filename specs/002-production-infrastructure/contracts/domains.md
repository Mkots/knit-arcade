# Contract: Public Names

All names are under `knit-arcade.win` and lead to the server. The proxy ends TLS, and HTTP always leads to HTTPS.

| Name | Answers | May be embedded by |
|---|---|---|
| `knit-arcade.win` | Web application | nobody |
| `www.knit-arcade.win` | Permanent redirect to `knit-arcade.win`, with path and query | |
| `api.knit-arcade.win` | Backend | nobody |
| `play.knit-arcade.win` | Game Server: health, and the WebSocket for pages of `https://knit-arcade.win` | nobody |
| `cms.knit-arcade.win` | Content management, for administrators. Without a route until its first release | nobody |
| `sandbox.knit-arcade.win` | Game sandbox | `https://knit-arcade.win` |
| `memory.knit-arcade.win` | Client of Memory Grid | `https://knit-arcade.win` |
| `meteor.knit-arcade.win` | Client of Meteor Rush | `https://knit-arcade.win` |
| `ui.knit-arcade.win` | Component catalog | nobody |
| `s3.knit-arcade.win` | S3 interface of the object storage, without its console | nobody |
| `errors.knit-arcade.win` | Error tracking | nobody |
| `pier.knit-arcade.win` | Panel of Pier. Pier manages this route itself | |

`dungeon` is reserved for the third game. It has no route and no certificate until the game exists. Until then the
proxy answers them with 404.
