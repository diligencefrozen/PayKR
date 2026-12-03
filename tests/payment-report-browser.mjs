import assert from 'node:assert/strict';
import { withBrowser } from './browser-env.mjs';

await withBrowser(async (browser, base) => {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  let requests = 0;
  let writes = 0;
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (!url.includes('/api/community/')) return route.abort();
    requests++;
    const headers = { 'Access-Control-Allow-Origin': new URL(base).origin };
    if (route.request().method() === 'POST') {
      writes++;
      assert.deepEqual(route.request().postDataJSON(), { type: 'payment', outcome: 'success' });
      assert.match(route.request().headers().authorization, /^Bearer [a-f0-9]{64}$/);
      return route.fulfill({ status: 201, headers, json: { status: 'published' } });
    }
    if (writes) return route.fulfill({ status: 503, headers, json: { code: 'UNAVAILABLE' } });
    return route.fulfill({ headers, json: { success: 0, failure: 0, comments: [] } });
  });

  const openPanel = () => page.evaluate(async () => {
    const { renderCommunityPanel } = await import('./src/views/community.js');
    document.querySelector('main').prepend(renderCommunityPanel({ id: '123', name: 'Test store' }));
  });
  const goto = () => page.goto(base + 'guide.html?lang=en');
  await goto();
  await openPanel();
  assert.equal(await page.getByRole('link', { name: 'Find this store on PayKR' }).getAttribute('href'),
    'https://diligencefrozen.github.io/PayKR/?q=Test+store&lang=en');
  assert.equal(await page.locator('.community-payment-button').count(), 0);
  assert.equal(requests, 0);

  await page.route(base + 'src/config/community.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: 'export const communityConfig = ' + JSON.stringify({ siteBase: base, apiBase: 'https://example.test' }),
  }));
  await goto();
  await openPanel();
  await page.locator('.community-counts').filter({ hasText: '0' }).waitFor();
  await page.locator('.community-payment-success').click();
  await page.getByText('Your report was saved. Reopen this store to see the updated totals.').waitFor();
  assert.equal(await page.locator('.community-payment-success').getAttribute('aria-pressed'), 'true');
  assert.equal(writes, 1);
  console.log('PASS: preview explains the origin restriction; a saved report stays selected after refresh failure');
});
