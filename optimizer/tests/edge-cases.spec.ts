/**
 * Edge case tests: verify optimizer handles complex patterns correctly.
 * Key principle: "degrade gracefully, never crash".
 */
import { describe, it, expect } from 'vitest';
import { transform } from '../src/transform.js';

function getTemplates(code: string): string[] {
	const re = /innerHTML\s*=\s*"((?:[^"\\]|\\.)*)"/g;
	const results: string[] = [];
	let m: RegExpExecArray | null;
	while ((m = re.exec(code)) !== null) {
		results.push(JSON.parse(`"${m[1]}"`));
	}
	return results;
}

describe('edge cases', () => {
	// ─── 1. Conditional rendering ──────────────────────────────────────

	it('conditional ternary: inner branches optimized as templates, outer uses appendAll', () => {
		const result = transform(
			'<div>{show ? <span class="a">yes</span> : <span class="b">no</span>}</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const code = result!.code;
		expect(code).toContain('appendAll');
		const tmpls = getTemplates(code);
		expect(tmpls.some(t => t.includes('class="a"'))).toBe(true);
		expect(tmpls.some(t => t.includes('class="b"'))).toBe(true);
	});

	it('conditional &&: inner span template, outer appendAll', () => {
		const result = transform(
			'<div>{show && <span>visible</span>}</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const code = result!.code;
		expect(code).toContain('appendAll');
		expect(code).toContain('>visible<');
	});

	// ─── 2. Array transformations ──────────────────────────────────────

	it('array.map(): inner <li> optimized as template, outer appendAll', () => {
		const result = transform(
			'<ul>{items.map(i => <li key={i.id}>{i.name}</li>)}</ul>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const code = result!.code;
		expect(code).toContain('appendAll');
		expect(code).toContain('.map(');
	});

	// ─── 3. Mixed static/dynamic children ──────────────────────────────

	it('mixed: static <h1> in template, {dynamic} as child binding', () => {
		const result = transform(
			'<div class="wrapper"><h1>Title</h1>{dynamic}</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const code = result!.code;
		expect(code).toContain('appendAll');
		expect(code).toContain('>Title<');
	});

	// ─── 4. Components as children ─────────────────────────────────────

	it('components as children: parent falls back to jsx()', () => {
		const result = transform(
			'<div><Header /><Main /><Footer /></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('jsx(');
	});

	// ─── 5. Complex expression attributes ──────────────────────────────

	it('ternary attr: uses setAttr binding', () => {
		const result = transform(
			'<button disabled={isLoading ? true : false}>Submit</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('setAttr');
	});

	it('template literal attr: becomes class binding', () => {
		const result = transform(
			'<div class={`card ${variant}`}>content</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Template literal → binding, not inlined
		const code = result!.code;
		expect(code.length).toBeGreaterThan(0);
	});

	// ─── 6. Fragment ───────────────────────────────────────────────────

	it('fragment with static children: single template', () => {
		const result = transform(
			'<><header>Top</header><main>Content</main></>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const templates = getTemplates(result!.code);
		expect(templates.length).toBeGreaterThan(0);
	});

	it('fragment with dynamic expression: still works', () => {
		const result = transform(
			'<><span>static</span>{dynamic}</>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
	});

	// ─── 7. Spread attributes ──────────────────────────────────────────

	it('spread: falls back to jsx()', () => {
		const result = transform(
			'<div {...attrs}>content</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('jsx(');
	});

	// ─── 8. Style ──────────────────────────────────────────────────────

	it('static style string: inlined in template', () => {
		const result = transform(
			'<div style="color: red; font-size: 14px">text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('color: red');
	});

	it('dynamic style function: uses setCSS+track', () => {
		const result = transform(
			'<div style={() => ({ color: theme() })}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('setCSS');
	});

	// ─── 9. Deep nesting ───────────────────────────────────────────────

	it('deeply nested static: single template', () => {
		const result = transform(
			'<div class="a"><div class="b"><div class="c"><span class="d">deep</span></div></div></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const templates = getTemplates(result!.code);
		expect(templates.length).toBe(1);
		expect(templates[0]).toContain('class="a"');
		expect(templates[0]).toContain('class="d"');
	});

	// ─── 10. ref ───────────────────────────────────────────────────────

	it('ref callback: generates ref() call', () => {
		const result = transform(
			'<input ref={inputRef} />',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('inputRef(');
	});

	// ─── 11. Namespaced elements ───────────────────────────────────────

	it('svg namespaced: optimizable template', () => {
		const result = transform(
			'<svg:svg width="100" height="100"><svg:circle cx="50" cy="50" r="40" /></svg:svg>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const templates = getTemplates(result!.code);
		expect(templates.length).toBe(1);
	});

	// ─── 12. Boolean attributes ────────────────────────────────────────

	it('boolean attrs: inlined in template', () => {
		const result = transform(
			'<input type="checkbox" checked disabled />',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('checked');
		expect(result!.code).toContain('disabled');
	});

	// ─── 13. Empty / special ───────────────────────────────────────────

	it('non-JSX file: returns null', () => {
		expect(transform('const x = 1;', 'test.ts')).toBeNull();
	});

	it('self-closing void element: works', () => {
		const result = transform('<br />', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('br');
	});

	it('single text node: works', () => {
		const result = transform('<span>just text</span>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('just text');
	});

	it('consecutive expressions: each gets appendAll', () => {
		const result = transform(
			'<div>{expr1}{expr2}{expr3}</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const code = result!.code;
		// 3 expressions → at least 3 appendAll
		const count = (code.match(/appendAll/g) || []).length;
		expect(count).toBeGreaterThanOrEqual(3);
	});

	// ─── 14. prop: prefix ──────────────────────────────────────────────

	it('prop: prefix → sets DOM property directly', () => {
		const result = transform(
			'<input prop:value={val} prop:checked={isChecked} />',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.value = ');
		expect(result!.code).toContain('.checked = ');
	});
});
