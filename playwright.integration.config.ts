import {defineConfig,devices} from "@playwright/test";
export default defineConfig({
  testDir:"e2e-integration",workers:1,timeout:180_000,expect:{timeout:15_000},
  use:{actionTimeout:15_000,navigationTimeout:20_000,baseURL:"http://127.0.0.1:4175",...devices["Desktop Chrome"], launchOptions:{executablePath:process.env.RM_CHROMIUM_PATH}},
  webServer:{command:"npm run preview -- --outDir homologacao/dist --port 4175 --strictPort",url:"http://127.0.0.1:4175",reuseExistingServer:false},
});
