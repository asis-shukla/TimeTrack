# TimeTrack

Run `npm ci` for a fresh checkout, then `npm run dev`. Open http://localhost:5173 in your usual browser. Vite uses a fixed port so a busy port won't silently move the app to a different storage location.

Click a time slot to type. After the slot ends, select ✓ for Used, × for Wasted or − for Neutral. Select the active mark again to clear it. The totals cover only the visible dates. Each 30-minute slot is edited independently.

To repeat a note and mark, select the copy icon in a filled slot, then select the last slot to include. You can go backward or forward and change dates during selection. For eight hours of sleep, copy from 10 PM through 5:30 AM the next day. Empty slots fill immediately. If any destination has a note or mark, you’ll be asked once before anything is replaced. Unfinished slots receive only the note. Use Cancel or Escape before copying, or Undo before your next edit or reload.

Each populated half-hour has its own record, whether typed or copied. Entries autosave in IndexedDB in the current browser profile and origin. Changing browser, hostname or port gives you separate data. Avoid editing in two tabs at once. Clearing site data deletes the entries. Export JSON downloads every saved date, including dates outside the current view. There is no import feature.

## Build and test

- `npm run build` checks TypeScript and writes the production app to `dist/`.
- `npx playwright install chromium` installs the browser expected by Playwright. Run `npm test` for the desktop and mobile viewport tests. Playwright starts the dev server if needed and uses isolated browser contexts.
- To use an existing browser, set `CHROMIUM_PATH` to its executable. The verified command on this Mac was
  ```sh
  CHROMIUM_PATH="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1181/chrome-mac/headless_shell" npm test
  ```

See [the specification](TimeTrack-specification.md) for the storage format and known limitations. Its status line describes the original handoff.
