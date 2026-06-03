// CDP Profiler — 采 Create 10k 行获得充足样本
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);

await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);

// 预热：Create + Clear 一次
await page.click('#run'); await page.waitForTimeout(500);
await page.click('#clear'); await page.waitForTimeout(500);

// 启动 Profiler
await cdp.send('Profiler.enable');
await cdp.send('Profiler.start');

// 点击 Create 10k
await page.click('#runlots');
await page.waitForTimeout(100);

// 等渲染完成
await page.waitForFunction(() => document.querySelectorAll('tr').length >= 9000, { timeout: 5000 });
await page.waitForTimeout(100);

const profile = await cdp.send('Profiler.stop');
const { nodes, samples, timeDeltas } = profile.profile;

// 构建函数名映射
const nodeMap = {};
for (const n of nodes) {
    const fname = n.callFrame.functionName || '(anonymous)';
    const url = (n.callFrame.url || '').split('/').pop() || '';
    nodeMap[n.id] = `${fname} [${url}]`;
}

// 按函数统计
const hits = {};
let totalSamples = 0;
for (const id of samples) {
    const name = nodeMap[id] || '(unknown)';
    hits[name] = (hits[name] || 0) + 1;
    totalSamples++;
}

// 按文件统计
const fileHits = {};
for (const n of nodes) {
    const sampleCount = samples.filter(s => s === n.id).length;
    if (sampleCount > 0) {
        const url = (n.callFrame.url || '').split('/').pop() || '(native)';
        fileHits[url] = (fileHits[url] || 0) + sampleCount;
    }
}

const sorted = Object.entries(hits).sort((a,b) => b[1] - a[1]);
console.log(`=== Create 10k CPU Profile (${totalSamples} samples) ===`);
console.log(`Sampling interval: ~1ms\n`);

for (const [name, count] of sorted.slice(0, 30)) {
    console.log(`${count.toString().padStart(5)} (${(count/totalSamples*100).toFixed(1)}%)  ${name}`);
}

console.log('\n=== By file ===');
const fileSorted = Object.entries(fileHits).sort((a,b) => b[1] - a[1]);
for (const [file, count] of fileSorted) {
    console.log(`${count.toString().padStart(5)} (${(count/totalSamples*100).toFixed(1)}%)  ${file}`);
}

writeFileSync('/tmp/profile-10k.json', JSON.stringify(profile.profile));
console.log('\nFull profile saved to /tmp/profile-10k.json');

await browser.close();
