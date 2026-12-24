export const views = ['Today', '3 days', 'Work week', 'Week', 'Dates'] as const
export type View = typeof views[number]
export type Range = { from: string, to: string }

export function localDay(date: Date) {
  return [date.getFullYear().toString().padStart(4, '0'), pad(date.getMonth()+1), pad(date.getDate())].join('-')
}

export const pad = (value: number) => String(value).padStart(2, '0')
export const asDate = (day: string) => new Date(day + 'T12:00:00')
export function shift(day: string, count: number) {
  const date = asDate(day)
  date.setDate(date.getDate() + count)
  return localDay(date)
}

export function daysFor(view: View, selected: string, range: Range) {
  const monday = shift(selected, -((asDate(selected).getDay()+6)%7))
  const start = view === 'Dates' ? range.from : view === 'Today' ? selected :
    view === '3 days' ? shift(selected, -2) : monday
  const count = { Today: 1, '3 days': 3, 'Work week': 5, Week: 7, Dates: 31 }[view]
  return Array.from({length: count}, (_, i) => shift(start, i))
    .filter(day => view !== 'Dates' || day <= range.to)
}

export function ended(day: string, endMinutes: number, now: Date) {
  const end = asDate(day)
  end.setHours(0, endMinutes, 0, 0)
  return end <= now
}

const clock = new Intl.DateTimeFormat(undefined, {hour:'numeric', minute:'2-digit'})
export const timeLabel = (minutes: number) => clock.format(new Date(2026,0,1,0,minutes))
const month = new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'})
export function title(days: string[]) {
  const first = asDate(days[0]), last = asDate(days[days.length-1])
  if (first.getFullYear() !== last.getFullYear()) return month.formatRange(first,last)
  if (first.getMonth() === last.getMonth()) return month.format(first)
  return month.formatRange(first,last)
}
