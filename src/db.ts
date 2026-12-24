import { localDay, pad } from './dates'

export type Status = 'used' | 'wasted' | 'neutral'
export type Entry = { id: string, date: string, start: number, text: string, status?: Status }
export type Entries = Map<string, Entry>
export const key = (day: string, start: number) => day + 'T' + start

export function openLog() {
  return new Promise<{db: IDBDatabase, entries: Entries}>((resolve,reject) => {
    const request = indexedDB.open('timetrack', 1)
    request.onerror = request.onblocked = reject
    request.onupgradeneeded = () => request.result.createObjectStore('entries', {keyPath:'id'})
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      const tx = db.transaction('entries')
      const read = tx.objectStore('entries').getAll()
      tx.onabort = reject
      tx.oncomplete = () => resolve({db, entries:new Map(read.result.map(entry => [entry.id,entry]))})
    }
  })
}

export async function save(db: IDBDatabase, entries: Entries, ids: string[]) {
  return new Promise<void>((resolve,reject) => {
    const tx = db.transaction('entries','readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = reject
    const store = tx.objectStore('entries')
    for (const id of ids) {
      if (entries.has(id)) store.put(entries.get(id))
      else store.delete(id)
    }
  })
}

export function exportLog(all: Entries) {
  const entries = [...all.values()]
    .sort((a,b) => a.date.localeCompare(b.date) || a.start - b.start)
    .map(({date,start,text,status}) => ({
      date, start: pad(Math.floor(start/60)) + ':' + pad(start%60), minutes:30, text, status:status ?? null
    }))
  const blob = new Blob([JSON.stringify({app:'TimeTrack',entries},null,2)], {type:'application/json'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'timetrack-' + localDay(new Date()) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
