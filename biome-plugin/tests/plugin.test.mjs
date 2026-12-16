import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const require = createRequire(import.meta.url);
const biomeBin = resolve(
	dirname(require.resolve('@biomejs/biome/package.json')),
	require('@biomejs/biome/package.json').bin.biome,
);

const expectedInvalidLines = [9, 15, 16, 17, 20, 22, 23, 24, 25];

function lint(fixtures, rules = ['noEagerSignalCall']) {
	const dir = mkdtempSync(join(tmpdir(), 'knno-biome-plugin-'));
	try {
		const plugins = rules.map((rule) => resolve(root, `rules/${rule}.ts`));
		writeFileSync(
			join(dir, 'biome.jsonc'),
			JSON.stringify(
				{
					$schema: 'https://biomejs.dev/schemas/2.6.11/schema.json',
					linter: { enabled: true, rules: { preset: 'none' } },
					plugins,
					files: { includes: ['*.tsx'] },
				},
				null,
				2,
			),
		);
		for (const name of fixtures) {
			copyFileSync(join(here, 'fixtures', name), join(dir, name));
		}
		const result = spawnSync(
			process.execPath,
			[biomeBin, 'lint', '--config-path=biome.jsonc', ...fixtures, '--only=plugin', '--colors=off'],
			{ cwd: dir, encoding: 'utf8' },
		);
		assert.ok(result.status === 0 || result.status === 1, `biome failed:\n${result.stdout}\n${result.stderr}`);
		const lines = [...(result.stdout + result.stderr).matchAll(/^[^\s:]+\.tsx:(\d+):\d+ plugin/gm)].map((m) =>
			Number(m[1]),
		);
		return { output: result.stdout + result.stderr, lines };
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

test('noEmptySetterCall reports setters invoked without a value', () => {
	const { lines, output } = lint(['setter.tsx'], ['noEmptySetterCall']);
	assert.deepEqual(lines, [5, 7, 10], `unexpected diagnostics:\n${output}`);
});

test('noUnsafeDynamicHtml reports dynamic unsafe() arguments', () => {
	const { lines, output } = lint(['unsafe-html.tsx'], ['noUnsafeDynamicHtml']);
	assert.deepEqual(lines, [4, 5, 7], `unexpected diagnostics:\n${output}`);
	assert.match(output, /\n  ! /, 'expected warnings');
});

test('usePropValueForInputs reports reactive value on native inputs', () => {
	const { lines, output } = lint(['prop-value.tsx'], ['usePropValueForInputs']);
	assert.deepEqual(lines, [7, 9], `unexpected diagnostics:\n${output}`);
});

test('noDerivedCleanup reports functions returned from derived()', () => {
	const { lines, output } = lint(['derived-cleanup.tsx'], ['noDerivedCleanup']);
	assert.deepEqual(lines, [3, 7], `unexpected diagnostics:\n${output}`);
});

test('noBareArrayGetter reports direct array getter rendering', () => {
	const { lines, output } = lint(['each.tsx'], ['noBareArrayGetter']);
	assert.deepEqual(lines, [6], `unexpected diagnostics:\n${output}`);
	assert.match(output, /\n  × /, 'expected an error');
});

test('useEachForArrays warns about map() on array signals', () => {
	const { lines, output } = lint(['each.tsx'], ['useEachForArrays']);
	assert.deepEqual(lines, [7, 8], `unexpected diagnostics:\n${output}`);
	assert.match(output, /\n  ! /, 'expected warnings');
});

test('noEagerSignalCall accepts reactive JSX expressions', () => {
	const { lines, output } = lint(['valid.tsx']);
	assert.deepEqual(lines, [], `unexpected diagnostics:\n${output}`);
});

test('noEagerSignalCall reports synchronous getter calls in JSX', () => {
	const { lines } = lint(['invalid.tsx']);
	assert.deepEqual(lines, expectedInvalidLines);
});

test('noEagerSignalCall resolves SignalGetter through type aliases and interfaces', () => {
	const { lines, output } = lint(['type-alias.tsx']);
	assert.deepEqual(lines, [9, 12, 15], `unexpected diagnostics:\n${output}`);
});

test('noEagerSignalCall honors explicit suppression comments', () => {
	const { lines, output } = lint(['suppression.tsx']);
	assert.deepEqual(lines, [9], `unexpected diagnostics:\n${output}`);
});
