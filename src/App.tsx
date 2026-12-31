import { DateToolbar, usePeriod } from './DateToolbar'
import { NavigationDrawer } from './NavigationDrawer'
import { MealReports } from './MealReports'
import { MealTrack } from './MealTrack'
import { memo, type MouseEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Utensils, Check, Clock3, Copy, Database, Download, Undo2, X } from 'lucide-react'
import { Reports, TimeTotals, marks, summarize } from './Reports'
import { asDate, ended, localDay, shift, timeLabel, title } from './dates'
import { exportLog, exportMeals, key, openLog, save, type Meals, type Meal, type Entries, type Entry, type Status } from './db'

const step = 30
// Count calendar slots independently of daylight saving changes.
const perDay = 1440/step
const slotNumber = (date:string,start:number) => Date.parse(date+'T00:00:00Z')/86400000*perDay + start/step
const dateLabel = new Intl.DateTimeFormat(undefined, {weekday:'short', month:'short', day:'numeric'})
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

function currentPage() {
  const path = location.pathname.replace(/\/$/,'')
  if(path==='/meals/reports') return 'mealReports'
  if(path==='/meals' && history.state?.mealEdit) return 'mealEdit'
  return path === '/reports' ? 'reports' : path === '/meals' ? 'meals' : 'time'
}

export default function App() {
  const [page,setPage] = useState(currentPage)
  const isMeals = page === 'meals' || page==='mealReports' || page==='mealEdit'
  const edit = page==='mealEdit' ? history.state.mealEdit : null
  function editMeal(day:string,start:number) {
    history.pushState({mealEdit:{day,start}},'', '/meals')
    sync()
    window.scrollTo(0,0)
  }
  const scroll = useRef(new Map<string,{top:number,left:number}>())
  function sync() {
    const node = grid.current
    if (node) scroll.current.set(page,{top:node.scrollTop,left:node.scrollLeft})
    setSource(undefined)
    setPage(currentPage())
  }
  useEffect(() => {
    window.addEventListener('popstate',sync)
    return () => window.removeEventListener('popstate',sync)
  },[page])
  function navigate(event:MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    if (event.currentTarget.pathname === location.pathname) return
    history.pushState(null,'',event.currentTarget.href)
    sync()
    window.scrollTo(0,0)
  }
  const [now,setNow] = useState(() => new Date())
  const today = localDay(now)
  const timePeriod = usePeriod(today)
  const mealPeriod = usePeriod(today)
  const {days} = timePeriod
  const [meals,setMeals] = useState<Meals>(new Map())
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

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()),30000)
    openLog().then(result => {
      db.current = result.db
      latest.current = result.entries
      setMeals(result.meals)
      setEntries(result.entries)
      setReady(true)
    }).catch(() => setError('Could not open browser storage. Allow site data, then reload.'))
    return () => { clearInterval(timer); db.current?.close() }
  },[])

  useLayoutEffect(() => {
    const node = grid.current
    if (!node) return
    if(edit) {
      const input = node.querySelector<HTMLTextAreaElement>(`[data-slot="${key(edit.day,edit.start)}"] textarea`)
      input?.focus({preventScroll:true})
      input?.scrollIntoView({block:'center'})
      return
    }
    const position = scroll.current.get(page)
    const rows = node.querySelectorAll('tbody tr')
    node.scrollTop = position?.top ?? (isMeals ? 0 :
      rows[360/step].getBoundingClientRect().top - rows[0].getBoundingClientRect().top)
    node.scrollLeft = position?.left ?? 0
  },[ready,page])
  useLayoutEffect(() => {
    setTarget(undefined)
    if(grid.current) grid.current.scrollLeft = 0
  },[days,mealPeriod.days])
  useLayoutEffect(() => { if (!source) setTarget(undefined) },[source])

  function commit(next:Entries,ids:string[]) {
    latest.current = next
    setEntries(next)
    persist('entries',next,ids)
  }

  function changeMeal(meal:Meal) {
    const next = new Map(meals)
    if (meal.text || meal.noFood) next.set(meal.id,meal)
    else next.delete(meal.id)
    setMeals(next)
    persist('meals',next,[meal.id])
  }

  function persist(store:'entries'|'meals',next:Entries|Meals,ids:string[]) {
    setPending(n => n+1)
    save(db.current!,store,next,ids)
      .catch(() => setError(`A change in ${store==='meals'?'Meal Track':'Time Track'} was not saved. Export that tracker before reloading.`))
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
      <NavigationDrawer key={page} meals={isMeals} navigate={navigate}/>
      {isMeals ? <h1><Utensils size={26}/>Meal Track</h1> : <h1><img src="/clock.svg" width="36" height="36" alt=""/>TimeTrack</h1>}
      <span className="saving"><Database size={15}/>{error ? 'Storage error' : !ready ? 'Opening…' : pending ? 'Saving…' : 'Saved locally'}</span>
      <button className="export" disabled={!ready} onClick={() => isMeals ? exportMeals(meals) : exportLog(entries)}><Download size={16}/>Export JSON</button>
    </div></header>
    <main>
      {error && <p role="alert">{error}</p>}
      {page==='mealReports' ? ready && <MealReports meals={meals} now={now} navigate={navigate}
        anchor={mealPeriod.view==='Dates'?mealPeriod.days.at(-1)!:mealPeriod.selected} edit={editMeal}/> :
      page === "reports" ? <Reports entries={entries} today={today} ready={ready} navigate={navigate}/> : <>
      {edit ? <button className="back" onClick={()=>history.back()}>Back to reports</button> :
      <DateToolbar period={isMeals ? mealPeriod : timePeriod}>
        <a href={isMeals?"/meals/reports":"/reports"} onClick={navigate}>Reports</a>
      </DateToolbar>}
      {isMeals ? ready && <MealTrack grid={grid} days={edit?[edit.day]:mealPeriod.days} now={now} meals={meals} change={changeMeal}/> : <>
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
      </>}
    </main>
  </>
}
