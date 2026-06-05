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
		expect(result!.code).toContain('addEventListener("click"');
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
});
