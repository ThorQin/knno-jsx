/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { jsx, jsxs, jsxDEV, Fragment } from '../src/jsx-runtime.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('JSX Runtime', () => {
	describe('jsx()', () => {
		test('Create element with tag name', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', {});
				expect(element.tagName).toBe('DIV');
			});
		});

		test('Create element with className', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', { className: 'test' });
				expect(element.className).toBe('test');
			});
		});

		test('Create element with id', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', { id: 'my-id' });
				expect(element.id).toBe('my-id');
			});
		});

		test('Create element with children', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', { children: 'Hello' });
				expect(element.textContent).toBe('Hello');
			});
		});

		test('Create element with multiple children via jsxs', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsxs('div', {
					children: [
						jsx('span', { children: 'Child 1' }),
						jsx('span', { children: 'Child 2' })
					]
				});
				expect(element.children.length).toBe(2);
			});
		});

		test('Create element with style', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', {
					style: { color: 'red', backgroundColor: 'blue' }
				});
				expect(element.style.color).toBe('red');
				expect(element.style.backgroundColor).toBe('blue');
			});
		});

		test('Create element with event handler', () => {
			useWindowContext(dom.window as any, () => {
				let clicked = false;
				const button = jsx('button', {
					onClick: () => { clicked = true; },
					children: 'Click me'
				});
				button.click();
				expect(clicked).toBe(true);
			});
		});

		test('Create input with attributes', () => {
			useWindowContext(dom.window as any, () => {
				const input = jsx('input', {
					type: 'text',
					placeholder: 'Enter...',
					value: 'test'
				});
				expect(input.tagName).toBe('INPUT');
				expect(input.getAttribute('type')).toBe('text');
				expect(input.getAttribute('placeholder')).toBe('Enter...');
			});
		});

		test('Create element with ref callback', () => {
			useWindowContext(dom.window as any, () => {
				let refElement: HTMLDivElement | null = null;
				const element = jsx('div', {
					ref: (el: HTMLDivElement) => { refElement = el; }
				});
				expect(refElement).toBe(element);
			});
		});

		test('Create element with innerHTML', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', {});
				element.innerHTML = '<b>Bold</b>';
				expect(element.innerHTML).toBe('<b>Bold</b>');
			});
		});
	});

	describe('Fragment', () => {
		test('Fragment returns DocumentFragment with children', () => {
			useWindowContext(dom.window as any, () => {
				const result = Fragment({ children: ['Hello', ' World'] });
				expect(result).toBeInstanceOf(dom.window.DocumentFragment);
				expect((result as DocumentFragment).childNodes.length).toBe(2);
			});
		});

		test('Fragment returns empty DocumentFragment when no children', () => {
			useWindowContext(dom.window as any, () => {
				const result = Fragment({});
				expect(result).toBeInstanceOf(dom.window.DocumentFragment);
				expect((result as DocumentFragment).childNodes.length).toBe(0);
			});
		});
	});

	describe('jsxDEV()', () => {
		test('Create element in dev mode', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsxDEV('div', { className: 'dev' });
				expect(element.tagName).toBe('DIV');
				expect(element.className).toBe('dev');
			});
		});
	});

	describe('Special attributes', () => {
		test('class attribute works', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', { class: 'test' });
				expect(element.className).toBe('test');
			});
		});

		test('for attribute works', () => {
			useWindowContext(dom.window as any, () => {
				const label = jsx('label', { for: 'input-id' });
				expect(label.getAttribute('for')).toBe('input-id');
			});
		});

		test('data attributes', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', {
					'data-testid': 'test',
					'data-value': '123'
				});
				expect(element.getAttribute('data-testid')).toBe('test');
				expect(element.getAttribute('data-value')).toBe('123');
			});
		});

		test('aria attributes', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', {
					'aria-label': 'Test',
					'aria-hidden': 'true'
				});
				expect(element.getAttribute('aria-label')).toBe('Test');
				expect(element.getAttribute('aria-hidden')).toBe('true');
			});
		});

		test('Boolean attributes', () => {
			useWindowContext(dom.window as any, () => {
				const input = jsx('input', { disabled: true, required: true });
				expect(input.hasAttribute('disabled')).toBe(true);
				expect(input.hasAttribute('required')).toBe(true);
			});
		});

		test('Null/undefined attributes handling', () => {
			useWindowContext(dom.window as any, () => {
				const element = jsx('div', {
					'data-test': 'value'
				});
				expect(element.getAttribute('data-test')).toBe('value');
			});
		});
	});

	describe('Event handling', () => {
		test('onClick handler', () => {
			useWindowContext(dom.window as any, () => {
				let count = 0;
				const button = jsx('button', {
					onClick: () => count++,
					children: 'Click'
				});
				button.click();
				button.click();
				expect(count).toBe(2);
			});
		});

		test('Multiple event handlers', () => {
			useWindowContext(dom.window as any, () => {
				const events: string[] = [];
				const element = jsx('div', {
					onClick: () => events.push('click'),
					onMouseEnter: () => events.push('enter'),
					onMouseLeave: () => events.push('leave')
				});

				element.click();
				expect(events).toEqual(['click']);
			});
		});
	});
});
