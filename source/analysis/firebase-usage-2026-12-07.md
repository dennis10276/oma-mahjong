# Firebase free plan: usage on 7 December 2026

The owner asked whether the new metrics and players still fit the free (Spark) plan. They do.

| | Use | Free limit |
|---|---|---|
| Stored | about 52 MB (`plays/` 5.6 MB, `replays/` about 46 MB, estimated from 145 sampled attempts) | 1 GB |
| Downloads by the apps | roughly 0.15 GB a month (estimate from 245 hours of play in 30 days) | 10 GB a month |
| Connections | 2 per open app, at most 9 players a day lately | 100 |

- `plays/` grew by about 3.2 MB in the last 30 days. The coin and shop events are under 1% of it.
- The dashboard was the one real risk: it streamed all of `plays/`, so every open or reconnect cost 5.6 MB and rising.
- After the change (`site/dash/plays-cache.js`), measured on the real database: first open 5,495 KB, every next open 39 KB
  (44 small requests), and about 7 KB a minute while it stays open and nobody is playing.
- Not checked: Firebase's own meter (console, Realtime Database, Usage), which only the owner can see.
