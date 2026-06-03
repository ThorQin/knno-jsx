// 用 addInitScript 在页面 JS 加载前注入计时桩
import { chromium } from 'playwright';

const PATCH = `
// 拦截关键框架函数 — 通过 Proxy 包装模块导出
const origDefineProperty = Object.defineProperty;
const funcTiming = {};

// 拦截 setTimeout/queueMicrotask 来区分框架执行时段
const origQM = queueMicrotask;
queueMicrotask = function(fn) {
    return origQM(function() {
        const t0 = performance.now();
        try { fn(); }
        finally {
            const t = performance.now() - t0;
            funcTiming['queueMicrotask'] = (funcTiming['queueMicrotask'] || 0) + t;
            funcTiming['_total'] = (funcTiming['_total'] || 0) + t;
        }
    });
};

// 拦截 DOM 方法
const origAC = Node.prototype.appendChild;
Node.prototype.appendChild = function(child) {
    const t0 = performance.now();
    const r = origAC.call(this, child);
    funcTiming['appendChild'] = (funcTiming['appendChild'] || 0) + (performance.now() - t0);
    return r;
};

const origCE = document.createElement.bind(document);
document.createElement = function(tag, opt) {
    const t0 = performance.now();
    const r = origCE(tag, opt);
    funcTiming['createElement'] = (funcTiming['createElement'] || 0) + (performance.now() - t0);
    return r;
};

const origSA = Element.prototype.setAttribute;
Element.prototype.setAttribute = function(key, value) {
    const t0 = performance.now();
    origSA.call(this, key, value);
    funcTiming['setAttribute'] = (funcTiming['setAttribute'] || 0) + (performance.now() - t0);
};

// 暴露结果读取接口
window.__getTiming = () => JSON.stringify(funcTiming);
window.__resetTiming = () => { for (const k in funcTiming) delete funcTiming[k]; };
`;

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
const client = await page.context().newCDPSession(page);

// 注入计时桩
await client.send('Page.enable');
await client.send('Page.addScriptToEvaluateOnNewDocument', { source: PATCH });

await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);

// 预热一次
await page.click('#run'); await page.waitForTimeout(500);
await page.click('#clear'); await page.waitForTimeout(500);

// 重置并测 Create 10k
await page.evaluate(() => window.__resetTiming());
const t0 = Date.now();
await page.click('#runlots');
await page.waitForFunction(() => document.querySelectorAll('tr').length >= 9000, { timeout: 5000 });
const total = Date.now() - t0;

const timing = JSON.parse(await page.evaluate(() => window.__getTiming()));
console.log('=== Create 10k 精确计时 ===');
console.log('Wall clock:', total, 'ms');
const sorted = Object.entries(timing)
    .filter(([k]) => k !== '_total')
    .sort((a,b) => b[1] - a[1]);
for (const [name, ms] of sorted) {
    console.log(name.padEnd(20), ms.toFixed(2), 'ms');
}
console.log('_total (计时之和)'.padEnd(20), (timing._total || 0).toFixed(2), 'ms');

await browser.close();
