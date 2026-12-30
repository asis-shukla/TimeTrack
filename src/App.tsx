import { memo, type MouseEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Copy, Database, Download, Undo2, X } from 'lucide-react'
import { Reports, TimeTotals, marks, summarize } from './Reports'
import { asDate, daysFor, ended, localDay, shift, timeLabel, title, views, type View } from './dates'
import { exportLog, key, openLog, save, type Entries, type Entry, type Status } from './db'

const step = 30
// Count calendar slots independently of daylight saving changes.
const perDay = 1440/step
const slotNumber = (date:string,start:number) => Date.parse(date+'T00:00:00Z')/86400000*perDay + start/step
const dateLabel = new Intl.DateTimeFormat(undefined, {weekday:'short', month:'short', day:'numeric'})
const recent = (day:string) => ({from:shift(day,-6),to:day})
type Change = (date:string,start:number,patch:Partial<Pick<Entry,'text'|'status'>>) => void

function slotEntry(date:string,start:number,text:string,status?:Status):Entry {
  const entry:Entry = {id:key(date,start),date,start,text}
  if (status) entry.status = status
  return entry
}

const Slot = memo(function Slot({date,start,entry,finished,change,selecting,onCopy}:{
  date:string, start:number, entry?:Entry, finished:boolean, change: Change
  selecting:boolean, onCopy:(entry:Entry)=>void
}) {
  const label = dateLabel.format(asDate(date)) + ' ' + timeLabel(start)
  const status = entry?.status
  return <div className={'slot ' + (status ?? '')}>
    <textarea disabled={selecting} aria-label={'Note for '+label} placeholder="Add a note…"
      value={entry?.text ?? ''} onChange={e => change(date,start,{text:e.target.value})}/>
    {entry && !selecting && <button className="copy" title="Copy to range" aria-label={'Copy from '+label}
      onClick={() => onCopy(entry)}><Copy size={16}/></button>}
    {finished && <div className="marks">{marks.map(({id,name,Icon}) =>
      <button disabled={selecting} key={id} className={id} title={name} aria-label={name+' for '+label}
        aria-pressed={status===id} onClick={() => change(date,start,{status:status===id?undefined:id})}>
        <Icon size={15} strokeWidth={2.5}/>
      </button>)}</div>}
  </div>
})

const onReports = () => location.pathname === '/reports' || location.pathname === '/reports/'

export default function App() {
  const [reports,setReports] = useState(onReports)
  const scroll = useRef<{top:number,left:number}>()
  function sync() {
    const node = grid.current
    if (node) scroll.current = {top:node.scrollTop,left:node.scrollLeft}
    setReports(onReports())
  }
  useEffect(() => {
    window.addEventListener('popstate',sync)
    return () => window.removeEventListener('popstate',sync)
  },[])
  function navigate(event:MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    history.pushState(null,'',event.currentTarget.href)
    sync()
    window.scrollTo(0,0)
  }
  const [now,setNow] = useState(() => new Date())
  const today = localDay(now)
  const [view,setView] = useState<View>(() => window.innerWidth < 700 ? 'Today':'3 days')
  const [selected,setSelected] = useState(today)
  const [range,setRange] = useState(() => recent(today))
  const [entries,setEntries] = useState<Entries>(new Map())
  const [source,setSource] = useState<Entry>()
  const [target,setTarget] = useState<number>()
  const [undo,setUndo] = useState<{before:Entries,ids:string[]}>()
  const origin = source && slotNumber(source.date,source.start)
  useEffect(() => {
    if (!source) return
    grid.current?.querySelector<HTMLButtonElement>('.origin .destination')?.focus({preventScroll:true})
    function escape(event:KeyboardEvent) {
      if (event.key==='Escape') setSource(undefined)
    }
    window.addEventListener('keydown',escape)
    return () => window.removeEventListener('keydown',escape)
  },[source])
  const [ready,setReady] = useState(false)
  const [pending,setPending] = useState(0)
  const [error,setError] = useState('')
  const grid = useRef<HTMLDivElement>(null)
  const db = useRef<IDBDatabase>()
  const latest = useRef(entries)
  const days = useMemo(() => daysFor(view,selected,range),[view,selected,range])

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
    node.scrollTop = scroll.current?.top ?? rows[360/step].getBoundingClientRect().top - rows[0].getBoundingClientRect().top
    node.scrollLeft = scroll.current?.left ?? 0
  },[ready,reports])
  useLayoutEffect(() => {
    setTarget(undefined)
    if(grid.current) grid.current.scrollLeft = 0
  },[days])
  useLayoutEffect(() => { if (!source) setTarget(undefined) },[source])

  function commit(next:Entries,ids:string[]) {
    latest.current = next
    setEntries(next)
    setPending(n => n+1)
    save(db.current!,next,ids)
      .catch(() => setError('Your last change was not saved. Export your data, then reload.'))
      .finally(() => setPending(n => n-1))
  }

  const change = useMemo<Change>(() => (date,start,patch) => {
    const next = new Map(latest.current)
    const id = key(date,start)
    const {text='',status} = {...next.get(id), ...patch}
    const entry = slotEntry(date,start,text,status)
    if(entry.text || entry.status) next.set(id,entry)
    else next.delete(id)
    setUndo(undefined)
    commit(next,[id])
  },[])

  function fill(end:number) {
    if (!source || origin===undefined) return
    const count = Math.abs(end-origin)
    const before = latest.current
    const next = new Map(before)
    const ids:string[] = []
    let occupied = 0
    const direction = Math.sign(end-origin)
    const current = new Date()
    for (let i=1;i<=count;i++) {
      const offset = source.start/step + i*direction
      const date = shift(source.date,Math.floor(offset/perDay))
      const start = ((offset%perDay+perDay)%perDay)*step
      const status = ended(date,start+step,current) ? source.status : undefined
      if (!source.text && !status) continue
      const entry = slotEntry(date,start,source.text,status)
      const existing = before.get(entry.id)
      if (existing?.text || existing?.status) occupied++
      next.set(entry.id,entry)
      ids.push(entry.id)
    }
    if (occupied) {
      const slots = occupied===1 ? '1 slot' : `${occupied} slots`
      if (!window.confirm(`Overwrite existing notes or marks in ${slots}?`)) return
    }
    setSource(undefined)
    if (ids.length) {
      setUndo({before,ids})
      commit(next,ids)
    }
  }

  function move(direction:number) {
    const count = direction * (view==='Work week' ? 7 : days.length)
    if (view==='Dates') setRange({from:shift(days[0],count),to:shift(days[days.length-1],count)})
    else setSelected(shift(selected,count))
  }
  const {totals,daily} = useMemo(() => summarize(entries,days),[entries,days])
  function cell(day:string,start:number) {
    const index = slotNumber(day,start)
    const preview = origin!==undefined && target!==undefined &&
      index>=Math.min(origin,target) && index<=Math.max(origin,target)
    const finished = ended(day,start+step,now)
    return <td key={day} className={index===origin?'origin':preview?'preview':''}>
      <Slot date={day} start={start} entry={entries.get(key(day,start))}
        finished={finished} change={change} selecting={!!source} onCopy={setSource}/>
      {source && <button className="destination"
        aria-label={'Copy through '+dateLabel.format(asDate(day))+' '+timeLabel(start)}
        disabled={!source.text && !finished}
        onPointerEnter={() => setTarget(index)} onFocus={() => setTarget(index)}
        onClick={() => fill(index)}/>}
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
      {reports ? <Reports entries={entries} today={today} ready={ready} navigate={navigate}/> : <>
      <div className="toolbar">
        <h2>{title(days)}</h2>
        <div className="nav">
          <button aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft size={18}/></button>
          <button onClick={() => {setSelected(today); if(view==='Dates') setRange({from:today,to:today})}}>Today</button>
          <button aria-label="Next period" onClick={() => move(1)}><ChevronRight size={18}/></button>
        </div>
        <div className="view-links">
        <a href="/reports" onClick={navigate}>Reports</a>
        <label className="picker"><CalendarDays size={17}/>
          <select aria-label="View" value={view} onChange={e => {
            const next = e.target.value as View
            if(next==='Dates') setRange(recent(today))
            setView(next)
          }}>{views.map(v => <option key={v}>{v}</option>)}</select><ChevronDown size={16}/>
        </label>
        </div>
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
      <TimeTotals totals={totals}/>
      {ready && <div className="grid" role="region" aria-label="Time log" tabIndex={0} ref={grid}>
        <table onPointerLeave={() => setTarget(undefined)} style={{minWidth: 82 + days.length*178}}>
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
          <tbody>{Array.from({length:perDay},(_,i) =>
            <tr key={i*step}><th scope="row">{timeLabel(i*step)}</th>{days.map(day => cell(day,i*step))}</tr>)}
          </tbody>
        </table>
      </div>}
      {source ? <div className="copy-bar">
        <span role="status">Copy from {dateLabel.format(asDate(source.date))} {timeLabel(source.start)} · Choose the last slot{target!==undefined && origin!==undefined && ` (${(Math.abs(target-origin)+1)/2} h)`}</span>
        <button onClick={() => setSource(undefined)}><X size={16} aria-hidden="true"/>Cancel</button>
      </div> : undo && <div className="copy-bar">
        <span role="status">Copied to {undo.ids.length} {undo.ids.length===1?'slot':'slots'}</span>
        <button onClick={() => {commit(undo.before,undo.ids); setUndo(undefined)}}><Undo2 size={16} aria-hidden="true"/>Undo</button>
        <button onClick={() => setUndo(undefined)}><Check size={16} aria-hidden="true"/>Done</button>
      </div>}
      </>}
    </main>
  </>
}
