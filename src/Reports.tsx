import { useRef, useState, type MouseEventHandler } from 'react'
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

type Point = number | null

function Trend({values,previous=false}:{values:Point[],previous?:boolean}) {
  return <svg className={previous?'trend previous':'trend'} aria-hidden="true"
    viewBox={`0 0 ${values.length} 24`} preserveAspectRatio="none">
    {values.map((value,i)=>{
      const next = values[i+1]
      return value!=null && next!=null && <line key={i} x1={i+0.5} y1={24-value}
        x2={i+1.5} y2={24-next} vectorEffect="non-scaling-stroke"/>
    })}
  </svg>
}

function duration(hours:number) {
  return [Math.floor(hours) ? Math.floor(hours)+'h' : '', hours%1 ? '30m' : ''].filter(Boolean).join(' ') || '0h'
}

function DayTooltip({category,day,current,priorDay,previous,today,x}:{
  category:Status, day:string, current:Point, priorDay?:string, previous?:Point, today:string, x:number
}) {
  const delta = current!=null && previous!=null ? current-previous : null
  const percent = delta!=null && previous ? Math.round(delta/previous*1000)/10 : null
  const reading = (date:string,value:Point) => <div>
    <span>{label.format(asDate(date))}</span>
    <b>{value!=null ? duration(value) : date>today ? 'Future day' : 'Unmarked'}</b>
  </div>
  return <div className={'chart-tip day-detail '+category} role="tooltip" id="day-tip"
    style={{left:`clamp(0px, ${x}px - 116px, 100% - 232px)`,top:(current ?? previous ?? 0)>12?'58%':'8%'}}>
    <b>{marks.find(mark=>mark.id===category)?.name}</b>
    {reading(day,current)}
    {previous!==undefined && (priorDay ? reading(priorDay,previous) : <div>No matching date</div>)}
    {delta!=null && <div className="difference">
      <Change id={category} delta={delta}/>
      {percent!=null && delta!==0 && <b>{percent>0?'+':''}{percent}%</b>}
    </div>}
  </div>
}

function DailyPlot({days,daily,today,category,priorDays,priorDaily,showPrevious}:{
  days:string[], daily:Record<string,Hours>, today:string, category:Status|null,
  priorDays:string[], priorDaily:Record<string,Hours>, showPrevious:boolean
}) {
  const [inspected,inspect] = useState<string>()
  const [tip,setTip] = useState<{index:number,x:number}>()
  const dismissTap = useRef(false)
  const plot = useRef<HTMLDivElement>(null)
  function reveal(button:HTMLButtonElement,index:number) {
    const box = button.getBoundingClientRect()
    setTip({index,x:box.left+box.width/2-plot.current!.getBoundingClientRect().left})
  }
  const describe = (day:string) => label.format(asDate(day))+' · '+(day>today ? 'Future day' :
    !hasMarks(daily[day]) ? 'No marked time' :
    marks.filter(({id})=>!category || category===id).map(({id,name})=>name+' '+daily[day][id]+'h').join(' · '))
  // Align by day position. Missing dates and unmarked days break the line.
  const value = (hours?:Hours) => category && hours && hasMarks(hours) ? hours[category] : null
  const points = days.map(day=>value(daily[day]))
  const previous = days.map((_,i)=>value(priorDaily[priorDays[i]]))
  const overlay = category && showPrevious
  return <>
    <div className={'plot '+(category ?? '')} ref={plot}>
      <div className="axis">{Array.from({length:13},(_,n)=><span key={n}>{24-n*2}h</span>)}</div>
      <div className="plot-scroll" tabIndex={0} role="region" aria-label="Hours by day">
        <div className="bars" style={{minWidth:days.length*36}}>
          {overlay && <Trend values={previous} previous/>}
          {category && <Trend values={points}/>}
          {days.map((day,index)=>{
            const date = asDate(day)
            const current = points[index], past = previous[index]
            const active = category ? tip?.index===index : inspected===day
            return <button className="day-group" key={day} aria-label={describe(day)}
              aria-pressed={active} aria-describedby={category && active?'day-tip':undefined}
              onPointerDown={e=>{dismissTap.current = active && e.pointerType==='touch'}}
              onPointerEnter={e=>{if(category && e.pointerType==='mouse') reveal(e.currentTarget,index)}}
              onPointerLeave={e=>{if(e.pointerType==='mouse') setTip(undefined)}}
              onFocus={e=>{if(category && e.currentTarget.matches(':focus-visible')) reveal(e.currentTarget,index)}}
              onBlur={()=>setTip(undefined)}
              onKeyDown={e=>{if(e.key==='Escape') setTip(undefined)}}
              onClick={e=>{
                if(!category) inspect(active ? undefined : day)
                else if(e.detail && dismissTap.current) setTip(undefined)
                else reveal(e.currentTarget,index)
                dismissTap.current = false
              }}>
              {category ? <>
                {current!=null && <>
                  <i className="category-bar" style={{height:current/24*100+'%'}}/>
                  <i className="point" style={{bottom:current/24*100+'%'}}/>
                </>}
                {overlay && past!=null && <i className={past===current ? "prior-point overlap" : "prior-point"} style={{bottom:past/24*100+'%'}}/>}
              </> : marks.map(({id})=><i key={id} className={id} style={{height:daily[day][id]/24*100+'%'}}/>)}
              <span className={day===today?'current':''}>{days.length<=7 ? weekday.format(date) : date.getDate()}</span>
            </button>
          })}
        </div>
      </div>
      {category && tip && <DayTooltip category={category} today={today} x={tip.x}
        day={days[tip.index]} current={points[tip.index]} priorDay={priorDays[tip.index]}
        previous={overlay ? previous[tip.index] : undefined}/>}
    </div>
    {!category && inspected && <div className="day-detail" role="status">{describe(inspected)}</div>}
  </>
}

export function Reports({entries,today,ready,navigate}:{
  entries:Entries, today:string, ready:boolean, navigate:MouseEventHandler<HTMLAnchorElement>
}) {
  const [period,setPeriod] = useState<Period>('Week')
  const [range,setRange] = useState(() => periodRange('Week',today))
  const [category,setCategory] = useState<Status | null>(null)
  const [showPrevious,setShowPrevious] = useState(true)
  const {from,to} = range
  const days = daysFor('Dates',from,range)
  const count = days.filter(day => day<=today).length
  const {totals,daily} = summarize(entries,days)
  const hasData = hasMarks(totals)
  const prior = previousPeriod(period,range,days.length)
  const priorDays = daysFor('Dates',prior.from,prior)
  const {daily:priorDaily,totals:priorTotals} = summarize(entries,priorDays)
  // Cards compare elapsed days only. The chart retains the full prior period.
  const elapsed = to>today ? priorDays.slice(0,count) : priorDays
  const baseline = elapsed===priorDays ? priorTotals : summarize(entries,elapsed).totals
  const compare = hasData && hasMarks(baseline)
  const hasPrevious = priorDays.slice(0,days.length).some(day=>hasMarks(priorDaily[day]))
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
        'Compared with '+label.formatRange(asDate(prior.from),asDate(elapsed[elapsed.length-1])) :
        'No marked time in the previous period to compare.'}</div>}
      <section className="report-panel" aria-label="Daily breakdown">
        <div className="report-heading"><h3>Daily breakdown</h3>
          <div className="legend" role="group" aria-label="Chart category">
            <button aria-pressed={!category} onClick={()=>setCategory(null)}>All</button>
            {marks.map(({id,name})=><button key={id} className={id} aria-pressed={category===id}
              onClick={()=>setCategory(id)}>{name}</button>)}
          </div>
        </div>
        {category && <div className={'trend-controls '+category}>
          <label><input type="checkbox" checked={showPrevious}
            onChange={e=>setShowPrevious(e.target.checked)}/>Compare with previous period</label>
          <div className="trend-key">
            <span>{label.formatRange(asDate(from),asDate(to))}</span>
            {showPrevious && <span>{label.formatRange(asDate(prior.from),asDate(prior.to))}</span>}
          </div>
        </div>}
        {category && showPrevious && !hasPrevious && hasData &&
          <p className="trend-note">No previous marks for the matching dates.</p>}
        {category && showPrevious && hasPrevious && !hasData &&
          <p className="trend-note">Only the previous period has marked time.</p>}
        {!hasData && !(category && showPrevious && hasPrevious) ?
          <p className="empty">No marked time for this period.</p> :
          <DailyPlot key={[from,to,category].join('/')} days={days} daily={daily} category={category}
            today={today} priorDays={priorDays} priorDaily={priorDaily} showPrevious={showPrevious}/>}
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
