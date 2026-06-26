/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { h, fragment } from '../src/factory.js';
import { appendAll } from '../src/utils.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('Factory', () => {
	describe('h() - JSX factory', () => {
		test('Create simple element', () => {
			useWindowContext(dom.window as any, () => {
				const div = h('div', null, 'Hello');
				expect(div.tagName).toBe('DIV');
				expect(div.textContent).toBe('Hello');
			});
		});

		test('Create element with attributes', () => {
			useWindowContext(dom.window as any, () => {
				const div = h('div', { id: 'test', class: 'container' });
				expect(div.id).toBe('test');
				expect(div.className).toBe('container');
			});
		});

		test('Create element with children', () => {
			useWindowContext(dom.window as any, () => {
				const div = h('div', null,
					h('span', null, 'Child 1'),
					h('span', null, 'Child 2')
				);
				expect(div.children.length).toBe(2);
				expect(div.children[0].textContent).toBe('Child 1');
				expect(div.children[1].textContent).toBe('Child 2');
			});
		});

		test('Create element with mixed children', () => {
			useWindowContext(dom.window as any, () => {
				const div = h('div', null,
					'Text',
					h('span', null, 'Element'),
					123
				);
				expect(div.childNodes.length).toBe(3);
				expect(div.childNodes[0].textContent).toBe('Text');
				expect(div.childNodes[1].textContent).toBe('Element');
				expect(div.childNodes[2].textContent).toBe('123');
			});
		});

		test('Create element with null children', () => {
			useWindowContext(dom.window as any, () => {
				const div = h('div', null, null, undefined, 'text');
				expect(div.textContent).toBe('text');
			});
		});

		test('Create self-closing element', () => {
			useWindowContext(dom.window as any, () => {
				const img = h('img', { src: 'test.jpg', alt: 'Test' });
				expect(img.tagName).toBe('IMG');
				expect(img.getAttribute('src')).toBe('test.jpg');
				expect(img.getAttribute('alt')).toBe('Test');
			});
		});

		test('Create element with style object', () => {
			useWindowContext(dom.window as any, () => {
				const div = h('div', { style: { color: 'red', fontSize: '16px' } });
				expect(div.style.color).toBe('red');
				expect(div.style.fontSize).toBe('16px');
			});
		});

		test('Create element with event handler', () => {
			useWindowContext(dom.window as any, () => {
				let clicked = false;
				const button = h('button', { onClick: () => { clicked = true; } });
				button.click();
				expect(clicked).toBe(true);
			});
		});

		test('Create input element', () => {
			useWindowContext(dom.window as any, () => {
				const input = h('input', { type: 'text', placeholder: 'Enter...' });
				expect(input.tagName).toBe('INPUT');
				expect(input.getAttribute('type')).toBe('text');
				expect(input.getAttribute('placeholder')).toBe('Enter...');
			});
		});
	});

	describe('fragment()', () => {
		test('Create fragment from array', () => {
			useWindowContext(dom.window as any, () => {
				const children = [
					document.createTextNode('Hello'),
					document.createTextNode(' World')
				];
				const result = fragment(null, children);
				expect(result).toBeInstanceOf(dom.window.DocumentFragment);
				expect((result as DocumentFragment).childNodes.length).toBe(2);
			});
		});

		test('Create empty fragment', () => {
			useWindowContext(dom.window as any, () => {
				const result = fragment(null, []);
				expect(result).toBeInstanceOf(dom.window.DocumentFragment);
				expect((result as DocumentFragment).childNodes.length).toBe(0);
			});
		});
	});

	describe('appendAll()', () => {
		test('Append text node', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, 'Hello');
				expect(parent.textContent).toBe('Hello');
			});
		});

		test('Append text string', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, 'Hello');
				expect(parent.textContent).toBe('Hello');
			});
		});

		test('Append array of strings', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, ['Hello', ' ', 'World']);
				expect(parent.textContent).toBe('Hello World');
			});
		});

		test('Append nested array', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, [['Hello'], [' ', 'World']]);
				expect(parent.textContent).toBe('Hello World');
			});
		});

		test('Append null/undefined', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, null);
				appendAll(parent, undefined);
				expect(parent.childNodes.length).toBe(0);
			});
		});

		test('Append number', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, 42);
				expect(parent.textContent).toBe('42');
			});
		});

		test('Append boolean is ignored', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				appendAll(parent, true);
				expect(parent.childNodes.length).toBe(0);
			});
		});
	});
});
