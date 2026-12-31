import { localDay, pad } from './dates'

export type Status = 'used' | 'wasted' | 'neutral'
export type Entry = { id: string, date: string, start: number, text: string, status?: Status }
export type Entries = Map<string, Entry>
export const mealStep = 120
export type Quality = 'healthy' | 'mixed' | 'unhealthy'
export type Meal = Pick<Entry,'id'|'date'|'start'|'text'> & {quality?:Quality, noFood?:boolean}
export type Meals = Map<string, Meal>
export const key = (day: string, start: number) => day + 'T' + start

export function openLog() {
  return new Promise<{db: IDBDatabase, entries: Entries, meals: Meals}>((resolve,reject) => {
    const request = indexedDB.open('timetrack', 3)
    request.onerror = request.onblocked = reject
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) request.result.createObjectStore('entries', {keyPath:'id'})
      if (event.oldVersion < 2) {
        request.result.createObjectStore('meals', {keyPath:'id'})
      } else if (event.oldVersion === 2) {
        const store = request.transaction!.objectStore('meals')
        const oldMeals = store.getAll()
        oldMeals.onsuccess = () => {
          // Every old three-hour window contains exactly one full two-hour
          // window. Move its record there once, without guessing a meal time
          // or duplicating food/no-food across the other intersecting window.
          for (const meal of oldMeals.result as Meal[]) {
            const start = Math.ceil(meal.start / mealStep) * mealStep
            if (start === meal.start) continue
            store.add({...meal, start, id:key(meal.date,start)})
            store.delete(meal.id)
          }
        }
      }
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      const tx = db.transaction(['entries','meals'])
      const read = tx.objectStore('entries').getAll()
      const meals = tx.objectStore('meals').getAll()
      tx.onabort = reject
      tx.oncomplete = () => resolve({
        db, entries:new Map(read.result.map(entry => [entry.id,entry])),
        meals:new Map(meals.result.map(meal => [meal.id,meal]))
      })
    }
  })
}

export async function save(db: IDBDatabase, name: "entries" | "meals", entries: Entries | Meals, ids: string[]) {
  return new Promise<void>((resolve,reject) => {
    const tx = db.transaction(name,'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = reject
    const store = tx.objectStore(name)
    for (const id of ids) {
      if (entries.has(id)) store.put(entries.get(id))
      else store.delete(id)
    }
  })
}

function sorted<T extends Pick<Entry,'date'|'start'>>(all:Map<string,T>) {
  return [...all.values()].sort((a,b) => a.date.localeCompare(b.date) || a.start - b.start)
}

const startLabel = (start:number) => pad(Math.floor(start/60)) + ':' + pad(start%60)

export function exportLog(all:Entries) {
  download('TimeTrack',sorted(all).map(({date,start,text,status}) => ({
    date,start:startLabel(start),minutes:30,text,status:status ?? null
  })))
}

export function exportMeals(all:Meals) {
  download('MealTrack',sorted(all).map(({date,start,text,quality,noFood}) => ({
    date,start:startLabel(start),minutes:mealStep,text,quality:quality ?? null,noFood:!!noFood
  })))
}

function download(app:string,entries:unknown[]) {
  const blob = new Blob([JSON.stringify({app,entries},null,2)], {type:'application/json'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = app.toLowerCase() + '-' + localDay(new Date()) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
