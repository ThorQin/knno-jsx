import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });

// 注入测量代码
await page.evaluate(() => {
    const origRemove = Node.prototype.remove;

    let removeTime = 0;
    let removeCount = 0;

    Node.prototype.remove = function() {
        const t0 = performance.now();
        const r = origRemove.call(this);
        removeTime += performance.now() - t0;
        removeCount++;
        return r;
    };

    window.__getMetrics = () => ({ removeTime: removeTime.toFixed(2), removeCount });
    window.__resetMetrics = () => { removeTime = 0; removeCount = 0; };
});

// Create 1000 rows
await page.click('#run');
await page.waitForTimeout(500);

// Reset and Clear
await page.evaluate(() => window.__resetMetrics());
await page.click('#clear');
await page.waitForTimeout(500);

const metrics = await page.evaluate(() => window.__getMetrics());
console.log('Clear DOM remove stats:', metrics);

await browser.close();
