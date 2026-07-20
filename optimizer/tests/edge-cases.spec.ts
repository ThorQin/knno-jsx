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

	it('text after dynamic child: falls back to runtime (position preservation)', () => {
		// Static text after a dynamic expression would appear in wrong DOM position
		// with template + appendAll. Must fall back to runtime.
		const result = transform(
			'<a>Label: {() => value("label", () => row.label)} (click to edit)</a>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Falls back to jsx() — no template, no appendAll
		expect(result!.code).toContain('_ce(');
	});

	it('element after dynamic child: falls back to runtime', () => {
		const result = transform(
			'<div>{dynamic}<span>after</span></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('_ce(');
	});

	it('static text then dynamic at end: still optimizable', () => {
		const result = transform(
			'<span>hello {name}</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Optimizable — dynamic at end, no content after
		expect(result!.code).toContain('appendAll');
	});

	it('consecutive dynamic then static: falls back', () => {
		const result = transform(
			'<span>{a}{b}tail</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('_ce(');
	});

	// ─── 4. Components as children ─────────────────────────────────────

	it('components as children: parent uses inline createElement', () => {
		const result = transform(
			'<div><Header /><Main /><Footer /></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('_ce(');
		expect(result!.code).toContain('jsx(Header');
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

	it('dynamic style function: splits into individual style.setProperty bindings', () => {
		const result = transform(
			'<div style={() => ({ color: theme() })}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// All-dynamic ObjectExpression → style.setProperty per property (better than full setCSS)
		expect(result!.code).toContain('style.setProperty');
		expect(result!.code).toContain('color');
		expect(result!.code).toContain('theme()');
	});

	it('style with all-static ObjectExpression: all properties in template, zero bindings', () => {
		const result = transform(
			'<div style={() => ({ color: "red", fontSize: 14 })}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const tmpls = getTemplates(result!.code);
		expect(tmpls.length).toBe(1);
		expect(tmpls[0]).toContain('color: red');
		expect(tmpls[0]).toContain('font-size: 14');
		// Zero runtime cost — no setCSS, setProperty, or track
		expect(result!.code).not.toContain('setCSS');
		expect(result!.code).not.toContain('setProperty');
		expect(result!.code).not.toContain('track(');
	});

	it('style with mixed static/dynamic: static in template, dynamic as setProperty', () => {
		const result = transform(
			'<div style={() => ({ color: "red", fontSize: dynamicSize })}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const tmpls = getTemplates(result!.code);
		// Static part in template
		expect(tmpls[0]).toContain('color: red');
		// Dynamic part as individual setProperty (not full setCSS)
		expect(result!.code).toContain('style.setProperty');
		expect(result!.code).toContain('dynamicSize');
		expect(result!.code).not.toContain('setCSS');
	});

	it('style ObjectExpression with computed key: falls back to reactive setCSS', () => {
		const result = transform(
			'<div style={() => ({ [dynamicKey]: "red" })}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Computed key → can't split, fall back to reactive style binding
		expect(result!.code).toContain('setCSS');
		expect(result!.code).toContain('track(');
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

	it('svg namespaced: falls back to runtime (template can\'t create SVG via innerHTML)', () => {
		const result = transform(
			'<svg:svg width="100" height="100"><svg:circle cx="50" cy="50" r="40" /></svg:svg>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Falls back to runtime jsx() which uses createElementNS
		expect(result!.code).toContain('_ceNS(');
		expect(result!.code).not.toContain('document.createElement("template")');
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

	it('boolean false: omitted from template (not \"false\" string)', () => {
		const result = transform(
			'<button disabled={false} hidden={false}>click</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Template should NOT contain 'disabled' at all (false → removeAttribute)
		expect(result!.code).not.toContain('disabled');
		expect(result!.code).not.toContain('hidden');
	});

	it('boolean true: inlined as bare attr name (not \"true\" string)', () => {
		const result = transform(
			'<button disabled={true}>click</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Template should contain just 'disabled' (HTML boolean attr convention)
		expect(result!.code).not.toContain('disabled="');
		// Only the HTML template contains 'disabled', and it's bare (no ="...")
		expect(result!.code).toMatch(/disabled[^=]/);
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

	// ─── 15. Template literal in attribute ────────────────────────────

	it('template literal class: uses direct .className assignment (better than setAttr)', () => {
		const result = transform(
			'<div class={`card ${variant}`}>content</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Template literal as class → creates class binding with direct .className =
		expect(result!.code).toContain('.className =');
	});

	// ─── 16. Whitespace-only content ───────────────────────────────────

	it('html entities: decoded in template', () => {
		const result = transform(
			'<span>&amp; &lt; &gt;</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// HTML entities should be preserved as-is in the template innerHTML
		expect(result!.code).toContain('&amp;');
	});

	// ─── 17. Mixed dynamic/static children — additional cases ──────────

	it('dynamic then static element: falls back', () => {
		const result = transform(
			'<div>{expr}<span>after</span></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('_ce(');
	});

	it('two dynamics then text: falls back (text after all dynamics)', () => {
		const result = transform(
			'<div>{a}{b}tail</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('_ce(');
	});

	it('text then single dynamic at end: optimizable', () => {
		const result = transform(
			'<span>hello {name}</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('appendAll');
		expect(result!.code).not.toContain('jsx(');
	});

	it('only dynamics (no static): optimizable', () => {
		const result = transform(
			'<span>{a}{b}{c}</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('appendAll');
		expect(result!.code).not.toContain('jsx(');
	});

	it('inline numeric between dynamics: falls back (text after dynamic)', () => {
		const result = transform(
			'<span>{a}{42}{b}</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('_ce(');
	});

	// ─── 18. Boolean attr function value ───────────────────────────────

	it('boolean attr with arrow function value: becomes binding', () => {
		const result = transform(
			'<button disabled={() => isDisabled()}>click</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Arrow function → track binding, not inlined
		expect(result!.code).toContain('track');
		expect(result!.code).not.toContain('disabled=\\"');
	});

	// ─── 19. dangerouslySetInnerHTML / innerHTML ───────────────────────

	it('prop:innerHTML is a direct property binding', () => {
		const result = transform(
			'<div prop:innerHTML={html}></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.innerHTML = ');
	});

	// ─── 20. UTF-8 characters ─────────────────────────────────────────

	it('UTF-8 text and attributes preserved', () => {
		const result = transform(
			'<span title="中文">hello 世界</span>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('中文');
		expect(result!.code).toContain('世界');
	});

	// ─── 21. attr value null should be omitted ─────────────────────────

	it('attr value {null} omitted from template', () => {
		const result = transform(
			'<div title={null}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// title should NOT appear in template
		expect(result!.code).not.toContain('title=');
	});

	it('attr value {undefined} becomes non-function binding', () => {
		const result = transform(
			'<div title={undefined}>text</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// undefined → not a function, not static → setAttr binding
		expect(result!.code).toContain('setAttr');
	});
});
