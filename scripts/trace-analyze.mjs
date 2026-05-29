#!/usr/bin/env node
/**
 * Chrome Trace Analyzer for @knno/jsx benchmark (Create 1,000 rows)
 *
 * Reads a Chrome performance trace JSON and produces a focused report:
 *  - Timeline phases: script, layout, paint, composite, idle/other
 *  - Top expensive functions (v8.execute / FunctionCall)
 *  - DOM operations: node insertions, attribute modifications
 *  - GC pauses
 *  - Animation frame breakdown
 */

import { readFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2], 'utf-8');
const data = JSON.parse(raw);
const events = data.traceEvents;

// ─── Utility ───────────────────────────────────────────────────────────────

const usToMs = (us) => (us / 1000).toFixed(2);

// ─── Find process / thread ─────────────────────────────────────────────────
// Main renderer process is usually the one with most events and a Frame thread
const pidTidCount = new Map();
for (const ev of events) {
	const key = `${ev.pid}/${ev.tid}`;
	pidTidCount.set(key, (pidTidCount.get(key) || 0) + 1);
}
const mainRenderer = [...pidTidCount.entries()]
	.filter(([k]) => !k.startsWith('0/')) // exclude metadata pid
	.sort((a, b) => b[1] - a[1]);

console.log('=== Thread Distribution ===');
for (const [key, count] of mainRenderer.slice(0, 10)) {
	console.log(`  ${key}: ${count} events`);
}
console.log();

// ─── Timeline phases ───────────────────────────────────────────────────────
// Collect duration events by category
const catDurs = {};
const phaseDurs = {};
let minTs = Infinity, maxTs = -Infinity;

for (const ev of events) {
	if (ev.ts == null) continue;
	if (ev.ts < minTs) minTs = ev.ts;
	if (ev.ts > maxTs) maxTs = ev.ts;
}

const totalSpan = maxTs - minTs;
console.log(`=== Timeline Span ===`);
console.log(`  ${usToMs(minTs)}ms → ${usToMs(maxTs)}ms (total: ${usToMs(totalSpan)}ms)`);
console.log();

// Collect all X (complete) events and accumulate by name/category
const byName = {};
const byCat = {};

for (const ev of events) {
	if (ev.ph !== 'X') continue;
	const dur = ev.dur || 0;
	const name = ev.name;
	const cat = ev.cat;

	if (!byName[name]) byName[name] = { count: 0, totalDur: 0, minDur: Infinity, maxDur: 0 };
	byName[name].count++;
	byName[name].totalDur += dur;
	if (dur < byName[name].minDur) byName[name].minDur = dur;
	if (dur > byName[name].maxDur) byName[name].maxDur = dur;

	if (!byCat[cat]) byCat[cat] = { count: 0, totalDur: 0 };
	byCat[cat].count++;
	byCat[cat].totalDur += dur;
}

// Sort by total duration
const sortedNames = Object.entries(byName).sort((a, b) => b[1].totalDur - a[1].totalDur);
const sortedCats = Object.entries(byCat).sort((a, b) => b[1].totalDur - a[1].totalDur);

console.log('=== Top 25 Events by Total Duration ===');
console.log('  TotalDur  Count   AvgDur  Name');
for (const [name, info] of sortedNames.slice(0, 25)) {
	const avg = info.totalDur / info.count;
	console.log(`  ${usToMs(info.totalDur).padStart(8)}ms ${String(info.count).padStart(6)} ${usToMs(avg).padStart(7)}ms ${name}`);
}
console.log();

console.log('=== Categories by Total Duration ===');
for (const [cat, info] of sortedCats.slice(0, 15)) {
	console.log(`  ${usToMs(info.totalDur).padStart(8)}ms ${String(info.count).padStart(6)}  ${cat}`);
}
console.log();

// ─── v8.execute / FunctionCall analysis ───────────────────────────────────
const v8Execute = events.filter(e => e.cat === 'v8.execute' || (e.cat && e.cat.includes('v8.execute')));
console.log(`=== v8.execute Events: ${v8Execute.length} ===`);

// Look for FunctionCall in args.data
const funcCalls = events.filter(e => {
	if (e.ph !== 'X') return false;
	if (!e.args || !e.args.data) return false;
	return e.args.data.functionName || e.args.data.url;
});

if (funcCalls.length > 0) {
	const byFunc = {};
	for (const ev of funcCalls) {
		const fn = ev.args.data.functionName || ev.args.data.url || '(unknown)';
		if (!byFunc[fn]) byFunc[fn] = { count: 0, totalDur: 0, selfTime: 0 };
		byFunc[fn].count++;
		byFunc[fn].totalDur += ev.dur || 0;
	}
	const sortedFuncs = Object.entries(byFunc).sort((a, b) => b[1].totalDur - a[1].totalDur);
	console.log('Top 30 functions by total duration:');
	for (const [fn, info] of sortedFuncs.slice(0, 30)) {
		console.log(`  ${usToMs(info.totalDur).padStart(8)}ms x${String(info.count).padStart(5)}  ${fn.slice(0, 120)}`);
	}
	console.log();
} else {
	// Try events with args.data that might have function info
	const withData = events.filter(e => e.ph === 'X' && e.args && e.args.data && e.dur > 0);
	console.log(`Events with args.data: ${withData.length}`);
	if (withData.length > 0) {
		const sampleKeys = new Set();
		for (const ev of withData.slice(0, 100)) {
			Object.keys(ev.args.data).forEach(k => sampleKeys.add(k));
		}
		console.log('Sample data keys:', [...sampleKeys]);
		// Show a few samples
		for (const ev of withData.slice(0, 10)) {
			console.log(`  ${ev.name} dur=${ev.dur} data=${JSON.stringify(ev.args.data).slice(0, 200)}`);
		}
	}
	console.log();
}

// ─── DOM operations ────────────────────────────────────────────────────────
const softNav = events.filter(e => e.name && e.name.includes('SoftNavigationContext::'));
const addedNodes = softNav.filter(e => e.name.includes('AddedModifiedNode'));
const paints = softNav.filter(e => e.name.includes('AttributablePaint'));

console.log(`=== SoftNavigationContext Events ===`);
console.log(`  AddedModifiedNodeInAnimationFrame: ${addedNodes.length}`);
console.log(`  AttributablePaintInAnimationFrame: ${paints.length}`);
console.log();

// ─── GC Analysis ───────────────────────────────────────────────────────────
const gcEvents = events.filter(e => e.name && e.name.startsWith('V8.GC') && e.ph === 'X');
const gcTotal = gcEvents.reduce((sum, e) => sum + (e.dur || 0), 0);
console.log(`=== GC Events ===`);
console.log(`  Count: ${gcEvents.length}, Total: ${usToMs(gcTotal)}ms`);

const gcByName = {};
for (const ev of gcEvents) {
	if (!gcByName[ev.name]) gcByName[ev.name] = { count: 0, totalDur: 0 };
	gcByName[ev.name].count++;
	gcByName[ev.name].totalDur += ev.dur || 0;
}
for (const [name, info] of Object.entries(gcByName).sort((a, b) => b[1].totalDur - a[1].totalDur)) {
	console.log(`  ${usToMs(info.totalDur).padStart(8)}ms x${String(info.count).padStart(3)}  ${name}`);
}
console.log();

// ─── AnimationFrame breakdown ──────────────────────────────────────────────
const animFrames = events.filter(e => e.name === 'AnimationFrame' && e.ph === 'X');
console.log(`=== Animation Frames: ${animFrames.length} ===`);
if (animFrames.length > 0) {
	const durVals = animFrames.map(e => e.dur || 0).sort((a, b) => a - b);
	const sum = durVals.reduce((a, b) => a + b, 0);
	const avg = sum / durVals.length;
	const p50 = durVals[Math.floor(durVals.length * 0.5)];
	const p95 = durVals[Math.floor(durVals.length * 0.95)];
	const p99 = durVals[Math.floor(durVals.length * 0.99)];
	console.log(`  Total: ${usToMs(sum)}ms, Avg: ${usToMs(avg)}ms, P50: ${usToMs(p50)}ms, P95: ${usToMs(p95)}ms, P99: ${usToMs(p99)}ms`);
}
console.log();

// ─── RunTask analysis ──────────────────────────────────────────────────────
const runTasks = events.filter(e => e.name === 'RunTask' && e.ph === 'X');
console.log(`=== RunTask Events: ${runTasks.length} ===`);
if (runTasks.length > 0) {
	const durVals = runTasks.map(e => e.dur || 0).sort((a, b) => a - b);
	const sum = durVals.reduce((a, b) => a + b, 0);
	console.log(`  Total: ${usToMs(sum)}ms, Avg: ${usToMs(sum / durVals.length)}ms`);

	// Group by thread
	const byTid = {};
	for (const ev of runTasks) {
		if (!byTid[ev.tid]) byTid[ev.tid] = { count: 0, totalDur: 0 };
		byTid[ev.tid].count++;
		byTid[ev.tid].totalDur += ev.dur || 0;
	}
	for (const [tid, info] of Object.entries(byTid).sort((a, b) => b[1].totalDur - a[1].totalDur).slice(0, 8)) {
		console.log(`  TID ${tid}: ${usToMs(info.totalDur)}ms (${info.count} tasks)`);
	}
}
console.log();

// ─── Script/Layout/Paint timeline ──────────────────────────────────────────
// Look for: Layout, UpdateLayoutTree, Paint, PrePaint, Composite, HitTest
const layoutEvents = events.filter(e => {
	const n = e.name || '';
	return n.includes('Layout') || n.includes('UpdateLayoutTree') || n === 'Layout';
});
const paintEvents = events.filter(e => {
	const n = e.name || '';
	return n === 'Paint' || n.includes('Paint') || n === 'PrePaint';
});
const compositeEvents = events.filter(e => {
	const n = e.name || '';
	return n === 'Composite' || n.includes('Composite');
});
const styleEvents = events.filter(e => {
	const n = e.name || '';
	return n.includes('Style') || n.includes('Recalc') || n === 'UpdateLayoutTree';
});

const layoutTotal = layoutEvents.reduce((s, e) => s + (e.dur || 0), 0);
const paintTotal = paintEvents.reduce((s, e) => s + (e.dur || 0), 0);
const compositeTotal = compositeEvents.reduce((s, e) => s + (e.dur || 0), 0);
const styleTotal = styleEvents.reduce((s, e) => s + (e.dur || 0), 0);

console.log('=== Rendering Pipeline ===');
console.log(`  Layout events: ${layoutEvents.length}, total: ${usToMs(layoutTotal)}ms`);
console.log(`  Paint events:  ${paintEvents.length}, total: ${usToMs(paintTotal)}ms`);
console.log(`  Composite:     ${compositeEvents.length}, total: ${usToMs(compositeTotal)}ms`);
console.log(`  Style/Recalc:  ${styleEvents.length}, total: ${usToMs(styleTotal)}ms`);
console.log();

// ─── ProfileChunk (sampling profiler) ──────────────────────────────────────
const profileChunks = events.filter(e => e.name === 'ProfileChunk' && e.ph === 'X');
if (profileChunks.length > 0) {
	const sum = profileChunks.reduce((s, e) => s + (e.dur || 0), 0);
	console.log(`=== ProfileChunk: ${profileChunks.length} events, ${usToMs(sum)}ms ===`);

	// Look for ProfileChunk with args that contain function info
	for (const pc of profileChunks.slice(0, 5)) {
		if (pc.args) {
			const keys = Object.keys(pc.args);
			console.log(`  dur=${pc.dur} args keys: ${keys.join(', ')}`);
			if (pc.args.data) {
				if (typeof pc.args.data === 'object') {
					console.log(`    data keys: ${Object.keys(pc.args.data).join(', ')}`);
				}
			}
		}
	}
	console.log();
}

// ─── EventDispatch ─────────────────────────────────────────────────────────
const eventDispatch = events.filter(e => e.name === 'EventDispatch' && e.ph === 'X');
if (eventDispatch.length > 0) {
	const sum = eventDispatch.reduce((s, e) => s + (e.dur || 0), 0);
	console.log(`=== EventDispatch: ${eventDispatch.length} events, ${usToMs(sum)}ms ===`);
}

// ─── v8 events ─────────────────────────────────────────────────────────────
const v8Events = events.filter(e => e.cat && e.cat.includes('v8') && e.ph === 'X' && e.dur > 0);
const v8Total = v8Events.reduce((s, e) => s + (e.dur || 0), 0);
console.log(`\n=== V8 events (non-GC): ${v8Events.length}, ${usToMs(v8Total)}ms ===`);

// V8.BytecodeBudgetInterrupt
const interrupts = events.filter(e => e.name === 'V8.BytecodeBudgetInterrupt');
if (interrupts.length > 0) {
	const sum = interrupts.reduce((s, e) => s + (e.dur || 0), 0);
	console.log(`  BytecodeBudgetInterrupt: ${interrupts.length} events, ${usToMs(sum)}ms`);
}

// ─── FunctionCall with stack info ──────────────────────────────────────────
const fnCalls = events.filter(e => {
	if (e.ph !== 'X') return false;
	return e.name === 'FunctionCall' || (e.args && e.args.data && e.args.data.functionName);
});

if (fnCalls.length > 0) {
	console.log(`\n=== FunctionCall events: ${fnCalls.length} ===`);
	const byFn = {};
	for (const ev of fnCalls) {
		const fnName = (ev.args && ev.args.data && ev.args.data.functionName) || ev.name;
		const short = fnName.length > 80 ? fnName.slice(0, 80) + '...' : fnName;
		if (!byFn[short]) byFn[short] = { count: 0, totalDur: 0 };
		byFn[short].count++;
		byFn[short].totalDur += ev.dur || 0;
	}
	const sorted = Object.entries(byFn).sort((a, b) => b[1].totalDur - a[1].totalDur);
	console.log('Top 25:');
	for (const [fn, info] of sorted.slice(0, 25)) {
		console.log(`  ${usToMs(info.totalDur).padStart(8)}ms x${String(info.count).padStart(5)}  ${fn}`);
	}
} else {
	// Try to find any events with functionName in args
	console.log('\n=== Searching for function names in args... ===');
	let found = 0;
	for (const ev of events) {
		if (!ev.args) continue;
		const data = ev.args.data;
		if (!data || typeof data !== 'object') continue;
		if (data.functionName) {
			found++;
			if (found <= 10) {
				console.log(`  ${ev.name} dur=${ev.dur} fn=${data.functionName} file=${data.url || ''} line=${data.lineNumber || ''}`);
			}
		}
	}
	console.log(`  Total events with functionName: ${found}`);
}
