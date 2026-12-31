import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const width of [390,1280]) test('meal tracking and navigation at '+width, async ({page}) => {
  await page.setViewportSize({width,height:844})
  await page.clock.setFixedTime(new Date(2027,0,1,12,0))
  await page.goto('/')
  const menu = page.getByLabel('Open navigation')
  await menu.click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await menu.click()
  await expect(page.getByRole('dialog').getByRole('link')).toHaveText(['Time Track','Meal Track'])
  await page.getByText('Meal Track',{exact:true}).click()
  await expect(page).toHaveURL(/\/meals$/)
  await expect(page.locator('tbody tr')).toHaveCount(12)
  await expect(page.locator('textarea')).toHaveCount(width===390 ? 12 : 36)
  await expect(page.locator('tbody th').first()).toHaveText('12:00 AM – 2:00 AM')
  await expect(page.locator('tbody th').last()).toHaveText('10:00 PM – 12:00 AM')
  const slot = page.locator('[aria-current=time]')
  await expect(page.locator('tbody tr').nth(6).locator('td').last()).toHaveAttribute('aria-current','time')
  await expect(slot).toHaveCSS('background-color','rgb(255, 255, 255)')
  await slot.getByText('No food').click()
  await expect(slot).toHaveCSS('background-color','rgb(237, 240, 245)')
  await slot.locator('textarea').fill('Dal and rice')
  await expect(slot).toHaveCSS('background-color','rgb(255, 255, 255)')
  await slot.getByText('mixed',{exact:true}).click()
  await expect(slot).toHaveCSS('background-color','rgb(255, 243, 205)')
  await slot.getByText('unhealthy',{exact:true}).click()
  await expect(slot).toHaveCSS('background-color','rgb(255, 237, 233)')
  await slot.getByText('unhealthy',{exact:true}).click()
  await expect(slot).toHaveCSS('background-color','rgb(255, 255, 255)')
  await slot.getByText('healthy',{exact:true}).click()
  await expect(slot.getByText('healthy',{exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.getByText('Saved locally')).toHaveCount(1)
  await page.reload()
  await expect(slot.locator('textarea')).toHaveValue('Dal and rice')
  await expect(slot).toHaveCSS('background-color','rgb(229, 246, 237)')
  await expect(slot).toHaveCSS('box-shadow',/rgb\(255, 210, 87\)/)
  await expect(slot.getByText('healthy',{exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.grid').evaluate(el=>el.scrollWidth-el.clientWidth)).resolves.toBe(0)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
  await page.screenshot({path:'test-results/meals-'+width+'.png'})
  await page.locator('tbody tr').first().locator('td').last().getByText('No food').click()
  const download = page.waitForEvent('download')
  await page.getByText('Export JSON').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('mealtrack-2027-01-01.json')
  expect(JSON.parse(await readFile(await file.path(),'utf8'))).toEqual({app:'MealTrack',entries:[
    {date:'2027-01-01',start:'00:00',minutes:120,text:'',quality:null,noFood:true},
    {date:'2027-01-01',start:'12:00',minutes:120,text:'Dal and rice',quality:'healthy',noFood:false}
  ]})
  await page.getByLabel('View').selectOption('Week')
  await page.getByLabel('Previous period').click()
  const grid = page.locator('.grid')
  const left = await grid.evaluate(el=>{el.scrollLeft=200;return el.scrollLeft})
  await menu.click()
  await page.getByRole('link',{name:'Time Track'}).click()
  await expect(page.locator('tbody tr')).toHaveCount(48)
  await page.goBack()
  await expect(page.getByLabel('View')).toHaveValue('Week')
  await expect(slot).toHaveCount(0)
  expect(await grid.evaluate(el=>el.scrollLeft)).toBe(left)
  await page.getByRole('button',{name:'Today',exact:true}).click()
  await slot.locator('textarea').fill('')
  await expect(slot.getByText('No food')).toHaveAttribute('aria-pressed','false')
})

test('upgrades v1 without overwriting a time entry at the same start',async ({page})=>{
  await page.clock.setFixedTime(new Date(2027,0,1,12,0))
  await page.goto('/clock.svg')
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const req = indexedDB.open('timetrack',1)
    req.onupgradeneeded = () => req.result.createObjectStore('entries',{keyPath:'id'})
      .put({id:'2027-01-01T720',date:'2027-01-01',start:720,text:'Work',status:'used'})
    req.onerror = reject
    req.onsuccess = () => {req.result.close();resolve()}
  }))
  await page.goto('/meals')
  await page.locator('[aria-current=time] textarea').fill('Lunch')
  await expect(page.getByText('Saved locally')).toBeVisible()
  await page.goto('/')
  const cell = page.locator('tbody tr').nth(24).locator('td').last()
  await expect(cell.locator('textarea')).toHaveValue('Work')
  await expect(cell.locator('.slot')).toHaveClass(/used/)
  await page.goto('/meals')
  await expect(page.locator('[aria-current=time] textarea')).toHaveValue('Lunch')
})

test('upgrades v2 three-hour meals once, preserving all notes, ratings and no-food records', async ({page}) => {
  await page.clock.setFixedTime(new Date(2027,0,1,12,0))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/clock.svg')
  await page.evaluate(() => new Promise<void>((resolve,reject) => {
    const req = indexedDB.open('timetrack',2)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('entries',{keyPath:'id'})
        .put({id:'2027-01-01T180',date:'2027-01-01',start:180,text:'Work',status:'used'})
      const store = req.result.createObjectStore('meals',{keyPath:'id'})
      const qualities = ['healthy','mixed','unhealthy']
      for (const date of ['2026-12-31','2027-01-01']) {
        for (let i=0;i<8;i++) {
          const start = i*180
          store.put({id:date+'T'+start,date,start,text:i===1?'':'Food '+i,
            ...(i===1 ? {noFood:true} : i===7 ? {} : {quality:qualities[i%3]})})
        }
      }
    }
    req.onerror = reject
    req.onsuccess = () => {req.result.close();resolve()}
  }))
  await page.goto('/meals')
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(12)
  await expect(rows.nth(2).getByText('No food')).toHaveAttribute('aria-pressed','true')
  for (const [index,original] of [0,-1,1,2,-1,3,4,-1,5,6,-1,7].entries()) {
    await expect(rows.nth(index).locator('textarea')).toHaveValue(original < 0 || original===1 ? '' : 'Food '+original)
    if (original<0) await expect(rows.nth(index).getByText('No food')).toHaveAttribute('aria-pressed','false')
  }
  await expect(rows.nth(3).getByText('unhealthy',{exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(rows.nth(5).getByText('healthy',{exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(rows.nth(11).locator('button[aria-pressed=true]')).toHaveCount(0)
  await page.reload()
  const pending = page.waitForEvent('download')
  await page.getByText('Export JSON').click()
  const download = await pending
  const exported = JSON.parse(await readFile(await download.path(),'utf8'))
  expect(exported).toEqual({app:'MealTrack',entries:['2026-12-31','2027-01-01'].flatMap(date =>
    ['00:00','04:00','06:00','10:00','12:00','16:00','18:00','22:00'].map((start,i) => ({
      date,start,minutes:120,text:i===1?'':'Food '+i,
      quality:i===1||i===7?null:['healthy','mixed','unhealthy'][i%3],noFood:i===1
    })))})
  await page.goto('/')
  await expect(page.locator('tbody tr').nth(6).locator('textarea')).toHaveValue('Work')
  await expect(page.locator('tbody tr').nth(6).locator('.slot')).toHaveClass(/used/)
})
