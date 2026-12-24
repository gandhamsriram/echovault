import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const profileDir = path.resolve(__dirname, '../../.playwright-profile');

const context = await chromium.launchPersistentContext(profileDir, {
  headless: false,
  viewport: { width: 1440, height: 900 },
});

const page = context.pages()[0] ?? (await context.newPage());
await page.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });
console.log('Dedicated Playwright browser opened at http://localhost:5173/login');
console.log('Profile directory:', profileDir);

// Keep alive until user finishes signing in and process is stopped
await new Promise(() => {});
