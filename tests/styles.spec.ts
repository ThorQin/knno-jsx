/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { jsx } from '../src/jsx-runtime.js';
import { styles } from '../src/utils.js';
import { signal, flushExecutionQueue } from '../src/signal/signal.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('styles()', () => {
	describe('pure return value', () => {
		test('merges two static objects', () => {
			useWindowContext(dom.window as any, () => {
				const result = styles({ color: 'red' }, { background: 'green' });
				expect(result).toEqual({ color: 'red', background: 'green' });
			});
		});

		test('latter overrides former on key conflict', () => {
			useWindowContext(dom.window as any, () => {
				const result = styles({ color: 'red' }, { color: 'blue' });
				expect(result).toEqual({ color: 'blue' });
			});
		});

		test('skips null and undefined args', () => {
			useWindowContext(dom.window as any, () => {
				const result = styles(null, undefined, { color: 'red' }, null);
				expect(result).toEqual({ color: 'red' });
			});
		});

		test('returns function when any arg is a top-level function', () => {
			useWindowContext(dom.window as any, () => {
				const result = styles(() => ({ color: 'red' }), { background: 'green' });
				expect(typeof result).toBe('function');
			});
		});

		test('property-level function preserved in static object', () => {
			useWindowContext(dom.window as any, () => {
				const colorFn = () => 'red';
				const result = styles({ color: colorFn, background: 'green' });
				expect(result).toEqual({ color: colorFn, background: 'green' });
			});
		});

		test('empty args returns empty object', () => {
			useWindowContext(dom.window as any, () => {
				const result = styles();
				expect(result).toEqual({});
			});
		});
	});

	describe('integration with jsx', () => {
		test('static merge applied to element', () => {
			useWindowContext(dom.window as any, () => {
				const el = jsx('div', {
					style: styles({ color: 'red' }, { background: 'green' }),
				});
				expect(el.style.color).toBe('red');
				expect(el.style.backgroundColor).toBe('green');
			});
		});

		test('inner style overrides outer style on key conflict', () => {
			useWindowContext(dom.window as any, () => {
				const el = jsx('div', {
					style: styles({ color: 'red', fontSize: '16px' }, { color: 'blue' }),
				});
				expect(el.style.color).toBe('blue');
				expect(el.style.fontSize).toBe('16px');
			});
		});

		test('reactive top-level function updates on signal change', () => {
			useWindowContext(dom.window as any, () => {
				const [theme, setTheme] = signal('red');
				const el = jsx('div', {
					style: styles(() => ({ color: theme() }), { background: 'green' }),
				});
				expect(el.style.color).toBe('red');
				expect(el.style.backgroundColor).toBe('green');

				setTheme('blue');
				flushExecutionQueue();

				expect(el.style.color).toBe('blue');
				expect(el.style.backgroundColor).toBe('green');
			});
		});

		test('property-level function updates on signal change', () => {
			useWindowContext(dom.window as any, () => {
				const [theme, setTheme] = signal('red');
				const el = jsx('div', {
					style: styles({ color: () => theme(), background: 'green' }),
				});
				expect(el.style.color).toBe('red');
				expect(el.style.backgroundColor).toBe('green');

				setTheme('blue');
				flushExecutionQueue();

				expect(el.style.color).toBe('blue');
			});
		});

		test('setCSS diff removes stale property when reactive source stops providing it', () => {
			useWindowContext(dom.window as any, () => {
				const [active, setActive] = signal(true);
				const el = jsx('div', {
					style: styles(() =>
						active() ? { color: 'red', fontWeight: 'bold' } : { color: 'red' },
					),
				});
				expect(el.style.color).toBe('red');
				expect(el.style.fontWeight).toBe('bold');

				setActive(false);
				flushExecutionQueue();

				expect(el.style.color).toBe('red');
				expect(el.style.fontWeight).toBe('');
			});
		});
	});
});
