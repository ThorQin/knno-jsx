#!/usr/bin/env node
/** Extract schema / structure overview from a Chrome trace JSON file. */

import { readFileSync } from 'node:fs';

const raw = readFileSync(process.argv[2], 'utf-8');
const data = JSON.parse(raw);

function describe(val, depth = 0) {
	if (depth > 3) return '…';
	if (Array.isArray(val)) {
		const types = new Set(val.slice(0, 200).map(v => typeof v === 'object' && v !== null ? 'object' : typeof v));
		let extra = '';
		if (types.has('object')) {
			// sample one
			const sample = val.find(v => typeof v === 'object' && v !== null);
			if (sample) {
				extra = ' keys: ' + JSON.stringify(Object.keys(sample).slice(0, 30));
				const sub = describe(sample, depth + 1);
				if (sub) extra += '\n  sample: ' + sub;
			}
		}
		return `Array[${val.length}] of ${[...types].join('|')}${extra}`;
	}
	if (typeof val === 'object' && val !== null) {
		const keys = Object.keys(val);
		const lines = keys.map(k => {
			const v = val[k];
			const desc = describe(v, depth + 1);
			return `  ${k}: ${desc}`;
		});
		return '{\n' + lines.join('\n') + '\n}';
	}
	return JSON.stringify(val);
}

// Top-level
if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
	console.log('Top-level keys:', Object.keys(data));
	for (const [k, v] of Object.entries(data)) {
		console.log(`\n--- ${k} ---`);
		console.log(describe(v, 0));
	}
} else if (Array.isArray(data)) {
	console.log(describe(data, 0));
} else {
	console.log(typeof data, data);
}
