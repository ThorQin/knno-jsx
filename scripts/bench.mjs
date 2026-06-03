#!/usr/bin/env node
/**
 * knno-jsx benchmark 性能测试脚本
 * 用法: node scripts/bench.mjs [--port=3000]
 */

import { chromium } from 'playwright';

const PORT = parseInt(process.argv.find(a => a.startsWith('--port='))?.split('=')[1] || '3000', 10);
const URL = `http://localhost:${PORT}/`;

const PERF_PATCH = `
const origQM = queueMicrotask;
window.__mt = [];
let mtId = 0;
queueMicrotask = (fn) => {
	const id = ++mtId;
	origQM(() => {
		const s = performance.now();
		fn();
		window.__mt.push({ id, dur: performance.now() - s });
	});
};

window.__dom = [];
const _ac = Element.prototype.appendChild;
Element.prototype.appendChild = function(c) {
	const s = performance.now();
	const r = _ac.call(this, c);
	window.__dom.push({ op: 'appendChild', dur: performance.now() - s });
	return r;
};

const _rm = Element.prototype.remove;
Element.prototype.remove = function() {
	const s = performance.now();
	const r = _rm.call(this);
	window.__dom.push({ op: 'remove', dur: performance.now() - s });
	return r;
};

window.__resetPerf = () => { window.__mt = []; window.__dom = []; mtId = 0; };
`;

async function measure(label, action) {
	const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] });
	const page = await browser.newPage();
	const client = await page.context().newCDPSession(page);

	await client.send('Page.enable');
	await client.send('Page.addScriptToEvaluateOnNewDocument', { source: PERF_PATCH });

	await page.goto(URL, { waitUntil: 'networkidle' });
	console.log(`\n=== ${label} ===`);

	for (const step of action.steps) {
		await page.evaluate(() => window.__resetPerf());
		await page.click(step.selector);
		await page.waitForTimeout(step.wait || 300);

		const r = await page.evaluate(() => {
			const mt = window.__mt || [];
			const dom = window.__dom || [];
			return {
				mt: mt.reduce((s, m) => s + m.dur, 0),
				dom: dom.reduce((s, d) => s + d.dur, 0),
			};
		});

		console.log(
			`  ${step.name.padEnd(18)} total=${r.mt.toFixed(1).padStart(6)}ms` +
			`  dom=${r.dom.toFixed(1).padStart(5)}ms` +
			`  js=${(r.mt - r.dom).toFixed(1).padStart(5)}ms`,
		);
	}

	await browser.close();
}

// ─── 测试场景 ────────────────────────────────────────────────────────────────

await measure('基础性能', {
	steps: [
		{ name: 'Create 1,000 rows', selector: '#run', wait: 300 },
		{ name: 'Clear', selector: '#clear', wait: 200 },
	],
});
