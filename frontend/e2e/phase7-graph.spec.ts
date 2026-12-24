import { chromium, expect, test } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const profileDir = path.resolve(__dirname, '../../.playwright-profile');
const screenshotDir = path.resolve(
  'C:/Users/gandh/.gemini/antigravity/brain/f0cb02ef-711c-4b21-a0fc-b4ae982881d6',
);

test.describe.serial('EchoVault Phase 7 Knowledge Graph E2E', () => {
  let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>>;
  let page: Awaited<ReturnType<typeof context.newPage>>;
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];

  test.beforeAll(async () => {
    context = await chromium.launchPersistentContext(profileDir, {
      headless: true,
      viewport: { width: 1440, height: 900 },
    });
    page = context.pages()[0] ?? (await context.newPage());

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon')) {
        failedRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });
  });

  test.afterAll(async () => {
    console.log('CONSOLE_ERRORS:', JSON.stringify(consoleErrors));
    console.log('FAILED_REQUESTS:', JSON.stringify(failedRequests));
    await context?.close();
  });

  test('TEST 1: All Documents Mode loads real Supabase graph, search, filters & inspector', async () => {
    const entityPromise = page.waitForResponse(
      (res) => res.url().includes('/rest/v1/knowledge_entities') && res.status() === 200,
    );
    const relPromise = page.waitForResponse(
      (res) => res.url().includes('/rest/v1/knowledge_relationships') && res.status() === 200,
    );

    await page.goto('http://localhost:5173/graph', { waitUntil: 'domcontentloaded' });
    await expect(page).not.toHaveURL(/\/login/);

    const [entRes, relRes] = await Promise.all([entityPromise, relPromise]);
    const entitiesJson = (await entRes.json()) as Array<{ id: string; name: string }>;
    const relsJson = (await relRes.json()) as Array<{ id: string }>;
    console.log(`ALL_DOCS_API_COUNTS: entities=${entitiesJson.length}, relationships=${relsJson.length}`);

    expect(entitiesJson.length).toBeGreaterThan(0);

    // Wait for React Flow nodes to render
    const nodes = page.locator('.react-flow__node');
    await expect(nodes.first()).toBeVisible({ timeout: 15_000 });
    const renderedCount = await nodes.count();
    console.log(`ALL_DOCS_RENDERED_NODES: ${renderedCount}`);

    // Test search filter + Clear filters
    const firstEntityName = entitiesJson[0].name;
    const searchInput = page.getByPlaceholder('Locate entity…');
    await searchInput.fill(firstEntityName.slice(0, 5));
    await expect(nodes.first()).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await page.getByRole('button', { name: 'Fit view', exact: true }).click();
    await page.waitForTimeout(400);

    // Click first node (wait for Fit view animation) & verify inspector + linked source documents
    await nodes.first().click({ force: true });
    await expect(page.locator('aside').getByText(/Direct connections/i)).toBeVisible();
    await expect(page.locator('aside').getByText(/Linked sources/i)).toBeVisible();

    await page.screenshot({ path: path.join(screenshotDir, 'phase7_all_docs.png'), fullPage: false });
  });

  test('TEST 2: Single Document Mode filters graph & switches cleanly between documents', async () => {
    await page.getByRole('button', { name: 'Single Document' }).click();

    const pickerBtn = page.locator('button[aria-haspopup="listbox"]');
    await expect(pickerBtn).toBeVisible({ timeout: 10_000 });
    const firstDocName = (await pickerBtn.textContent())?.trim() ?? '';
    console.log('SINGLE_DOC_1:', firstDocName);

    await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 15_000 });
    const count1 = await page.locator('.react-flow__node').count();
    console.log(`SINGLE_DOC_1_NODES: ${count1}`);
    await page.screenshot({ path: path.join(screenshotDir, 'phase7_single_doc_1.png') });

    // Switch to a second document if available
    await pickerBtn.click();
    const options = page.locator('[role="option"]');
    const optCount = await options.count();
    console.log(`ELIGIBLE_DOCS_COUNT: ${optCount}`);
    if (optCount > 1) {
      await options.nth(1).click();
      await page.waitForTimeout(800);
      const secondDocName = (await pickerBtn.textContent())?.trim() ?? '';
      console.log('SINGLE_DOC_2:', secondDocName);
      expect(secondDocName).not.toBe(firstDocName);
      await page.screenshot({ path: path.join(screenshotDir, 'phase7_single_doc_2.png') });
    }
  });

  test('TEST 3: Build / Refresh in Single Document calls extract/:id (not extract-all)', async () => {
    const extractReqPromise = page.waitForRequest(
      (req) => req.url().includes('/api/v1/graph/extract/') && req.method() === 'POST',
    );
    let calledExtractAll = false;
    const listener = (req: { url: () => string }) => {
      if (req.url().includes('/api/v1/graph/extract-all')) calledExtractAll = true;
    };
    page.on('request', listener);

    await page.getByRole('button', { name: /Build \/ Refresh document/i }).click();
    const req = await extractReqPromise;
    const res = await req.response();
    console.log(`SINGLE_EXTRACT_ENDPOINT: ${req.url()} -> HTTP ${res?.status()}`);
    expect(calledExtractAll).toBe(false);
    expect(res?.status()).toBe(200);

    page.off('request', listener);

    // Also verify All Documents mode triggers extract-all when clicked
    await page.getByRole('button', { name: 'All Documents' }).click();
    const extractAllPromise = page.waitForRequest(
      (req) => req.url().includes('/api/v1/graph/extract-all') && req.method() === 'POST',
    );
    await page.getByRole('button', { name: /Build \/ Refresh graph/i }).click();
    const allReq = await extractAllPromise;
    const allRes = await allReq.response();
    console.log(`ALL_EXTRACT_ENDPOINT: ${allReq.url()} -> HTTP ${allRes?.status()}`);
    expect(allRes?.status()).toBe(200);
  });

  test('TEST 4: Fit View, Reset Focus, Source Navigation & Browser Refresh', async () => {
    await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Fit view', exact: true }).click();
    await page.waitForTimeout(400);
    await page.locator('.react-flow__node').first().click({ force: true });
    await expect(page.getByRole('button', { name: 'Reset focus' })).toBeVisible();
    await page.getByRole('button', { name: 'Reset focus' }).click();
    await expect(page.getByRole('button', { name: 'Reset focus' })).toBeHidden();

    // Browser refresh persistence check
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.react-flow__node').first()).toBeVisible({ timeout: 15_000 });

    // Click first node and follow linked source to Memory Vault
    await page.getByRole('button', { name: 'Fit view', exact: true }).click();
    await page.waitForTimeout(400);
    await page.locator('.react-flow__node').first().click({ force: true });
    const sourceLink = page.locator('aside a[href^="/vault?memory="]').first();
    await expect(sourceLink).toBeVisible();
    const href = await sourceLink.getAttribute('href');
    console.log('SOURCE_NAV_HREF:', href);
    await sourceLink.click();
    await expect(page).toHaveURL(/\/vault\?memory=/);
    await page.screenshot({ path: path.join(screenshotDir, 'phase7_vault_nav.png') });

    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });
});
