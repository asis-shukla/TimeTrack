# TimeTrack: product and technical specification

**Version:** 1.0.0
**Date:** 24 December 2026
**Status:** Code written. Not yet installed, built or tested.

## 1. Overview

TimeTrack is a single-user web app for logging how time is spent. The user writes a note in a time slot and, once the slot has ended, marks it as used, wasted or neutral.

### 1.1 Goals

- Open straight into the tracking grid.
- Make logging a slot as quick as typing into it.
- Show how much of the visible period was used, wasted or neutral.
- Keep all data in the user's browser, with a JSON export.

### 1.2 Out of scope

- Landing page, signup, login and user accounts
- Server, cloud sync and sharing between devices
- Importing data
- Reminders, categories, tags and charts
- Dark theme

## 2. Screen layout

There is one screen.

```
+------------------------------------------------------------------+
| TimeTrack   [View v] [<] [Today] [>]  [Export JSON]  |
| [Used 0 h] [Wasted 0 h] [Neutral 0 h]                            |
+--------+------------------+------------------+-------------------+
| Time   | Tue, 22 Dec      | Wed, 23 Dec      | Thu, 24 Dec       |
+--------+------------------+------------------+-------------------+
| 6:00   | note      ✓ ✗ –  | note      ✓ ✗ –  | note              |
| 7:00   |                  |                  |                   |
+--------+------------------+------------------+-------------------+
```

In the app, the three mark buttons are stacked vertically at the right of each cell. Date and time formats follow the browser's locale.

## 3. Functional requirements

### 3.1 Views

| ID | View | Days shown | Previous / next moves by |
|----|------|------------|--------------------------|
| V1 | Today | The selected day | 1 day |
| V2 | 3 days | The two days before the selected day, and that day | 3 days |
| V3 | Work week | Monday to Friday of the selected week | 7 days |
| V4 | Week | Monday to Sunday of the selected week | 7 days |
| V5 | Dates | A custom From–To range, up to 31 days | The length of the range |

- **V6:** The default view is Today on windows narrower than 700 px, and 3 days otherwise.
- **V7:** The Dates view starts with the last seven days, including today.
- **V8:** Choosing a From date later than To moves To to match it.
- **V9:** The Today button returns to the current date. In the Dates view it sets From and To to today.

### 3.2 Time grid

- **G1:** The grid covers all 24 hours.
- **G2:** It opens scrolled to 6 AM, and returns there when the slot size changes.
- **G3:** Column headers show the day and date. Today's header is highlighted.
- **G4:** Headers stay visible while scrolling. Wide views scroll sideways.

### 3.3 Slot size

- **S1:** Each day has 48 independently editable 30-minute slots.
- **S2:** Select Copy in a populated slot, then select the last slot to include. The range runs in either direction across dates. Hover or focus previews the range. Cancel or Escape exits selection.
- **S3:** Copy replaces notes and marks in the range. Only notes can be copied to unfinished slots. Ask once before copying if any destination contains a note or mark. Otherwise copy immediately, regardless of duration.
- **S4:** Undo restores the previous entries until dismissed, another edit is made or the page reloads.

### 3.4 Notes and marks

| Mark | Icon | Colour | Meaning |
|------|------|--------|---------|
| Used | ✓ | Green | Time well spent |
| Wasted | ✗ | Red | Time lost |
| Neutral | – | Grey | Sleep, meals, breaks and similar |

- **M1:** Any slot, past or future, accepts a text note.
- **M2:** Mark buttons appear only after the slot has ended.
- **M3:** A slot has at most one mark. Pressing the active mark again clears it.
- **M4:** A note without a mark, or a mark without a note, is allowed.
- **M5:** Past notes and marks can be changed at any time.
- **M6:** The app checks the clock every 30 seconds, so new mark buttons may appear up to 30 seconds late.

### 3.5 Totals

- **T1:** Totals cover the days currently shown.
- **T2:** Each marked half-hour counts as 0.5 h.
- **T3:** Unmarked slots are not counted.

### 3.6 Saving

- **P1:** Every change is saved automatically. There is no Save button.
- **P2:** An entry with no note and no mark is deleted from storage.
- **P3:** The view, selected date and date range are not remembered after a reload.

### 3.7 JSON export

- **E1:** Export JSON downloads all saved entries, not only the visible ones.
- **E2:** The file is named `timetrack-YYYY-MM-DD.json`, using today's date.
- **E3:** Entries are sorted by date and start time, one per half-hour.

```json
{
  "app": "TimeTrack",
  "entries": [
    {
      "date": "2026-12-24",
      "start": "09:00",
      "minutes": 30,
      "text": "Design review",
      "status": "used"
    }
  ]
}
```

`status` is `"used"`, `"wasted"`, `"neutral"` or `null`.

## 4. Data model

| Item | Value |
|------|-------|
| IndexedDB database | `timetrack`, version 1 |
| Object store | `entries` |
| Key path | `id` |

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Date, `T`, then start in minutes from midnight, e.g. `2026-12-24T540` |
| `date` | string | Local date, `YYYY-MM-DD` |
| `start` | number | Minutes from midnight, in steps of 30 |
| `text` | string | The user's note |
| `status` | optional | `used`, `wasted` or `neutral` |

Manual edits and range copies use the same record format. A range copy saves one record per populated half-hour in a single transaction.

## 5. Technical design

**Stack:** React 18.3.1, TypeScript 5.6.3, Vite 5.4.11 and the browser's IndexedDB API, with no storage library.

| File | Responsibility |
|------|----------------|
| `src/main.tsx` | Starts the app |
| `src/App.tsx` | Screen, state, slot behaviour, totals and export |
| `src/db.ts` | Opening, reading and writing IndexedDB |
| `src/dates.ts` | Date ranges, time labels and the slot-ended rule |
| `src/styles.css` | Layout and colours |

All entries are loaded into memory at startup. A change updates the screen first and is then written to IndexedDB.

## 6. Error handling

| Situation | Message shown |
|-----------|---------------|
| Storage cannot be opened or read | "Could not open browser storage. Allow site data, then reload." |
| A change cannot be saved | "Your last change was not saved. Export your data, then reload." |

## 7. Non-functional requirements

- **Privacy:** the app code sends no user data over the network. Data is not encrypted, so anyone using the same browser profile can see it.
- **Accessibility:** marks use icons as well as colour, and controls and notes have accessible names. No formal accessibility audit has been done.
- **Responsiveness:** controls wrap on narrow screens and the grid scrolls.
- **Time zone:** dates and times use the device's local time.

## 8. Known limitations

- Clearing site data deletes all entries. An export cannot be loaded back.
- Data is separate for each browser, profile and site address, including the port.
- Two open tabs do not sync, and one can overwrite the other's changes.
- In the Dates view, a range over 31 days shows only the first 31, although the To field keeps the later date.

## 9. Acceptance tests

| # | Action | Expected result |
|---|--------|-----------------|
| 1 | Open the app | The grid appears with no login, scrolled to 6 AM |
| 2 | Type a note and reload | The note is still there |
| 3 | Look at a future slot | It accepts text and has no mark buttons |
| 4 | Mark an ended slot as used | It turns green and the Used total rises |
| 5 | Press the same mark again | The mark is cleared |
| 6 | Open the grid | Each hour has two 30-minute rows |
| 7 | Edit one half-hour | The adjacent slot stays unchanged |
| 8 | Select each view | The days match section 3.1 |
| 9 | Export JSON | A file downloads containing all entries |

## 10. Possible future enhancements

- Import a JSON export
- Remember view and slot-size preferences
- Sync between open tabs
- Weekly and monthly summaries
