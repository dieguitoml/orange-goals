# Orange Goals

A private goal tracker for 2027 that runs entirely in the browser and is hosted on GitHub Pages.
Goals are saved on the device (IndexedDB), with JSON export and import as backup. No account needed.
Optionally, the content board, research, and income and expenses can be shared with one other person (Settings → Compartir), through Dexie Cloud.

- `goals_app/`: the data layer. Its API is documented in [goals_app/docs/SERVICE_API.md](goals_app/docs/SERVICE_API.md).
- `frontend/`: the web app (not here yet).

```bash
npm ci               # runtime dependencies, for the frontend's bundler
cd goals_app
npm ci
npm run check        # types and tests
npm run smoke        # creates goals, logs progress and prints a dashboard
```
