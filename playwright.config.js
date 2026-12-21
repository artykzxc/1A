import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const baseline = process.env.FLOW_BASELINE === '1';
const phase5 = process.env.EXPERIENCE_BASELINE === '1';
export default defineConfig({
    testDir: './tests',
    workers: 1,
    use: {
        baseURL: 'http://127.0.0.1:4187/1A/',
        timezoneId: 'Asia/Bishkek',
        locale: 'ru-RU',
        isMobile: true,
        hasTouch: true,
        viewport: {width:390, height:844},
        launchOptions: {executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)},
        trace: 'retain-on-failure',
    },
    webServer: {
        command: 'npm run preview -- --host 127.0.0.1 --port 4187 --strictPort' +
            (baseline ? ' --outDir .vite/flow-before' : phase5 ? ' --outDir .vite/p5-flow' : ''),
        url: 'http://127.0.0.1:4187/1A/',
    },
});
