import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'./tests/e2e',
 timeout:45000,
 expect:{timeout:10000},
 workers:1,
 retries:0,
 reporter:'list',
 use:{...devices['Desktop Chrome'],baseURL:'http://127.0.0.1:5173',trace:'off',screenshot:'off'},
 webServer:[
  {command:'npm run dev:api',url:'http://127.0.0.1:4000/api/v1/ready',reuseExistingServer:true,timeout:90000},
  {command:'npm run dev -w @bnb/web -- --host 127.0.0.1 --port 5173',url:'http://127.0.0.1:5173',reuseExistingServer:true,timeout:90000}
 ]
});
