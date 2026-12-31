import { useLayoutEffect, useRef, useState, useEffect, type MouseEventHandler } from 'react'
import { ArrowLeft, CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { asDate, localDay, timeLabel } from './dates'
import { key, type Meals } from './db'
import { dateSpan, foods, groupDays, labels, mealReport, periods, reportDays, starts, summarizeFood, windowLabel, type Period, type Slot } from './mealSummary'
import './mealReports.css'

const short = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'})
const compact = (days:string[])=>short.formatRange(asDate(days[0]),asDate(days.at(-1)!))
const number = (n:number|null)=>n===null?'—':String(+n.toFixed(1))
const symbols = {healthy:'H',mixed:'M',unhealthy:'U',unrated:'?',none:'∅',blank:'·',future:'–'}
const goalKey = 'mealtrack.goal'
function readGoal() {
  try {
    const raw = localStorage.getItem(goalKey)
    if(raw && +raw>=0 && +raw<=100) return +raw
  } catch { /* Preferences can be unavailable in private browsing. */ }
  return null
}

function Goal({score,goal,change}:{score:number|null,goal:number|null,change:(value:number|null)=>void}) {
  const [editing,setEditing] = useState(false)
  const [error,setError] = useState(false)
  function save(value:number|null) {
    try {
      if(value===null) localStorage.removeItem(goalKey)
      else localStorage.setItem(goalKey,String(value))
      setError(false)
    } catch { setError(true) }
    change(value)
    setEditing(false)
  }
  return <div>
    <b>Personal goal</b>
    {editing ? <form onSubmit={e=>{
      e.preventDefault()
      save(Number(new FormData(e.currentTarget).get('goal')))
    }}>
      <input type="number" name="goal" aria-label="Target score" autoFocus required min="0" max="100" step="0.1" defaultValue={goal??''}/>
      <button>Save</button><button type="button" onClick={()=>setEditing(false)}>Cancel</button>
      {goal!==null && <button type="button" onClick={()=>save(null)}>Clear</button>}
    </form> : <>
      <div className="mr-value">{goal??'—'} <small>{goal!==null && score!==null && (score>=goal?'Goal met':'Below goal')}</small></div>
      <button onClick={()=>setEditing(true)}>{goal===null?'Set goal':'Edit goal'}</button>
    </>}
    {error && <p role="alert">Goal saved for this session only.</p>}
  </div>
}

type Bucket = ReturnType<typeof summarizeFood> & {name:string,days:string[]}
function Trend({rows,goal,select,active}:{rows:Bucket[],goal:number|null,select:(i:number)=>void,active:number}) {
  const n = rows.length
  return <section className="report-panel">
    <div className="report-heading"><h3>Health score trend</h3><span>{n>1 && rows.some(r=>r.days.length>1)?'Weekly':'Daily'}{goal!==null && ' · Goal '+goal}</span></div>
    <div className="mr-trend">
      <div className="mr-scale"><span>100</span><span>50</span><span>0</span></div>
      <div className="mr-scroll">
        <div className="mr-chart" style={{minWidth:n*(rows.some(r=>r.days.length>1)?116:n<=7?38:54)}}>
          <svg aria-hidden="true" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none">
            {goal!==null && <line className="mr-goal" x1={0} x2={n} y1={100-goal} y2={100-goal}/>}
            {rows.map(({score},i)=>{
              const next = rows[i+1]?.score
              return score!==null && next!=null && <line key={i} x1={i+.5} x2={i+1.5} y1={100-score} y2={100-next}/>
            })}
          </svg>
          {rows.map(({score,name},i)=><button key={name} aria-pressed={i===active}
            onClick={()=>select(i)} aria-label={name+', score '+(number(score))}>
            {score!==null && <i style={{bottom:score+'%'}}/>}
            <span className={n<=7?"mr-short":""}>{name}</span>
          </button>)}
        </div>
      </div>
    </div>
    <div className="mr-caption" role="status">{rows[active].name} · {rows[active].score===null?'No ratings':'Score '+number(rows[active].score)} · {rows[active].rated} rated</div>
  </section>
}

function Notes({slots}:{slots:Slot[]}) {
  return <div className="mr-notes">{slots.length ? slots.map(s=>
    <div key={key(s.day,s.start)}>{compact([s.day])} · {windowLabel(s.start)} · <b>{labels[s.kind]}</b> {s.text}</div>
  ):'No entries'}</div>
}

function Breakdown({rows,slots,selected,select}:{rows:Bucket[],slots:Slot[],selected:number,select:(i:number)=>void}) {
  const [time,setTime] = useState(false)
  const [hour,setHour] = useState(-1)
  const data = time ? starts.map(start=>({name:windowLabel(start),days:[],...summarizeFood(slots.filter(s=>s.start===start))})) : rows
  const {counts} = summarizeFood(slots)
  const max = Math.max(1,...data.map(d=>d.food))
  const active = time?hour:selected
  const weekly = rows.some(r=>r.days.length>1)
  return <section className="report-panel">
    <div className="report-heading"><h3>Food windows</h3>
      <div className="legend"><button aria-pressed={!time} onClick={()=>setTime(false)}>{weekly?'By week':'By day'}</button>
        <button aria-pressed={time} onClick={()=>setTime(true)}>By time of day</button></div>
    </div>
    <div className="mr-key">{[...foods,'none' as const].map(k=><span key={k}><i className={'mr-'+k}/>{labels[k]} {counts[k]}</span>)}</div>
    {data.map((row,i)=><div key={row.name}>
      <button className="mr-row" aria-expanded={active===i} onClick={()=>time?setHour(active===i?-1:i):select(active===i?-1:i)}>
        <span>{row.name}</span>
        <span className="mr-stack">{foods.map(k=><i key={k} className={'mr-'+k} style={{width:100*row.counts[k]/max+'%'}}/>)}</span>
        <b>{row.food}</b>
      </button>
      {active===i && <div className="mr-expand">
        {[...foods,'none' as const].map(k=>labels[k]+' '+row.counts[k]).join(' · ')}
        {row.days.length>1 ? row.days.map(day=><details key={day}>
          <summary>{compact([day])} · {summarizeFood(row.logged.filter(s=>s.day===day)).food} with food</summary>
          <Notes slots={row.logged.filter(s=>s.day===day)}/>
        </details>) : <Notes slots={row.logged}/>}
      </div>}
    </div>)}
  </section>
}

type Report = ReturnType<typeof mealReport>
type Edit = (day:string,start:number)=>void
type View = {period:Period,anchor:string,pageDay?:string,slot?:string}
function Heatmap({report,view,update,edit}:{report:Report,view:View,update:(v:View)=>void,edit:Edit}) {
  const [narrow,setNarrow] = useState(()=>window.innerWidth<761)
  useEffect(()=>{
    const resize = ()=>setNarrow(window.innerWidth<761)
    window.addEventListener('resize',resize)
    return ()=>window.removeEventListener('resize',resize)
  },[])
  const {days,daily,slots} = report
  const pages = narrow && days.length>7 ? groupDays(days,'week') : view.period==='3 months'?groupDays(days,'month'):[days]
  const page = Math.max(0,pages.findIndex(p=>p.includes(view.pageDay??view.anchor)))
  const visible = pages[page]
  const entries = daily.filter(d=>visible.includes(d.day))
  const selected = slots.find(s=>key(s.day,s.start)===view.slot)
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    if(view.slot) {
      document.getElementById(view.slot)?.scrollIntoView({block:'nearest',inline:'nearest'})
      dialog.current?.showModal()
    }
  },[view.slot])
  const move = (index:number)=>update({...view,pageDay:pages[index][0]})
  return <>
    <section className="report-panel">
      <div className="report-heading"><h3>{days.length===1?'Daily timeline':'Eating patterns'}</h3>
        {pages.length>1 && <div className="mr-pager">
          <button aria-label="Earlier heatmap dates" disabled={!page} onClick={()=>move(page-1)}><ChevronLeft size={16}/></button>
          {compact(visible)}
          <button aria-label="Later heatmap dates" disabled={page===pages.length-1} onClick={()=>move(page+1)}><ChevronRight size={16}/></button>
        </div>}
      </div>
      <div className="mr-key">{(Object.keys(labels) as Slot['kind'][]).map(k=>
        <span key={k}><i className={'mr-'+k}>{symbols[k]}</i>{labels[k]}</span>)}</div>
      <div className="mr-scroll mr-heat" role="region" aria-label="Meal heatmap" tabIndex={0}>
        <div style={{gridTemplateColumns:`var(--hour) repeat(${visible.length},minmax(var(--cell),1fr))`}}>
          <b>Start</b>{visible.map(day=><b key={day}>{compact([day])}</b>)}
          {starts.map((start,index)=>[
            <span key={start}>{timeLabel(start)}</span>,
            ...entries.map(d=>{
              const s = d.slots[index]
              const id = key(s.day,start)
              return <button key={id} id={id} className={'mr-'+s.kind} disabled={s.kind==='future'}
                aria-pressed={view.slot===id} aria-label={compact([s.day])+' '+windowLabel(start)+' '+labels[s.kind]}
                onClick={()=>update({...view,pageDay:s.day,slot:id})}>
                {days.length===1 ? labels[s.kind]+(d.first===s?' · First':'')+(d.last===s && d.first!==s?' · Last':'') : symbols[s.kind]}
              </button>
            })
          ])}
        </div>
      </div>
      {selected && <dialog ref={dialog} aria-label="Food details" className="mr-detail"
        onClose={()=>update({...view,slot:undefined})}>
        <h3>{dateSpan([selected.day])}</h3>
        {windowLabel(selected.start)} · {labels[selected.kind]}
        <p>{selected.text}</p>
        <div className="mr-pager">
          <button onClick={()=>dialog.current?.close()}>Close</button>
          <button className="export" onClick={()=>edit(selected.day,selected.start)}>Edit in Meal Track</button>
        </div>
      </dialog>}
    </section>
    <section className="report-panel">
      <div className="report-heading"><h3>Daily details</h3><span>{compact(visible)} · First and last recorded food</span></div>
      {entries.map(d=><details key={d.day}>
        <summary>{compact([d.day])} · {d.food} with food · Score {number(d.score)}
          <span>{d.first ? windowLabel(d.first.start)+(d.first!==d.last && d.last?' / '+windowLabel(d.last.start):'') :
            d.counts.none?'No food recorded':d.counts.future===starts.length?'Future':'Unlogged'}</span>
        </summary>
        <Notes slots={d.logged}/>
      </details>)}
    </section>
  </>
}

export function MealReports({meals,now,navigate,anchor,edit}:{
  meals:Meals,now:Date,navigate:MouseEventHandler<HTMLAnchorElement>,anchor:string,edit:Edit
}) {
  const [view,update] = useState<View>(()=>history.state?.mealReport??{period:'Weekly',anchor})
  useLayoutEffect(()=>{history.replaceState({mealReport:view},'')},[view])
  const [goal,setGoal] = useState(readGoal)
  const [selected,select] = useState(-1)
  const {period} = view
  const report = mealReport(meals,period,view.anchor,now)
  const {days,slots,current,previous,previousDays,included,partial} = report
  const {score,rated,food,counts} = current
  const rows = groupDays(days,period==='3 months'?'week':'day').map(group=>({
    name:compact(group),days:group,...summarizeFood(slots.filter(s=>group.includes(s.day)))
  }))
  const active = selected>=0?selected:Math.max(0,rows.map(r=>r.rated>0).lastIndexOf(true))
  const delta = score!==null && previous.score!==null ? score-previous.score : null
  const today = localDay(now)
  function change(period:Period,anchor:string) {
    update({period,anchor})
    select(-1)
  }
  function move(offset:number) {
    change(period,reportDays(period,view.anchor,offset).at(-1)!)
  }
  const future = days[0]>today
  return <div className="mr">
    <a className="back" href="/meals" onClick={navigate}><ArrowLeft size={16}/>Back to Meal Track</a>
    <div className="toolbar">
      <h2>Meal reports</h2>
      <div className="nav">
        <button aria-label="Previous period" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
        <button onClick={()=>change(period,today)}>Today</button>
        <button aria-label="Next period" onClick={()=>move(1)}><ChevronRight size={18}/></button>
      </div>
      <label className="picker"><CalendarDays size={17}/>
        <select aria-label="Report period" value={period} onChange={e=>change(e.target.value as Period,view.anchor)}>
          {periods.map(p=><option key={p}>{p}</option>)}
        </select><ChevronDown size={16}/>
      </label>
    </div>
    <div className="period-label">{dateSpan(days)}{partial && ' · Today in progress'}</div>
    <section className="report-panel mr-summary" aria-label="Meal summary">
      <div><b>Health score</b>
        <div className="mr-value">{score!==null && goal!==null && score<goal && +number(score)>=goal?score.toFixed(3):number(score)} <small>/ 100</small></div>
        {rated} of {food} food windows rated
      </div>
      <Goal score={score} goal={goal} change={setGoal}/>
      <div><b>Food windows per day</b>
        <div className="mr-value">{included?+((food/included).toFixed(2)):'—'}</div>
        Across {included} included {included===1?'day':'days'}
      </div>
    </section>
    <div className="comparison-note">{delta!==null && <b>{delta>0?'+':''}{number(delta)} points · </b>}
      {future?'Future period':previousDays.length>0 && 'Previous period · '+dateSpan(previousDays)+' · '+previous.rated+' rated · Score '+number(previous.score)}</div>
    <details className="mr-help"><summary>How scores and averages work</summary>
      Healthy earns 100, Mixed 50 and Unhealthy 0. The score averages your ratings across all rated windows.
      Each two-hour window with food counts once, including unrated food. The daily average includes days with food
      and completed days with all 12 windows marked No food. Comparisons match elapsed time for periods in progress.
    </details>
    {!rated && <div className="mr-caption">{future?'This period has not started.':food?'Food logged without ratings.':counts.none?'Only No food entries in this period.':'No entries in this period.'}</div>}
    {days.length>1 && rated>0 && <Trend key={days[0]+period} rows={rows} goal={goal} active={active} select={select}/>}
    {days.length>1 && <Breakdown key={days[0]+period} rows={rows} slots={slots} selected={selected} select={select}/>}
    <Heatmap report={report} view={view} update={update} edit={edit}/>
    {days.length===1 && <Breakdown key={days[0]} rows={rows} slots={slots} selected={selected} select={select}/>}
  </div>
}
