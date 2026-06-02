#!/usr/bin/env node
/**
 * CPU Profile Analyzer
 *
 * Reads a .cpuprofile file (Chrome CPU Profile format) and produces
 * a detailed function-level breakdown: self time, total time, sample count.
 *
 * Usage:
 *   node scripts/analyze-cpuprofile.mjs <file.cpuprofile>
 *   node scripts/analyze-cpuprofile.mjs scripts/results/Trace-Create1000-*.cpuprofile
 */

import { readFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2], 'utf-8');
const profile = JSON.parse(raw);

const { nodes, samples, timeDeltas } = profile;

// ─── Build node map ──────────────────────────────────────────────────────────

const nodeMap = new Map();
for (const node of nodes) {
	nodeMap.set(node.id, node);
}

// ─── Compute sample count per function ───────────────────────────────────────

// Count how many times each function appears as the top (leaf) frame
const leafCount = new Map();
// Count how many times each function appears anywhere on stack (total time)
const totalCount = new Map();

for (const sampleId of samples) {
	// Walk the stack from leaf to root
	let node = nodeMap.get(sampleId);
	const stack = [];
	while (node) {
		stack.push(node);
		node = nodeMap.get(node.parent);
	}

	// Leaf frame (top of stack = deepest function)
	if (stack.length > 0) {
		const leaf = stack[0];
		const key = frameKey(leaf.callFrame);
		leafCount.set(key, (leafCount.get(key) || 0) + 1);
	}

	// All frames on stack
	for (const frame of stack) {
		const key = frameKey(frame.callFrame);
		totalCount.set(key, (totalCount.get(key) || 0) + 1);
	}
}

// ─── Compute time from timeDeltas ────────────────────────────────────────────

// timeDeltas[i] is the time in microseconds between sample i and sample i+1
// The total time for a function = sum of timeDeltas where that function is on the stack
const leafTime = new Map(); // self time (only when it's the leaf)
const totalTime = new Map(); // total time (when on stack anywhere)

for (let i = 0; i < samples.length; i++) {
	const delta = timeDeltas[i] || 0; // last sample has no delta
	const sampleId = samples[i];

	let node = nodeMap.get(sampleId);
	const stack = [];
	while (node) {
		stack.push(node);
		node = nodeMap.get(node.parent);
	}

	// Leaf frame gets self time
	if (stack.length > 0) {
		const leaf = stack[0];
		const key = frameKey(leaf.callFrame);
		leafTime.set(key, (leafTime.get(key) || 0) + delta);
	}

	// All frames get total time
	for (const frame of stack) {
		const key = frameKey(frame.callFrame);
		totalTime.set(key, (totalTime.get(key) || 0) + delta);
	}
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function frameKey(cf) {
	const name = cf.functionName || '(anonymous)';
	const file = cf.url ? cf.url.split('/').pop() || cf.url : '';
	const line = cf.lineNumber != null ? `:${cf.lineNumber}` : '';
	return `${name} @ ${file}${line}`;
}

function shortUrl(url) {
	if (!url) return '';
	// Keep only the filename part
	const parts = url.split('/');
	// Look for meaningful segments
	for (let i = parts.length - 1; i >= 0; i--) {
		const p = parts[i];
		if (p.includes('knno') || p.includes('main.tsx') || p.includes('index.js') || p.includes('Benchmark')) {
			return parts.slice(i).join('/');
		}
	}
	return parts.slice(-2).join('/');
}

function usToMs(us) {
	return (us / 1000).toFixed(2);
}

// ─── Aggregate by function name (ignoring file/line) ─────────────────────────

const byName = new Map(); // name -> { count, selfTime, totalTime, files: Set }

for (const [key, count] of leafCount) {
	const name = key.split(' @ ')[0];
	const selfT = leafTime.get(key) || 0;
	const totalT = totalTime.get(key) || 0;
	if (!byName.has(name)) {
		byName.set(name, { count: 0, selfTime: 0, totalTime: 0, files: new Set() });
	}
	const entry = byName.get(name);
	entry.count += count;
	entry.selfTime += selfT;
	entry.totalTime += totalT;
	entry.files.add(key.split(' @ ')[1] || '');
}

// ─── Report ──────────────────────────────────────────────────────────────────

const totalSamples = samples.length;
const totalDuration = timeDeltas.reduce((a, b) => a + b, 0);

console.log('=== CPU Profile Summary ===');
console.log(`  Total samples: ${totalSamples}`);
console.log(`  Total duration: ${usToMs(totalDuration)}ms`);
console.log(`  Sampling interval: ${(totalDuration / totalSamples).toFixed(1)}μs avg`);
console.log();

// Sort by self time
const sorted = [...byName.entries()]
	.filter(([, info]) => info.selfTime > 0)
	.sort((a, b) => b[1].selfTime - a[1].selfTime);

console.log('=== Functions by Self Time (hot path) ===');
console.log('  SelfTime  TotalTime  Samples  Function');
for (const [name, info] of sorted.slice(0, 50)) {
	const selfMs = usToMs(info.selfTime);
	const totalMs = usToMs(info.totalTime);
	const pct = (info.selfTime / totalDuration * 100).toFixed(1);
	console.log(`  ${selfMs.padStart(8)}ms ${totalMs.padStart(8)}ms ${String(info.count).padStart(6)}  ${name} (${pct}%)`);
}

console.log();
console.log('=== Functions by Total Time (including children) ===');
const sortedByTotal = [...byName.entries()]
	.filter(([, info]) => info.totalTime > 0)
	.sort((a, b) => b[1].totalTime - a[1].totalTime);
for (const [name, info] of sortedByTotal.slice(0, 50)) {
	const totalMs = usToMs(info.totalTime);
	const pct = (info.totalTime / totalDuration * 100).toFixed(1);
	console.log(`  ${totalMs.padStart(8)}ms ${String(info.count).padStart(6)}  ${name} (${pct}%)`);
}

// ─── Filter: our code only ───────────────────────────────────────────────────

console.log();
console.log('=== Our Code (knno-jsx + benchmark) by Self Time ===');
const ourCode = [...byName.entries()]
	.filter(([name, info]) => {
		const files = [...info.files].join(' ');
		return files.includes('knno') || files.includes('main.tsx') || files.includes('Benchmark') || files.includes('localhost');
	})
	.sort((a, b) => b[1].selfTime - a[1].selfTime);

for (const [name, info] of ourCode) {
	const selfMs = usToMs(info.selfTime);
	const totalMs = usToMs(info.totalTime);
	const pct = (info.selfTime / totalDuration * 100).toFixed(1);
	const files = [...info.files].join(', ');
	console.log(`  ${selfMs.padStart(8)}ms ${totalMs.padStart(8)}ms ${String(info.count).padStart(5)}  ${name} (${pct}%)`);
	if (files) console.log(`        files: ${files}`);
}

// ─── File-level breakdown ────────────────────────────────────────────────────

console.log();
console.log('=== By File ===');
const byFile = new Map();
for (const [key, count] of leafCount) {
	const [, loc] = key.split(' @ ');
	const file = loc.split(':')[0] || 'unknown';
	if (!byFile.has(file)) byFile.set(file, { count: 0, selfTime: 0 });
	byFile.get(file).count += count;
	byFile.get(file).selfTime += leafTime.get(key) || 0;
}
const sortedFiles = [...byFile.entries()].sort((a, b) => b[1].selfTime - a[1].selfTime);
for (const [file, info] of sortedFiles.slice(0, 20)) {
	const selfMs = usToMs(info.selfTime);
	const pct = (info.selfTime / totalDuration * 100).toFixed(1);
	console.log(`  ${selfMs.padStart(8)}ms ${String(info.count).padStart(6)}  ${file} (${pct}%)`);
}
