// CDP Tracing 工具 — 函数级精确时序
import { chromium } from 'playwright';
import { writeFileSync } from 'fs';

const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
const cdp = await page.context().newCDPSession(page);

// 启用 Tracing
const categories = [
    'v8.execute',
    'disabled-by-default-devtools.timeline',
    'devtools.timeline',
    'disabled-by-default-v8.gc',
    'blink.console',
].join(',');

// 先打开页面
await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);

// 点击 Create 10k 按钮
await page.click('#runlots');
await page.waitForTimeout(2000);

// 现在点 Clear，然后开始 tracing + Create 10k
await page.click('#clear');
await page.waitForTimeout(500);

// 启动 tracing
await cdp.send('Tracing.start', {
    categories,
    options: 'sampling-frequency=10000',
    bufferUsageReportingInterval: 500,
});

// 点击 Create 10k
await page.click('#runlots');
await page.waitForTimeout(500);

// 停止 tracing
const events = [];
cdp.on('Tracing.tracingComplete', async (event) => {
    const stream = await cdp.send('IO.read', { handle: event.stream, size: 1000000 });
    const data = JSON.parse(stream.data);
    writeFileSync('/tmp/trace-10k.json', JSON.stringify(data));
    
    // 分析
    const v8Events = data.traceEvents.filter(e =>
        e.cat?.includes('v8.execute') || e.cat?.includes('devtools.timeline')
    );
    
    // 只分析 Create 期间的 V8 执行事件
    const createStart = events.find(e => e.name === 'FunctionCall' || e.name === 'V8.Execute');
    
    console.log(`Total events: ${data.traceEvents.length}`);
    console.log(`V8/timeline events: ${v8Events.length}`);
    
    // 按函数名汇总
    const hits = {};
    for (const e of v8Events) {
        const fname = e.args?.data?.functionName || e.name || '(unknown)';
        const dur = e.dur || 0;
        hits[fname] = (hits[fname] || 0) + dur;
    }
    
    const sorted = Object.entries(hits)
        .filter(([_, d]) => d > 10000) // 只显示 >10μs 的
        .sort((a, b) => b[1] - a[1]);
    
    console.log('\n=== Create 10k 函数级耗时（>10μs）===');
    console.log(`${'函数名'.padEnd(45)} ${'耗时(ms)'.padEnd(10)} ${'占比'}`);
    const total = sorted.reduce((s, [_, d]) => s + d, 0);
    for (const [name, dur] of sorted.slice(0, 30)) {
        console.log(`${name.padEnd(45)} ${(dur/1000).toFixed(2).padEnd(10)} ${(dur/total*100).toFixed(1)}%`);
    }
    console.log(`\n合计: ${(total/1000).toFixed(1)}ms`);
    
    process.exit(0);
});

await cdp.send('Tracing.end');

// 等待 tracing 完成
await new Promise(r => setTimeout(r, 3000));
process.exit(0);
