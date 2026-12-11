# Mongle Splendor

A 2–4 player base-game implementation with original pastel illustrations and UI.
Play `/splendor-game.html`, also linked from `/arcade.html`.

- Online rooms support humans and AI in any combination, with a human host.
- Private practice supports one human plus 1–3 AI opponents; easy and normal difficulty.
- Practice still uses the game server and requires a network connection. It has no turn limit.
- Online actions have a 120-second timeout. A legal AI action resolves timeout; after 60 seconds disconnected, AI controls the missing seat. Rejoining with the same session restores human control. Explicitly leaving revokes that session.
- First player is randomized; turn numbers show the actual order. This adapts the tabletop youngest-player starting rule.
- Standard 90 development cards, 10 nobles, player-scaled bank, wild gold payments, three reservations, ten-token return choice, noble choice, equal-turn final round and card-count tiebreak are implemented.
- Deck order and opponents' blind reservations are omitted from client messages. AI evaluates public market information and its own holdings only. Bots receive no extra resources.
- Human chat uses text nodes and has no artificial message cooldown. Connection limits and control-message limits still apply.
- No paid functionality or persistent accounts. Server restarts reset rooms.

## Sources and assets

Rules: [Space Cowboys official base-game rulebook](https://cdn.svc.asmodee.net/production-spacecowboys/uploads/2025/10/SCSPL01EN_SPLENDOR_RULES_LIGHT.pdf).
Development-card numeric facts: [Splendor Cards.csv](https://github.com/bouk/splendimax/blob/master/Splendor%20Cards.csv), transcribed as tier, bonus color, points and five-color costs in `frontend/splendor-core.js`. No third-party source code or printed card artwork is used. The illustrations in `splendor-art.png` were generated for this implementation.

## Architecture and checks

`frontend/splendor-core.js` is the shared rules engine and heuristic AI; the server remains authoritative. `game-server/splendor-service.cjs` owns rooms, WebSockets and timers. State revisions prevent stale or duplicate actions. The frontend shares room discovery and result presentation with the existing arcade.

Run from repository root:

```sh
node --test game-server/test/*.test.cjs qa/arcade-results.test.cjs
python qa/splendor-browser-check.py
```

The browser script requires Python Playwright and Chromium (`MAFIA_CHROMIUM` can select its executable). It launches an isolated local server, uses controlled fixtures for rare phases, and covers real browser actions, WebSocket updates, 320/390/844px layouts, refresh, chat escaping, AI counts, online readiness, final results and rematch. Core tests simulate complete 2–4 player games at both difficulties and check card/token conservation after every action.
