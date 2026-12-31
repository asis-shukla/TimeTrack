import { asDate, localDay, shift, timeLabel } from './dates'
import { key, mealStep, type Meals } from './db'

export const periods = ['Daily','3 days','Weekly','15 days','Monthly','3 months'] as const
export type Period = typeof periods[number]
export const labels = {
  healthy:'Healthy', mixed:'Mixed', unhealthy:'Unhealthy', unrated:'Unrated',
  none:'No food', blank:'Unlogged', future:'Future'
}
export const foods = ['healthy','mixed','unhealthy','unrated'] as const
export const starts = Array.from({length:1440/mealStep},(_,i)=>i*mealStep)
export const windowLabel = (start:number)=>timeLabel(start)+' – '+timeLabel(start+mealStep)
const date = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'})
export const dateSpan = (days:string[])=>date.formatRange(asDate(days[0]),asDate(days[days.length-1]))

function monthStart(day:string, offset:number) {
  const d = asDate(day)
  d.setMonth(d.getMonth()+offset,1)
  return localDay(d)
}

export function reportDays(period:Period,anchor:string,offset=0) {
  if(period==='Monthly' || period==='3 months') {
    const count = period==='Monthly'?1:3
    const end = monthStart(anchor,1+offset*count)
    const days:string[] = []
    for(let day=monthStart(end,-count);day<end;day=shift(day,1)) days.push(day)
    return days
  }
  const count = {Daily:1,'3 days':3,Weekly:7,'15 days':15}[period]
  const back = period==='Weekly' ? (asDate(anchor).getDay()+6)%7 : count-1
  return Array.from({length:count},(_,i)=>shift(anchor,offset*count-back+i))
}

export function groupDays(days:string[],by:'month'|'week'|'day') {
  const groups:string[][] = []
  for(const day of days) {
    if(!groups.length || by==='day' || (by==='week'?asDate(day).getDay()===1:day.endsWith('-01')))
      groups.push([])
    groups[groups.length-1].push(day)
  }
  return groups
}

export type Slot = {day:string,start:number,kind:keyof typeof labels,text:string}
export function slotsFor(meals:Meals,day:string,cutoff:string,minutes:number):Slot[] {
  return starts.map(start=>{
    const meal = meals.get(key(day,start))
    const future = day>cutoff || (day===cutoff && start>minutes)
    const kind = future?'future':meal?.noFood?'none':meal?.text.trim()?meal.quality??'unrated':'blank'
    return {day,start,kind,text:future?'':meal?.text??''}
  })
}

export function summarizeFood(slots:Slot[]) {
  const counts = {healthy:0,mixed:0,unhealthy:0,unrated:0,none:0,blank:0,future:0}
  for(const slot of slots) counts[slot.kind]++
  const rated = counts.healthy+counts.mixed+counts.unhealthy
  const score = rated ? (100*counts.healthy+50*counts.mixed)/rated : null
  const food = rated+counts.unrated
  const logged = slots.filter(s=>s.kind!=='future' && s.kind!=='blank')
  const eaten = logged.filter(s=>s.kind!=='none')
  return {counts,rated,score,food,logged,first:eaten[0],last:eaten.at(-1)}
}

export function mealReport(meals:Meals,period:Period,anchor:string,now:Date) {
  const today = localDay(now)
  const minutes = now.getHours()*60+now.getMinutes()
  const days = reportDays(period,anchor)
  const daily = days.map(day=>{
    const slots = slotsFor(meals,day,today,minutes)
    return {day,slots,...summarizeFood(slots)}
  })
  const included = daily.filter(d=>d.food || (d.day<today && d.counts.none===starts.length)).length
  const slots = daily.flatMap(d=>d.slots)
  const current = summarizeFood(slots)
  const prior = reportDays(period,anchor,-1)
  const elapsed = days.filter(day=>day<=today)
  const partial = days.includes(today)
  const previousDays = partial || !elapsed.length ? prior.slice(0,elapsed.length) : prior
  const cutoff = partial && elapsed.length<=prior.length ? previousDays.at(-1)! : today
  const previous = summarizeFood(previousDays.flatMap(day=>slotsFor(meals,day,cutoff,minutes)))
  return {days,daily,included,slots,current,previousDays,previous,partial}
}
