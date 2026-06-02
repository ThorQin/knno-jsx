#!/usr/bin/env node
/**
 * Benchmark Tracing Script
 *
 * Uses Playwright + CDP Tracing to capture Chrome performance traces
 * for benchmark operations (Create 1,000 rows, Clear).
 *
 * Usage:
 *   node scripts/trace-benchmark.mjs                    # run both scenarios
 *   node scripts/trace-benchmark.mjs --scenario=create  # only create
 *   node scripts/trace-benchmark.mjs --scenario=clear   # only clear
 *   node scripts/trace-benchmark.mjs --outdir=./results # custom output dir
 *   node scripts/trace-benchmark.mjs --no-vite          # skip starting vite
 *   node scripts/trace-benchmark.mjs --analyze          # run trace-analyze after capture
 */

import { spawn, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const BENCHMARK_DIR = resolve(ROOT, 'benchmark');
const DEFAULT_OUTDIR = resolve(ROOT, 'scripts/results');

// ─── Config ──────────────────────────────────────────────────────────────────

const CATEGORIES = '-*,v8.execute,v8,blink.console,devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-v8.gc';

const SCENARIOS = {
	create: {
		buttonId: 'run',
		label: 'Create 1,000 rows',
		filename: 'Trace-Create1000',
		waitMs: 500,
	},
	clear: {
		buttonId: 'clear',
		label: 'Clear',
		filename: 'Trace-Clear',
		waitMs: 500,
	},
};

// ─── CLI ──────────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const flags = {
	scenario: null, // null = both
	outdir: DEFAULT_OUTDIR,
	startVite: true,
	analyze: false,
	flame: false,
};

for (const arg of args) {
	if (arg.startsWith('--scenario=')) {
		const val = arg.split('=')[1];
		if (!SCENARIOS[val]) {
			console.error(`Unknown scenario "${val}". Valid: ${Object.keys(SCENARIOS).join(', ')}`);
			process.exit(1);
		}
		flags.scenario = val;
	} else if (arg.startsWith('--outdir=')) {
		flags.outdir = resolve(arg.split('=')[1]);
	} else if (arg === '--no-vite') {
		flags.startVite = false;
	} else if (arg === '--analyze') {
		flags.analyze = true;
	} else if (arg === '--flame') {
		flags.flame = true;
	} else if (arg === '--help' || arg === '-h') {
		console.log(`
Usage: node scripts/trace-benchmark.mjs [options]

Options:
  --scenario=create|clear   Run only one scenario (default: both)
  --outdir=<path>           Output directory (default: scripts/results)
  --no-vite                 Skip starting Vite dev server (use existing)
  --analyze                 Run trace-analyze.mjs after capture
  --flame                   Open speedscope flame graph after capture
  --help, -h                Show this help
`);
		process.exit(0);
	}
}

// ─── Vite Server Management ──────────────────────────────────────────────────

let viteProcess = null;

async function startVite() {
	return new Promise((resolvePromise, reject) => {
		console.log('[vite] Starting dev server...');
		viteProcess = spawn('npx', ['vite', '--port', '3000', '--strictPort'], {
			cwd: BENCHMARK_DIR,
			stdio: ['ignore', 'pipe', 'pipe'],
		});

		let started = false;
		const timeout = setTimeout(() => {
			if (!started) {
				reject(new Error('Vite dev server failed to start within 15s'));
			}
		}, 15000);

		viteProcess.stdout.on('data', (data) => {
			const text = data.toString();
			process.stdout.write(`[vite] ${text}`);
			if (text.includes('Local:') && !started) {
				started = true;
				clearTimeout(timeout);
				// Give it a moment to fully initialize
				setTimeout(() => resolvePromise(), 500);
			}
		});

		viteProcess.stderr.on('data', (data) => {
			process.stderr.write(`[vite:err] ${data}`);
		});

		viteProcess.on('error', (err) => {
			clearTimeout(timeout);
			reject(err);
		});

		viteProcess.on('exit', (code) => {
			if (!started) {
				clearTimeout(timeout);
				reject(new Error(`Vite exited with code ${code} before starting`));
			}
		});
	});
}

function stopVite() {
	if (viteProcess) {
		console.log('[vite] Stopping dev server...');
		viteProcess.kill('SIGTERM');
		viteProcess = null;
	}
}

// ─── Tracing ──────────────────────────────────────────────────────────────────

async function captureTrace(scenario, page, client) {
	const { buttonId, label, filename, waitMs } = SCENARIOS[scenario];
	const timestamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
	const traceFile = resolve(flags.outdir, `${filename}-${timestamp}.json`);

	console.log(`\n=== Capturing: ${label} ===`);

	// For clear scenario, first create 1000 rows
	if (scenario === 'clear') {
		await page.click('#run');
		await page.waitForTimeout(300);
		console.log('  Pre-populated 1000 rows');
	}

	// Start sampling profiler (for function-level data)
	await client.send('Profiler.enable');
	await client.send('Profiler.start', { samplingInterval: 100 });

	// Start tracing (for timeline events)
	await client.send('Tracing.start', {
		categories: CATEGORIES,
		transferMode: 'ReturnAsStream',
	});
	console.log('  Tracing + Profiler started');

	// Click the button
	await page.click(`#${buttonId}`);
	console.log(`  Clicked "${label}"`);

	// Wait for rendering to complete
	await page.waitForTimeout(waitMs);

	// Stop profiler
	const profile = await client.send('Profiler.stop');

	// Stop tracing and read stream
	await client.send('Tracing.end');
	const completeEvent = await new Promise((resolve) => client.once('Tracing.tracingComplete', resolve));

	// Read the tracing stream
	const events = [];
	if (completeEvent.stream) {
		while (true) {
			const response = await client.send('IO.read', { handle: completeEvent.stream });
			if (response.data) {
				try {
					const parsed = JSON.parse(response.data);
					if (Array.isArray(parsed)) {
						events.push(...parsed);
					} else if (parsed.traceEvents) {
						events.push(...parsed.traceEvents);
					} else {
						events.push(parsed);
					}
				} catch {
					// partial data, ignore
				}
			}
			if (response.eof) break;
		}
	}
	console.log('  Tracing stopped, events:', events.length);

	// Save trace (without profiler data, which is saved separately)
	if (!existsSync(flags.outdir)) {
		mkdirSync(flags.outdir, { recursive: true });
	}
	writeFileSync(traceFile, JSON.stringify({ traceEvents: events }, null, 2));
	console.log(`  Saved: ${traceFile}`);
	console.log(`  Events: ${events.length}`);

	// Save CPU profile separately (speedscope compatible format)
	const cpuProfileFile = traceFile.replace('.json', '.cpuprofile');
	const cpuProfile = {
		$schema: 'https://www.speedscope.app/schema/trace.json',
		nodes: profile.profile.nodes,
		samples: profile.profile.samples,
		timeDeltas: profile.profile.timeDeltas,
	};
	writeFileSync(cpuProfileFile, JSON.stringify(cpuProfile, null, 2));
	console.log(`  Saved: ${cpuProfileFile}`);
	console.log(`  Samples: ${profile.profile.samples?.length}`);

	return { traceFile, cpuProfileFile };
}

// ─── Analyze ──────────────────────────────────────────────────────────────────

async function runAnalyze(traceFile) {
	const analyzer = resolve(__dirname, 'trace-analyze.mjs');
	if (!existsSync(analyzer)) {
		console.warn('  [warn] trace-analyze.mjs not found, skipping analysis');
		return;
	}
	console.log(`\n  --- Analysis for ${traceFile} ---`);
	await new Promise((resolvePromise, reject) => {
		const proc = spawn('node', [analyzer, traceFile], {
			stdio: 'inherit',
		});
		proc.on('exit', (code) => {
			if (code === 0) resolvePromise();
			else reject(new Error(`trace-analyze.mjs exited with code ${code}`));
		});
	});
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
	const scenariosToRun = flags.scenario ? [flags.scenario] : Object.keys(SCENARIOS);

	// Ensure output directory exists
	if (!existsSync(flags.outdir)) {
		mkdirSync(flags.outdir, { recursive: true });
	}

	// Start Vite if needed
	if (flags.startVite) {
		try {
			await startVite();
		} catch (err) {
			console.error('Failed to start Vite:', err.message);
			process.exit(1);
		}
	}

	const traceFiles = [];

	// Launch browser once, reuse across scenarios
	const browser = await chromium.launch({
		args: ['--no-sandbox', '--disable-gpu'],
		executablePath: '/usr/bin/chromium',
	});

	try {
		const page = await browser.newPage();
		const client = await page.context().newCDPSession(page);

		// Navigate to the benchmark page once
		await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
		console.log('  Page loaded');

		for (const scenario of scenariosToRun) {
			const { traceFile, cpuProfileFile } = await captureTrace(scenario, page, client);
			traceFiles.push(traceFile);

			if (flags.analyze) {
				await runAnalyze(traceFile);
			}

			if (flags.flame) {
				console.log(`\n  Opening flame graph: ${cpuProfileFile}`);
				try {
					execSync(`npx speedscope "${cpuProfileFile}"`, { stdio: 'inherit', cwd: ROOT });
				} catch (e) {
					console.error('  Failed to open speedscope:', e.message);
				}
			}
		}

		await browser.close();
	} finally {
		if (flags.startVite) {
			stopVite();
		}
	}

	// Summary
	console.log('\n=== Summary ===');
	for (const f of traceFiles) {
		const stats = JSON.parse(readFileSync(f, 'utf-8'));
		console.log(`  ${f}`);
		console.log(`    Events: ${stats.traceEvents.length}`);
	}
	console.log('Done.');
}

main().catch((err) => {
	console.error('Fatal error:', err);
	stopVite();
	process.exit(1);
});
