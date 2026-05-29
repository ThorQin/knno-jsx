#!/usr/bin/env node
/** Extract function-level CPU profile from Chrome trace ProfileChunks (sample-count based). */

import { readFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2], 'utf-8');
const data = JSON.parse(raw);
const events = data.traceEvents;

// Collect ProfileChunks on main thread (tid=1)
const mainChunks = [];
for (const ev of events) {
	if (ev.ph !== 'P') continue;
	if (ev.name !== 'Profile' && ev.name !== 'ProfileChunk') continue;
	if (!ev.args || !ev.args.data) continue;
	const cp = ev.args.data.cpuProfile;
	if (!cp || !cp.nodes || cp.nodes.length === 0) continue;
	if (cp.samples) mainChunks.push({ nodes: cp.nodes, samples: cp.samples });
}

// Merge all nodes
const nodeMap = new Map();
for (const c of mainChunks) {
	for (const node of c.nodes) {
		if (!nodeMap.has(node.id)) nodeMap.set(node.id, node);
	}
}

// Walk each sample, accumulate both leaf (self) and stack (total) counts
const selfCount = new Map();
const totalCount = new Map();

for (const c of mainChunks) {
	for (let i = 0; i < c.samples.length; i++) {
		const nodeId = c.samples[i];
		const visited = new Set();
		let current = nodeMap.get(nodeId);
		let isFirst = true;
		while (current) {
			const fn = current.callFrame ? current.callFrame.functionName : '(unknown)';
			if (!visited.has(fn)) {
				visited.add(fn);
				totalCount.set(fn, (totalCount.get(fn) || 0) + 1);
			}
			if (isFirst) {
				selfCount.set(fn, (selfCount.get(fn) || 0) + 1);
				isFirst = false;
			}
			current = current.parent ? nodeMap.get(current.parent) : null;
		}
	}
}

// Total non-idle samples
const runLotsTotal = totalCount.get('runLots') || 0;
const totalSamples = [...totalCount.values()].reduce((a, b) => a + b, 0);

console.log(`Total samples: ${totalSamples}`);
console.log(`runLots stack presence: ${runLotsTotal} samples`);
console.log(`(idle) samples: ${totalCount.get('(idle)') || 0}`);
console.log(`(program) samples: ${totalCount.get('(program)') || 0}`);
console.log(`(garbage collector): ${totalCount.get('(garbage collector)') || 0}`);
console.log();

// Normalize: show % of runLots
function pct(count) {
	return runLotsTotal > 0 ? ((count / runLotsTotal) * 100).toFixed(1) + '%' : 'N/A';
}

// Group into categories
const categories = {
	'DOM creation': ['createElement', 'createComment', 'createDocumentFragment', 'createTextNode'],
	'Prop processing': ['jsxGen', 'applyClass', 'applyAttr', 'setAttr', 'setAttribute', 'addEventListener'],
	'Reactive tracking': ['trackReactive', 'getter', 'setter', 'subscribeSignal', 'popTracking', 'pushTracking'],
	'DOM insertion': ['updateDOM', 'insertBefore', 'insertNode', 'append', 'appendChild', 'appendAll'],
	'Bind infrastructure': ['createBind', 'executeRun', 'wrappedRender', 'buildRow', 'cleanupBindTree'],
	'SignalArray ops': ['_getGetter', '_getKey', '_getAllKeys', '_keyOf', '_ensureKeyedSubs', '_rebuildKeyIndex', '_bumpStructure', 'splice', 'add'],
	'Reconciliation': ['reconcileRows', 'reconcileKeyed', '_mountAllRows', 'buildRow'],
	'Data setup': ['buildData', 'random'],
	'JSX factory': ['jx'],
};

// Print category breakdown
console.log('=== CPU time breakdown for runLots (10,000 rows) ===');
console.log(`  Total runLots samples: ${runLotsTotal}\n`);

const allFuncs = new Set();
for (const [fn] of selfCount) allFuncs.add(fn);

for (const [cat, funcs] of Object.entries(categories)) {
	let catTotal = 0;
	for (const f of funcs) {
		catTotal += selfCount.get(f) || 0;
	}
	if (catTotal > 0) {
		console.log(`\n${cat}: ${pct(catTotal)} (${catTotal} samples)`);
		for (const f of funcs) {
			const s = selfCount.get(f) || 0;
			if (s > 0) {
				console.log(`  ${s.toString().padStart(5)} (${pct(s)})  ${f}`);
			}
		}
	}
}

// Show ALL functions sorted by self count
console.log('\n\n=== ALL functions by sample count ===');
const sorted = [...selfCount.entries()]
	.filter(([fn]) => !['(root)', '(program)', '(idle)', '(garbage collector)', ''].includes(fn))
	.sort((a, b) => b[1] - a[1]);

for (const [fn, count] of sorted) {
	console.log(`  ${count.toString().padStart(5)} (${pct(count)})  ${fn}`);
}
