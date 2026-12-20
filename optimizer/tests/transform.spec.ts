import { describe, it, expect } from 'vitest';
import { transform } from '../src/transform.js';

function trimCode(code: string): string {
	return code.replace(/\s+/g, ' ').trim();
}

function expectCodeContains(result: string | null, substr: string) {
	expect(result).not.toBeNull();
	expect(trimCode(result!)).toContain(trimCode(substr));
}

describe('transform', () => {
	it('should return null for non-JSX source', () => {
		expect(transform('const x = 1;', 'test.ts')).toBeNull();
	});

	it('should transform a simple static element', () => {
		const result = transform('<div class="foo">hello</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('document.createElement("template")');
		expect(result!.code).toContain('cloneNode(true)');
	});

	it('should transform element with event handler', () => {
		const result = transform(
			'<button type="button" onClick={handler}>Click</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.onclick =');
	});

	it('should transform element with dynamic class', () => {
		const result = transform(
			'<div class={() => selected() ? "active" : ""}>content</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.className =');
		expect(result!.code).toContain('skipUpdateDOM');
	});

	it('should transform element with ref', () => {
		const result = transform('<div ref={myRef}>content</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('myRef(');
	});

	it('should transform nested static elements into one template', () => {
		const result = transform(
			'<div class="outer"><span class="inner">text</span></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Should be a single template, not two separate templates
		const templateCount = (result!.code.match(/document\.createElement\("template"\)/g) || []).length;
		expect(templateCount).toBe(1);
	});

	it('should transform element with dynamic child expression', () => {
		const result = transform('<span>{count()}</span>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('appendAll');
		expect(result!.code).toContain('count()');
	});

	it('should transform element with reactive function child', () => {
		const result = transform('<span>{() => count()}</span>', 'test.tsx');
		expect(result).not.toBeNull();
		// Function child uses appendAll (track + updateDOM)
		expect(result!.code).toContain('appendAll');
	});

	it('should handle className attribute', () => {
		const result = transform('<div className="foo">bar</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('class=\\"foo\\"');
	});

	it('should handle prop: prefix', () => {
		const result = transform('<input prop:value={val} />', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.value = val');
	});

	it('should add runtime imports for helpers used', () => {
		const result = transform(
			'<div class={() => "active"}>content</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		expect(result!.code).toContain('import');
		expect(result!.code).toContain('track');
	});

	it('should preserve existing imports', () => {
		const source = `import { signal } from "@knno/jsx";\n<div>hello</div>`;
		const result = transform(source, 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('signal');
	});

	it('should handle JSX fragment', () => {
		const result = transform('<><span>a</span><span>b</span></>', 'test.tsx');
		expect(result).not.toBeNull();
		// Fragment should produce a template with two spans
		expect(result!.code).toContain('document.createElement("template")');
	});

	it('should handle void elements', () => {
		const result = transform('<input type="text" />', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('type=\\"text\\"');
	});

	it('should handle numeric literal child', () => {
		const result = transform('<span>{42}</span>', 'test.tsx');
		expect(result).not.toBeNull();
		// Numeric literal should be inlined in template
		expect(result!.code).toContain('>42<');
	});

	it('should handle string literal child', () => {
		const result = transform('<span>{"hello"}</span>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('>hello<');
	});

	it('should handle boolean and null children', () => {
		const result = transform('<span>{true}{false}{null}</span>', 'test.tsx');
		expect(result).not.toBeNull();
		// These should produce no content in the template
		expect(result!.code).toContain('cloneNode');
	});

	// ─── Attribute edge cases ────────────────────────────────────────

	it('should skip key attribute (not a DOM attr)', () => {
		const result = transform('<li key={item.id}>{item.name}</li>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).not.toContain('key=');
	});

	it('should handle aria-* static attributes', () => {
		const result = transform('<button aria-label="Close" aria-hidden="true">X</button>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('aria-label=\\"Close\\"');
		expect(result!.code).toContain('aria-hidden=\\"true\\"');
	});

	it('should handle data-* static attributes', () => {
		const result = transform('<div data-id="42" data-type="item">content</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('data-id=\\"42\\"');
	});

	it('should handle empty fragment <></>', () => {
		const result = transform('<></>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('document.createElement("template")');
	});

	it('should handle dynamic attribute with non-function expression', () => {
		const result = transform('<a href={url}>link</a>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('setAttr');
		expect(result!.code).toContain('url');
	});

	it('should handle prop:value={null}', () => {
		const result = transform('<input prop:value={null} />', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.value = null');
	});

	it('should handle children as prop', () => {
		const result = transform('<div children="text" />', 'test.tsx');
		expect(result).not.toBeNull();
		// children prop is ignored, but element still optimized
		expect(result!.code).toContain('cloneNode');
	});

	it('should handle JSX comment {/* comment */} as child', () => {
		const result = transform('<div>{"/* comment */"}text</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('text');
	});

	it('should handle multiple self-closing void elements', () => {
		const result = transform('<div><br /><hr /><br /></div>', 'test.tsx');
		expect(result).not.toBeNull();
		const templates = (result!.code.match(/document\.createElement\("template"\)/g) || []).length;
		expect(templates).toBe(1);
	});

	it('should handle select multiple attribute (boolean attr without value)', () => {
		const result = transform('<select multiple><option>a</option></select>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('multiple');
	});

	// ─── Event edge cases ────────────────────────────────────────────

	it('should handle onGotPointerCapture (NOT a capture event, despite suffix)', () => {
		const result = transform('<div onGotPointerCapture={handler}>text</div>', 'test.tsx');
		expect(result).not.toBeNull();
		// Should use addEventListener WITHOUT capture option
		expect(result!.code).toContain('.ongotpointercapture =');
		expect(result!.code).not.toContain('capture: true');
	});

	it('should handle onLostPointerCapture (NOT a capture event)', () => {
		const result = transform('<div onLostPointerCapture={handler}>text</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('.onlostpointercapture =');
		expect(result!.code).not.toContain('capture: true');
	});

	it('should handle onClickCapture (real capture event)', () => {
		const result = transform('<div onClickCapture={handler}>text</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('capture: true');
	});

	// ─── Component fallback ───────────────────────────────────────────

	it('should fallback for member expression component Foo.Bar', () => {
		const result = transform('<Foo.Bar prop={val} />', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('jsx(Foo.Bar');
	});

	it('should fallback for component with children', () => {
		const result = transform('<MyComp><span>child</span></MyComp>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('jsx(');
		// Inner <span> should be in the fallback output as jsx()
		expect(result!.code).toContain('_ce("span"');
	});

	it('should handle conditional && with component', () => {
		const result = transform('<div>{show && <MyComp />}</div>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('appendAll');
		expect(result!.code).toContain('show &&');
	});

	// ─── Style edge cases ─────────────────────────────────────────────

	it('should handle style as object literal (non-function): uses setCSS', () => {
		const result = transform('<div style={{ color: "red" }}>text</div>', 'test.tsx');
		expect(result).not.toBeNull();
		// Object literal → setCSS (non-reactive), NOT setAttr which would stringify to "[object Object]"
		expect(result!.code).toContain('setCSS');
		expect(result!.code).toContain('color');
	});

	it('should handle style={null}', () => {
		const result = transform('<div style={null}>text</div>', 'test.tsx');
		expect(result).not.toBeNull();
		// null → skip, no style in template
		expect(result!.code).toContain('cloneNode');
	});

	// ─── Whitespace handling ──────────────────────────────────────────

	it('should strip indentation whitespace between elements', () => {
		const result = transform(
			'<div>\n  <span>a</span>\n  <span>b</span>\n</div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// JSX text indentation is cleaned like Babel's JSX transform
		expect(result!.code).toContain('<div><span>a</span><span>b</span></div>');
		expect(result!.code).not.toContain('\\n');
	});

	it('should keep inline space between elements', () => {
		const result = transform('<p><span>a</span> <span>b</span></p>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('<p><span>a</span> <span>b</span></p>');
	});

	it('should collapse multiline text to a single space', () => {
		const result = transform('<p>\n  hello\n  world\n</p>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('<p>hello world</p>');
	});

	it('should keep trailing space before a dynamic child', () => {
		const result = transform('<span>hello {name}</span>', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('"<span>hello </span>"');
	});

	it('should handle self-closing img with dynamic src', () => {
		const result = transform('<img src={imageUrl} alt="photo" />', 'test.tsx');
		expect(result).not.toBeNull();
		expect(result!.code).toContain('setAttr');
		expect(result!.code).toContain('src');
		expect(result!.code).toContain('alt=\\"photo\\"');
	});

	it('should handle multiple dynamic attributes on same element', () => {
		const result = transform('<input class={cls()} disabled={isDisabled} />', 'test.tsx');
		expect(result).not.toBeNull();
		// Both class and disabled are dynamic bindings
		expect(result!.code).toContain('.className =');
		expect(result!.code).toContain('setAttr');
		expect(result!.code).toContain('disabled');
	});

	// ─── cls() with reactive args ─────────────────────────────────

	it('cls() static: class={cls("btn", "primary")} uses typeof guard', () => {
		const result = transform(
			'<button class={cls("btn", "primary")}>click</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Should use typeof guard, not bare (expr)()
		expect(result!.code).toContain('typeof');
		expect(result!.code).toContain('=== \'function\'');
	});

	it('cls() reactive: class={cls("btn", () => isActive && "active")} wraps in track', () => {
		const result = transform(
			'<button class={cls("btn", () => isActive && "active")}>click</button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Should wrap in track()
		expect(result!.code).toContain('track(');
		// cls() will return a function at runtime, typeof guard handles it
		expect(result!.code).toContain('typeof');
	});

	it('cls() inline path: class={cls("btn", () => reactiveClass)} in non-template element', () => {
		// Attributes that prevent template optimization force inline path:
		// e.g. spread attributes, unknown elements, etc.
		// Use a custom element tag to force inline
		const result = transform(
			'<my-button class={cls("btn", () => isActive && "active")}>click</my-button>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		// Inline path should also have typeof guard for CallExpression
		expect(result!.code).toContain('typeof');
		expect(result!.code).toContain('track(');
	});

	// ─── Navigation chain (prev-sibling BFS) ───────────────────────

	it('navigation: deep sibling chain declares all intermediate prev siblings', () => {
		// 4-level sibling chain; only the last element has bindings.
		// All intermediate siblings must be declared for navigation.
		const result = transform(
			'<div><h1>title</h1><p>subtitle</p><button onClick={handler}>click</button></div>',
			'test.tsx',
		);
		expect(result).not.toBeNull();
		const code = result!.code;
		// All navigation vars must be declared before use
		expect(code).toContain('const _el1 = _el0.firstElementChild;');
		expect(code).toContain('const _el2 = _el1.nextElementSibling;');
		expect(code).toContain('const _el3 = _el2.nextElementSibling;');
		// The button binding must reference a declared var
		expect(code).toContain('_el3.onclick');
	});
});
