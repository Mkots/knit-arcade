# Contract: Game Manifests

The web application reads the file named by `GAME_MANIFESTS_FILE` on each request for a game:

```json
[
  {
    "id": "sandbox",
    "title": "Game Sandbox",
    "entryUrl": "http://localhost:4100/",
    "protocolVersions": [1],
    "capabilities": ["diagnostics"]
  }
]
```

| Field | Rule |
|---|---|
| `id` | Lower-case letters, digits and hyphens, unique in the file |
| `title` | 1 to 80 characters |
| `entryUrl` | `https:`, or `http:` on `localhost`. No credentials |
| `protocolVersions` | At least one positive integer |
| `capabilities` | The most that the game can be granted. Names that the platform does not know are ignored |

The origin of `entryUrl` must also be listed in `TRUSTED_GAME_ORIGINS`, and must not be the origin of the platform. Otherwise the
platform refuses to load the game.

The web application asks the [catalog](../../005-game-catalog/spec.md) first. An entry of the file only counts for a game that was never published there, and
such a game opens as a demo.
