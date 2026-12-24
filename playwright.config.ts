import { defineConfig } from '@playwright/test'
export default defineConfig({
  use: {launchOptions:{executablePath:process.env.CHROMIUM_PATH}, baseURL:'http://localhost:5173', locale:'en-US'},
  webServer: {command:'npm run dev', url:'http://localhost:5173', reuseExistingServer:true}
})
