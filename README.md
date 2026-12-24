# TimeTrack

Run `npm ci` for a fresh checkout, then `npm run dev`. Open http://localhost:5173 in your usual browser. Vite uses a fixed port so a busy port won't silently move the app to a different storage location.

Click a time slot to type. After the slot ends, select ✓ for Used, × for Wasted or − for Neutral. Select the active mark again to clear it. The totals cover only the visible dates. Switch on 30 min slots to edit the halves independently.

Entries autosave in IndexedDB in the current browser profile and origin. Changing browser, hostname or port gives you separate data. Avoid editing in two tabs at once. Clearing site data deletes the entries. Export JSON downloads every saved date, including dates outside the current view. There is no import feature.

## Build and test

- `npm run build` checks TypeScript and writes the production app to `dist/`.
- `npx playwright install chromium` installs the browser expected by Playwright. Run `npm test` for the desktop and mobile viewport tests. Playwright starts the dev server if needed and uses isolated browser contexts.
- To use an existing browser, set `CHROMIUM_PATH` to its executable. The verified command on this Mac was
  ```sh
  CHROMIUM_PATH="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1181/chrome-mac/headless_shell" npm test
  ```

See [the specification](TimeTrack-specification.md) for the storage format and known limitations. Its status line describes the original handoff.
