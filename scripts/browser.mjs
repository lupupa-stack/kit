import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const server = createServer(async (req, res) => {
  try {
    const url = req.url === '/' ? '/tests/browser.html' : req.url;
    const path = new URL(`..${url}`, import.meta.url);

    res.setHeader('Content-Type', url.endsWith('.html') ? 'text/html' : 'text/javascript');
    res.end(await readFile(path).catch(() => readFile(new URL(`${path.href}.js`))));
  } catch {
    res.writeHead(404);
    res.end();
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;

try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.waitForFunction(() => window.result !== undefined);
  const result = await page.evaluate(() => window.result);

  if (result !== 'ok') throw Error(result);
  console.log('Browser smoke passed');
} finally {
  await browser?.close();
  server.close();
}
