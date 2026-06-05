#!/usr/bin/env node
/**
 * CLI for @knno/jsx-optimizer
 *
 * Usage:
 *   knno-compile src/ --out dist/
 *   knno-compile --watch src/
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { glob } from 'node:fs/promises';
import { transform } from './transform.js';

async function main() {
	const args = process.argv.slice(2);

	if (args.length === 0) {
		console.log(`Usage: knno-compile <src-dir> [--out <out-dir>]`);
		process.exit(1);
	}

	const srcDir = args[0]!;
	let outDir: string | undefined;
	const outIdx = args.indexOf('--out');
	if (outIdx !== -1 && args[outIdx + 1]) {
		outDir = args[outIdx + 1];
	}

	const files: string[] = [];
	for await (const entry of glob(join(srcDir, '**/*.{tsx,jsx}').replace(/\\/g, '/'))) {
		files.push(entry);
	}

	let transformed = 0;
	let skipped = 0;

	for (const file of files) {
		const source = readFileSync(file, 'utf-8');
		const result = transform(source, file);

		if (!result) {
			skipped++;
			continue;
		}

		transformed++;
		const outFile = outDir
			? join(outDir, relative(srcDir, file).replace(/\.tsx?$/, '.js'))
			: file.replace(/\.tsx?$/, '.optimized.js');

		mkdirSync(dirname(outFile), { recursive: true });
		writeFileSync(outFile, result.code, 'utf-8');

		if (!outDir) {
			console.log(`  ${file} → ${outFile}`);
		}
	}

	console.log(`Done: ${transformed} transformed, ${skipped} skipped`);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
