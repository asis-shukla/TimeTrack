import { useState, type MouseEventHandler } from 'react'
import { ArrowLeft, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Minus, X } from 'lucide-react'
import { asDate, daysFor, shift, type Range } from './dates'
import type { Entries, Status } from './db'

export const marks = [
  {id:'used', name:'Used', Icon:Check},
  {id:'wasted', name:'Wasted', Icon:X},
  {id:'neutral', name:'Neutral', Icon:Minus}
] as const

type Hours = Record<Status,number>
export function summarize(entries:Entries, days:string[]) {
  const totals:Hours = {used:0,wasted:0,neutral:0}
  const daily = Object.fromEntries(days.map(day => [day,{...totals}]))
  for (const {date,status} of entries.values()) {
    if (status && daily[date]) {
      totals[status] += 0.5
      daily[date][status] += 0.5
    }
  }
  return {totals,daily}
}

export function TimeTotals({totals}:{totals:Hours}) {
  return <section aria-label="Time totals" className="totals">
    {marks.map(({id,name,Icon}) => <div key={id} className={id}>
      <span><Icon size={18} strokeWidth={2.6}/></span>{name}<strong>{totals[id]} <small>h</small></strong>
    </div>)}
  </section>
}

type Period = 'Week' | 'Month' | 'Custom dates'
const label = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'})
const weekday = new Intl.DateTimeFormat(undefined,{weekday:'short'})
function periodRange(period:Period, day:string):Range {
  if (period === 'Month') {
    const from = day.slice(0,7)+'-01'
    return {from,to:shift(shift(from,31).slice(0,7)+'-01',-1)}
  }
  const from = shift(day,-((asDate(day).getDay()+6)%7))
  return {from,to:shift(from,6)}
}

function average(hours:number,count:number) {
  if (!count) return '—'
  const minutes = Math.round(hours*60/count)
  return minutes < 60 ? minutes+'m' : Math.floor(minutes/60)+'h'+(minutes%60 ? ' '+minutes%60+'m' : '')
}

export function Reports({entries,today,ready,navigate}:{
  entries:Entries, today:string, ready:boolean, navigate:MouseEventHandler<HTMLAnchorElement>
}) {
  const [period,setPeriod] = useState<Period>('Week')
  const [range,setRange] = useState(() => periodRange('Week',today))
  const [inspected,inspect] = useState<string>()
  const {from,to} = range
  const days = daysFor('Dates',from,range)
  const count = days.filter(day => day<=today).length
  const {totals,daily} = summarize(entries,days)
  const maximum = Math.max(...days.flatMap(day => Object.values(daily[day])))
  const ceiling = maximum<=2 ? 2 : Math.ceil(maximum/4)*4
  const describe = (day:string) => label.format(asDate(day))+' · '+marks.map(({id,name})=>name+' '+daily[day][id]+'h').join(' · ')
  function move(direction:number) {
    const next = shift(direction<0 ? from : to,direction)
    const offset = direction*days.length
    setRange(period==='Custom dates' ? {from:shift(from,offset),to:shift(to,offset)} : periodRange(period,next))
  }
  return <>
    <a className="back" href="/" onClick={navigate}><ArrowLeft size={16}/>Back to tracker</a>
    <div className="toolbar">
      <h2>Reports</h2>
      <div className="nav">
        <button aria-label="Previous period" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
        <button onClick={()=>setRange(periodRange(period,today))}>Today</button>
        <button aria-label="Next period" onClick={()=>move(1)}><ChevronRight size={18}/></button>
      </div>
      <label className="picker"><CalendarDays size={17}/>
        <select aria-label="Report period" value={period} onChange={e=>{
          const next = e.target.value as Period
          setPeriod(next)
          if (next!=='Custom dates') setRange(periodRange(next,from<=today && today<=to ? today : from))
        }}>
          <option>Week</option><option>Month</option><option>Custom dates</option>
        </select><ChevronDown size={16}/>
      </label>
    </div>
    {period==='Custom dates' ? <div className="dates">
      <label>From <input type="date" value={from} onChange={e=>{
        const day = e.target.value
        if(day) setRange({from:day,to:day>to ? day : to>shift(day,30) ? shift(day,30) : to})
      }}/></label>
      <label>To <input type="date" min={from} max={shift(from,30)} value={to} onChange={e=>{
        if(e.target.validity.valid && e.target.value) setRange({from,to:e.target.value})
      }}/></label>
      <span>Up to 31 days</span>
    </div> : <div className="period-label">{label.formatRange(asDate(from),asDate(to))}</div>}
    {ready && <>
      <TimeTotals totals={totals}/>
      <section className="report-panel" aria-label="Daily breakdown">
        <div className="report-heading"><h3>Daily breakdown</h3>
          <div className="legend">{marks.map(({id,name})=><span key={id} className={id}>{name}</span>)}</div>
        </div>
        {maximum===0 ? <p className="empty">No marked time for this period.</p> :
          <div className="plot">
            <div className="axis">{[4,3,2,1,0].map(n=><span key={n}>{ceiling*n/4}h</span>)}</div>
            <div className="plot-scroll" tabIndex={0} role="region" aria-label="Hours by day">
              <div className="bars" style={{minWidth:days.length*36}}>
                {days.map(day=>{
                  const date = asDate(day)
                  return <button className="day-group" key={day} aria-label={describe(day)}
                    aria-pressed={inspected===day} onClick={()=>inspect(inspected===day ? undefined : day)}>
                    {marks.map(({id})=><i key={id} className={id} style={{height:daily[day][id]/ceiling*100+'%'}}/>)}
                    <span className={day===today?'current':''}>{days.length<=7 ? weekday.format(date) : date.getDate()}</span>
                  </button>
                })}
              </div>
            </div>
          </div>}
        {maximum>0 && inspected && daily[inspected] && <div className="day-detail" role="status">{describe(inspected)}</div>}
      </section>
      <section className="report-panel" aria-label="Daily averages">
        <div className="report-heading"><h3>Daily averages</h3>
          <span>{count ? 'Across '+count+(count===1?' day':' days')+(to>today?' through today':'') : 'No elapsed days'}</span>
        </div>
        <div className="averages">{marks.map(({id,name})=>
          <div key={id} className={id}>{name}<strong>{average(totals[id],count)}</strong></div>)}</div>
      </section>
    </>}
  </>
}
