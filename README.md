# Finance_Tracker

A personal finance tracker for pounds and rupees. It installs on a phone and laptop like an app, works offline, and can keep both in step through a Google Sheet in your own Drive.

## Run it

```
npm install
npm run dev
```

Then open <http://localhost:5173>. To sync your devices, follow [Connect your Google Drive](docs/google-setup.md).

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests |
| `npm run build` | Checks the types and builds the finished app into `dist` |
| `npm run preview` | Opens the finished build |
| `npm run publish-app` | Builds the app and puts it online with GitHub Pages |

## How it fits together

- `src/lib`: money, months, totals, repeats and CSV. No screens or storage here.
- `src/db.ts`: storage on the device (IndexedDB).
- `src/sync`: Google sign-in and the Sheet. The newest edit of each entry wins.
- `src/pages` and `src/ui`: the screens.

Amounts are stored as whole pence or paise, so totals never drift.
