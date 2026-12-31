import type { RefObject } from 'react'
import { CircleSlash, Clock3 } from 'lucide-react'
import { asDate, localDay, timeLabel } from './dates'
import { key, mealStep, type Meal, type Meals } from './db'

const dateLabel = new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'})
const windows = Array.from({length:1440/mealStep},(_,i) => {
  const start = i*mealStep
  return {start,from:timeLabel(start),to:timeLabel(start+mealStep)}
})
const qualities = ['healthy','mixed','unhealthy'] as const
type Change = (meal:Meal)=>void

function MealSlot({meal,label,change}:{meal:Meal,label:string,change:Change}) {
  return <div className="meal-slot">
    <textarea rows={1} aria-label={'Food for '+label} placeholder={meal.noFood ? '' : 'Add food…'}
      value={meal.text} onChange={event => change({...meal,text:event.target.value,noFood:false})}/>
    <div className="meal-actions">
      {meal.text ? qualities.map(quality =>
        <button key={quality} className={quality} aria-pressed={meal.quality===quality}
          aria-label={quality+' for '+label}
          onClick={() => change({...meal,quality:meal.quality===quality ? undefined : quality})}>
          {quality}
        </button>) :
        <button aria-label={'No food for '+label} aria-pressed={!!meal.noFood}
          onClick={() => change({...meal,noFood:!meal.noFood})}>
          <CircleSlash size={13}/>No food
        </button>}
    </div>
  </div>
}

export function MealTrack({grid,days,now,meals,change}:{
  grid:RefObject<HTMLDivElement>,days:string[],now:Date,meals:Meals,change:Change
}) {
  const today = localDay(now)
  const minutes = now.getHours()*60+now.getMinutes()
  const dates = days.map(day => ({day,label:dateLabel.format(asDate(day))}))
  return <div ref={grid} className="grid meal-grid" role="region" aria-label="Meal log" tabIndex={0}>
    <table style={{minWidth:days.length===1 ? '100%' : 100+days.length*252}}>
      <thead><tr>
        <th scope="col"><div><Clock3 size={15}/>Time</div></th>
        {dates.map(({day,label}) =>
          <th key={day} scope="col" className={day===today?'today':''}>
            <div>{label}{day===today && <span className="today-badge">Today</span>}</div>
          </th>)}
      </tr></thead>
      <tbody>{windows.map(({start,from,to}) =>
        <tr key={start}>
          <th scope="row">{from} <span>– {to}</span></th>
          {dates.map(({day,label}) => {
            const id = key(day,start)
            const meal = meals.get(id)
            const current = day===today && minutes>=start && minutes<start+mealStep
            return <td key={day} data-slot={id} data-mark={meal?.noFood ? 'no-food' : meal?.quality}
              aria-current={current?'time':undefined}>
              <MealSlot meal={meal ?? {id,date:day,start,text:''}}
                label={label+' '+from+' – '+to} change={change}/>
            </td>
          })}
        </tr>)}</tbody>
    </table>
  </div>
}
