# Meal Track reports

## First release

Include the weighted Health score, a personal goal, daily food frequency, first and last recorded food windows, a rating breakdown and a day-by-time heatmap. Offer exactly Daily, 3 days, Weekly, 15 days, Monthly and 3 months. Keep custom dates and yearly trends out of Meal Track reports. Existing tracker views and TimeTrack reports stay unchanged.

## Reading the report

1. Open Reports from the Meal Track toolbar at `/meals/reports`. Default to the week containing the selected date, using the last displayed date for a custom tracker range. Direct visits default to this week. Show the exact dates, period selector, previous, next and Today. Back to Meal Track restores the tracker dates and scroll position.
2. Lead with **Health score out of 100**, the number of rated windows out of all food windows, the change in points from the previous period and a Set goal action. Show the average food windows per included day and its day count alongside the score.
3. Show the breakdown by Healthy, Mixed, Unhealthy and Unrated, with No food counted separately. For Daily, lead into a timeline with the first and last recorded food windows highlighted. For longer ranges, plot the score on a fixed 0–100 scale with an optional goal line. Leave gaps where no ratings exist. Show isolated points even when neighboring dates are empty.
4. Use horizontal stacked counts grouped by day or by two-hour window. Keep one consistent count scale per view. Offer exact counts and notes on selection. For 3 months use weekly summaries with explicit date bounds, including partial weeks, then expand a week to inspect individual days.
5. Show the timing heatmap and daily details below the overview. Every date has first and last recorded food windows, count and score available without hover. Show a single window once if it is both first and last. Use a dash if there is no recorded food.

## Calculations

- Classify each local two-hour window once using the existing meals map and mealStep. Explicit No food is separate. Nonblank food counts as rated or unrated. Missing and whitespace-only notes without No food are unlogged. Exclude future windows and include observations in the current window.
- **Health score** = (100 × Healthy + 50 × Mixed + 0 × Unhealthy) / number of rated windows. Pool all rated windows within each period or chart bucket. Avoid averaging daily scores, which would give sparse days disproportionate weight. Show one decimal when needed. Display a dash for no ratings and zero for all Unhealthy. Describe this as a summary of the user's own ratings.
- **Goal** defaults to unset. Allow setting, editing and clearing one target from 0 to 100, saved locally as a preference. Apply the current target as a reference across all ranges. Compare the unrounded score to the target, increasing displayed precision near a boundary if needed. Suppress goal status when no ratings exist.
- **Frequency** counts windows with food, including unrated food. Divide by the number of days with recorded food plus the number of completed days with all 12 windows marked No food. Exclude days with only partial No food records or no entries. Label the denominator and flag today as in progress. If no days qualify, show a dash.
- **Timing** uses the earliest and latest windows containing food in local calendar order. Display ranges such as 8–10 am. Exact meal times, fasting duration and individual meal counts cannot be inferred. Older migrated records have approximate timing.

## Date behavior

| Selector | Date bounds | Trend detail |
| --- | --- | --- |
| Daily | Selected local day | Two-hour timeline |
| 3 days | Selected day and two preceding days | Daily |
| Weekly | Monday through Sunday | Daily |
| 15 days | Selected day and 14 preceding days | Daily |
| Monthly | Selected calendar month | Daily |
| 3 months | Selected calendar month and two preceding calendar months | Weekly with daily drill-down |

Move by one full selected period. Compare against the immediately preceding non-overlapping period. For an in-progress range compare through the same elapsed day position and two-hour window, capped at the end of the prior period. For completed periods compare full periods. Show both date spans and rated counts. Omit score change when either side lacks ratings. Future-only periods have a distinct empty state.

## Heatmap and inspection

Use the same orientation as Meal Track, with 12 time rows and date columns. Keep time and date headers visible. Use the tracker's rating colors with symbols and accessible labels. Visually distinguish unrated food, explicit No food, unlogged and future cells. Keep the summary scoped to the full period when paging the heatmap by week on narrow screens or by month for long ranges. Display the visible dates.

Selecting a heatmap cell opens a detail panel showing the date, time window, rating and food note. Choose Edit in Meal Track to open the matching tracker cell. Restore the report period and selection on return. Support touch, keyboard navigation and screen readers. Provide a text list for daily details.

## Delivery sequence

1. Add meal report period helpers using local calendar arithmetic from src/dates.ts. Its daysFor('Dates') caps results at 31 days, so implement a separate inclusive range iterator for meal reports. Share navigation controls where practical without changing TimeTrack's date limits.
2. Add pure summary functions for window classification, score, frequency, first and last windows, day and week buckets, time buckets and comparisons. Use one source of truth across views. Recompute when records, periods or the current local window change.
3. Wire src/App.tsx and the Meal Track toolbar to the new route. Preserve the drawer, title, JSON export, grid selections, history and scroll behavior. Store the goal separately from meal entries in a namespaced local preference. Handle unavailable storage gracefully. No meal database migration or export format change.
4. Build src/MealReports.tsx and scoped styles in src/styles.css. Implement summary and goal controls, trend, stacked counts, heatmap and details. Document calculations in README.md.
5. Add tests/meal-reports.spec.ts using isolated IndexedDB fixtures and a fixed clock. Run npm run build and npm test, including the existing TimeTrack regression suite.

## Acceptance checks

- With 20 food windows across five days, one blank day and one partially logged No food day, show 4.0 per day across five days. Fully marking the sixth day No food changes the average to 3.33 across six days.
- On December 15, the 3 months view spans October 1 through December 31. Include observations only through the current December 15 window.
- Select a rated heatmap cell and verify the note and rating appear before navigation. Choose Edit in Meal Track, change the rating, then return. Confirm the selected cell and date range are preserved and the score updates.

- Two Healthy, one Mixed, one Unhealthy, one unrated and two No food yield five food windows, four ratings and 62.5/100. Against a prior score of 50 the change is +12.5 points.
- One day with a single Healthy and another with three Unhealthy yield 25/100 across both days. Check zero, missing ratings, goal boundaries, editing, clearing and persistence after reload.
- Verify partial No food days, fully logged No food days, one-window days, missing days and future entries. Recheck as a new window starts.
- Test all six ranges, previous and next navigation, incomplete periods, leap days, year boundaries, daylight saving transitions and migrated data. July–September must cover all 92 days and 1,104 window positions, without truncation or duplicated weekly buckets.
- At 390 and 1280 pixels verify long notes, heatmap paging, keyboard and touch selection, browser back/forward, reload, tracker-specific export and unchanged TimeTrack reports.
