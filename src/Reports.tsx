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

function Change({id,delta}:{id:Status,delta:number}) {
  const direction = id==='neutral' || !delta ? 'flat' :
    (id==='used') === (delta>0) ? 'better' : 'worse'
  return <small className={'change '+direction}>
    {delta ? <><span className="sr">{delta>0?'Up':'Down'}</span><b aria-hidden="true">{delta>0?'↑':'↓'}</b> {Math.abs(delta)}h</> : 'No change'}
  </small>
}

export function TimeTotals({totals,previous}:{totals:Hours,previous?:Hours}) {
  return <section aria-label="Time totals" className="totals">
    {marks.map(({id,name,Icon}) => <div key={id} className={id}>
      <span className="mark-icon"><Icon size={18} strokeWidth={2.6}/></span>{name}<strong>{totals[id]} <small>h</small></strong>
      {previous && <Change id={id} delta={totals[id]-previous[id]}/>}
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

function previousPeriod(period:Period, range:Range, length:number) {
  return period==='Custom dates'
    ? {from:shift(range.from,-length),to:shift(range.from,-1)}
    : periodRange(period,shift(range.from,-1))
}

const hasMarks = (hours:Hours) => Object.values(hours).some(value=>value>0)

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
  const [category,setCategory] = useState<Status | null>(null)
  const [inspected,inspect] = useState<string>()
  const {from,to} = range
  const days = daysFor('Dates',from,range)
  const count = days.filter(day => day<=today).length
  const {totals,daily} = summarize(entries,days)
  const hasData = hasMarks(totals)
  const prior = previousPeriod(period,range,days.length)
  const priorDays = daysFor('Dates',prior.from,prior)
  if (to>today) priorDays.splice(count)
  const baseline = summarize(entries,priorDays).totals
  const compare = hasData && hasMarks(baseline)
  const describe = (day:string) => label.format(asDate(day))+' · '+(day>today ? 'Future day' :
    !hasMarks(daily[day]) ? 'No marked time' :
    marks.filter(({id})=>!category || category===id).map(({id,name})=>name+' '+daily[day][id]+'h').join(' · '))
  // Break the line across missing days instead of implying a drop to zero.
  const points = days.map(day=>category && hasMarks(daily[day]) ? daily[day][category] : null)
  function move(direction:number) {
    if (direction<0) return setRange(prior)
    const next = shift(to,1)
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
      <TimeTotals totals={totals} previous={compare ? baseline : undefined}/>
      {hasData && <div className="comparison-note">{compare ?
        'Compared with '+label.formatRange(asDate(prior.from),asDate(priorDays[priorDays.length-1])) :
        'No marked time in the previous period to compare.'}</div>}
      <section className="report-panel" aria-label="Daily breakdown">
        <div className="report-heading"><h3>Daily breakdown</h3>
          <div className="legend" role="group" aria-label="Chart category">
            <button aria-pressed={!category} onClick={()=>setCategory(null)}>All</button>
            {marks.map(({id,name})=><button key={id} className={id} aria-pressed={category===id}
              onClick={()=>setCategory(id)}>{name}</button>)}
          </div>
        </div>
        {!hasData ? <p className="empty">No marked time for this period.</p> :
          <div className="plot">
            <div className="axis">{Array.from({length:13},(_,n)=><span key={n}>{24-n*2}h</span>)}</div>
            <div className="plot-scroll" tabIndex={0} role="region" aria-label="Hours by day">
              <div className="bars" style={{minWidth:days.length*36}}>
                {category && <svg className={'trend '+category} aria-hidden="true"
                  viewBox={`0 0 ${days.length} 24`} preserveAspectRatio="none">
                  {points.map((value,i)=>{
                    const next = points[i+1]
                    return value!=null && next!=null && <line key={i} x1={i+0.5} y1={24-value}
                      x2={i+1.5} y2={24-next} vectorEffect="non-scaling-stroke"/>
                  })}
                </svg>}
                {days.map((day,index)=>{
                  const date = asDate(day)
                  return <button className="day-group" key={day} aria-label={describe(day)}
                    aria-pressed={inspected===day} onClick={()=>inspect(inspected===day ? undefined : day)}>
                    {category ? points[index]!=null &&
                      <i className={'point '+category} style={{bottom:daily[day][category]/24*100+'%'}}/> :
                      marks.map(({id})=><i key={id} className={id} style={{height:daily[day][id]/24*100+'%'}}/>)}
                    <span className={day===today?'current':''}>{days.length<=7 ? weekday.format(date) : date.getDate()}</span>
                  </button>
                })}
              </div>
            </div>
          </div>}
        {hasData && inspected && daily[inspected] && <div className="day-detail" role="status">{describe(inspected)}</div>}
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
