import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Database, Download, Minus, X } from 'lucide-react'
import { asDate, daysFor, ended, localDay, shift, timeLabel, title, views, type View } from './dates'
import { exportLog, key, openLog, save, type Entries, type Entry, type Status } from './db'

const marks = [
  {id:'used', name:'Used', Icon:Check},
  {id:'wasted', name:'Wasted', Icon:X},
  {id:'neutral', name:'Neutral', Icon:Minus}
] as const
const dateLabel = new Intl.DateTimeFormat(undefined, {weekday:'short', month:'short', day:'numeric'})
const recent = (day:string) => ({from:shift(day,-6),to:day})
type Change = (date:string,start:number,length:number,patch:Partial<Pick<Entry,'text'|'status'>>) => void

const Slot = memo(function Slot({date,start,length,entry,finished,split,change}:{
  date:string, start:number, length:number, entry?:Entry, finished:boolean, split:boolean, change: Change
}) {
  const label = dateLabel.format(asDate(date)) + ' ' + timeLabel(start)
  const status = entry?.status
  return <div className={'slot ' + (status ?? '')}>
    {split && <small>{timeLabel(start)}</small>}
    <textarea aria-label={'Note for '+label} placeholder="Add a note…"
      value={entry?.text ?? ''} onChange={e => change(date,start,length,{text:e.target.value})}/>
    {finished && <div className="marks">{marks.map(({id,name,Icon}) =>
      <button key={id} className={id} title={name} aria-label={name+' for '+label}
        aria-pressed={status===id} onClick={() => change(date,start,length,{status:status===id?undefined:id})}>
        <Icon size={15} strokeWidth={2.5}/>
      </button>)}</div>}
  </div>
})

export default function App() {
  const [now,setNow] = useState(() => new Date())
  const today = localDay(now)
  const [view,setView] = useState<View>(() => window.innerWidth < 700 ? 'Today':'3 days')
  const [selected,setSelected] = useState(today)
  const [range,setRange] = useState(() => recent(today))
  const [half,setHalf] = useState(false)
  const [entries,setEntries] = useState<Entries>(new Map())
  const [ready,setReady] = useState(false)
  const [pending,setPending] = useState(0)
  const [error,setError] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const db = useRef<IDBDatabase>()
  const latest = useRef(entries)
  const days = useMemo(() => daysFor(view,selected,range),[view,selected,range])
  const step = half ? 30 : 60

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()),30000)
    openLog().then(result => {
      db.current = result.db
      latest.current = result.entries
      setEntries(result.entries)
      setReady(true)
    }).catch(() => setError('Could not open browser storage. Allow site data, then reload.'))
    return () => { clearInterval(timer); db.current?.close() }
  },[])

  useLayoutEffect(() => {
    const node = grid.current
    if (!node) return
    const rows = node.querySelectorAll('tbody tr')
    node.scrollTop = rows[360/step].getBoundingClientRect().top - rows[0].getBoundingClientRect().top
  },[step,ready])
  useLayoutEffect(() => { if(grid.current) grid.current.scrollLeft = 0 },[days])

  const change = useMemo<Change>(() => (date,start,length,patch) => {
    const next = new Map(latest.current)
    const ids = []
    for(let minute=start;minute<start+length;minute+=30) {
      const id = key(date,minute)
      ids.push(id)
      const entry = {...(next.get(id) ?? {id,date,start:minute,text:''}), ...patch}
      if(entry.text || entry.status) next.set(id,entry)
      else next.delete(id)
    }
    latest.current = next
    setEntries(next)
    setPending(n => n+1)
    save(db.current!,next,ids)
      .catch(() => setError('Your last change was not saved. Export your data, then reload.'))
      .finally(() => setPending(n => n-1))
  },[])

  function move(direction:number) {
    const count = direction * (view==='Work week' ? 7 : days.length)
    if (view==='Dates') setRange({from:shift(days[0],count),to:shift(days[days.length-1],count)})
    else setSelected(shift(selected,count))
  }
  const totals:Record<Status,number> = {used:0,wasted:0,neutral:0}
  const daily = Object.fromEntries(days.map(day => [day,{...totals}]))
  for(const entry of entries.values()) {
    if(entry.status && daily[entry.date]) {
      daily[entry.date][entry.status] += 0.5
      totals[entry.status] += 0.5
    }
  }

  function cell(day:string,start:number) {
    const first = entries.get(key(day,start))
    const second = entries.get(key(day,start+30))
    const split = !half && ((first?.text ?? '') !== (second?.text ?? '') || first?.status !== second?.status)
    return <td key={day}>
      {(split ? [first,second] : [first]).map((entry,i) => {
        const minute = start+i*30
        const length = split ? 30 : step
        return <Slot key={minute} date={day} start={minute} length={length} entry={entry}
          split={split} finished={ended(day,minute+length,now)} change={change}/>
      })}
    </td>
  }

  return <>
    <header><div className="bar">
      <h1><img src="/clock.svg" width="36" height="36" alt=""/>TimeTrack</h1>
      <span className="saving"><Database size={15}/>{error ? 'Storage error' : !ready ? 'Opening…' : pending ? 'Saving…' : 'Saved locally'}</span>
      <button className="export" disabled={!ready} onClick={() => exportLog(entries)}><Download size={16}/>Export JSON</button>
    </div></header>
    <main>
      {error && <p role="alert">{error}</p>}
      <div className="toolbar">
        <h2>{title(days)}</h2>
        <div className="nav">
          <button aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft size={18}/></button>
          <button onClick={() => {setSelected(today); if(view==='Dates') setRange({from:today,to:today})}}>Today</button>
          <button aria-label="Next period" onClick={() => move(1)}><ChevronRight size={18}/></button>
        </div>
        <label className="toggle"><input type="checkbox" checked={half} onChange={e => setHalf(e.target.checked)}/>30 min slots</label>
        <label className="picker"><CalendarDays size={17}/>
          <select aria-label="View" value={view} onChange={e => {
            const next = e.target.value as View
            if(next==='Dates') setRange(recent(today))
            setView(next)
          }}>{views.map(v => <option key={v}>{v}</option>)}</select><ChevronDown size={16}/>
        </label>
      </div>
      {view==='Dates' && <div className="dates">
        <label>From <input type="date" value={range.from} onChange={e => {
          const from = e.target.value
          if(from) setRange({from,to:from>range.to ? from : range.to})
        }}/></label>
        <label>To <input type="date" min={range.from} value={range.to} onChange={e => {
          const to = e.target.value
          if(to>=range.from) setRange({...range,to})
        }}/></label>
        {range.to > days[days.length-1] && <span>Showing the first 31 days</span>}
      </div>}
      <section aria-label="Time totals" className="totals">
        {marks.map(({id,name,Icon}) => <div key={id} className={id}>
          <span><Icon size={18} strokeWidth={2.6}/></span>{name}<strong>{totals[id]} <small>h</small></strong>
        </div>)}
      </section>
      {ready && <div className="grid" role="region" aria-label="Time log" tabIndex={0} ref={grid}>
        <table style={{minWidth: 82 + days.length*178}}>
          <caption className="sr">Time slots for {title(days)}</caption>
          <thead><tr><th scope="col"><div><Clock3 size={15}/>Time</div></th>
            {days.map(day => <th key={day} scope="col" className={day===today?'today':''}>
              <div>{dateLabel.format(asDate(day))}{day===today && <span className="today-badge">Today</span>}</div>
              <div className="daily-totals">
                {marks.map(({id,name}) => <span key={id} className={id} title={name}>
                  {name[0]}<span className="sr">{name.slice(1)}</span> {daily[day][id]}h
                </span>)}
              </div>
            </th>)}
          </tr></thead>
          <tbody>{Array.from({length:1440/step},(_,i) =>
            <tr key={i*step}><th scope="row">{timeLabel(i*step)}</th>{days.map(day => cell(day,i*step))}</tr>)}
          </tbody>
        </table>
      </div>}
    </main>
  </>
}
