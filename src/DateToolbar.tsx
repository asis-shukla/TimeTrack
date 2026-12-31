import { useMemo, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { daysFor, shift, title, views, type View } from './dates'

const recent = (day:string) => ({from:shift(day,-6),to:day})

export function usePeriod(today:string) {
  const [view,setView] = useState<View>(() => window.innerWidth < 700 ? 'Today':'3 days')
  const [selected,setSelected] = useState(today)
  const [range,setRange] = useState(() => recent(today))
  const days = useMemo(() => daysFor(view,selected,range),[view,selected,range])
  function move(direction:number) {
    const count = direction * (view==='Work week' ? 7 : days.length)
    if (view==='Dates') setRange({from:shift(days[0],count),to:shift(days[days.length-1],count)})
    else setSelected(shift(selected,count))
  }
  return {today,selected,days,move,view,setView,setSelected,range,setRange}
}

export function DateToolbar({period,children}:{period:ReturnType<typeof usePeriod>, children?:ReactNode}) {
  const {today,days,move,view,setView,setSelected,range,setRange} = period
  return <>
      <div className="toolbar">
        <h2>{title(days)}</h2>
        <div className="nav">
          <button aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft size={18}/></button>
          <button onClick={() => {setSelected(today); if(view==='Dates') setRange({from:today,to:today})}}>Today</button>
          <button aria-label="Next period" onClick={() => move(1)}><ChevronRight size={18}/></button>
        </div>
        <div className="view-links">
        {children}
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
  </>
}
