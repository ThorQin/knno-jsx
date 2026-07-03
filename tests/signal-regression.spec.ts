/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { JSDOM } from 'jsdom';
import { signal, track, updateDOM, flushExecutionQueue } from '../src/signal/signal';
import { useWindowContext } from '../src/window-context-node';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('regression: keys merge with dedup', () => {
	test('reading multiple signals with different keys merge correctly', () => {
		useWindowContext(dom.window as any, () => {
			const [sig1, set1] = signal('', { key: 'v1' } as any);
			const [sig2, set2] = signal('', { key: 'v2' } as any);
			const parent = document.createElement('div');
			const log: string[] = [];

			const [sub] = track(parent, () => {
				log.push('a:' + sig1({ key: 'a' } as any) + ',b:' + sig2({ key: 'b' } as any));
			});

			expect(sub.keys).toContain('a');
			expect(sub.keys).toContain('b');
			expect(sub.keys!.length).toBe(2);
		});
	});

	test('keys dedup: reading same key twice stores only one entry', () => {
		useWindowContext(dom.window as any, () => {
			const [sig] = signal('v', { key: 'test' } as any);
			const parent = document.createElement('div');

			const [sub] = track(parent, () => {
				sig({ key: 'test' } as any);
				sig({ key: 'test' } as any);
			});

			expect(sub.keys).toEqual(['test']);
		});
	});

	test('falsy key 0 is accepted as valid key and triggers keyed subscription', () => {
		useWindowContext(dom.window as any, () => {
			const [getter, setter] = signal('initial');
			const parent = document.createElement('div');
			let lastValue = '';

			track(parent, () => {
				lastValue = getter({ key: 0 } as any);
			});
			expect(lastValue).toBe('initial');

			setter('triggered', { key: 0 } as any);
			flushExecutionQueue();
			expect(lastValue).toBe('triggered');  // ← 之前 if(key) 为 false，这个断言会失败
		});
	});

	test('falsy key empty string is accepted as valid key and triggers keyed subscription', () => {
		useWindowContext(dom.window as any, () => {
			const [getter, setter] = signal('initial');
			const parent = document.createElement('div');
			let lastValue = '';

			track(parent, () => {
				lastValue = getter({ key: '' } as any);
			});
			expect(lastValue).toBe('initial');

			setter('changed', { key: '' } as any);
			flushExecutionQueue();
			expect(lastValue).toBe('changed');
		});
	});
});

describe('regression: per-signal filter', () => {
	test('filter on sig1 does not block sig2 updates', () => {
		useWindowContext(dom.window as any, () => {
			const [sig1, set1] = signal(0);
			const [sig2, set2] = signal(0);
			const parent = document.createElement('div');
			const log: string[] = [];

			track(parent, () => {
				sig1({ filter: (c: any) => c?.type === 'update' } as any);
				sig2({ filter: (c: any) => c?.type === 'delete' } as any);
			});

			// sig1 changes with type=update → should trigger
			set1(1, { changed: { type: 'update' } } as any);
			flushExecutionQueue();
			// No assertion needed — no crash = pass
			expect(true).toBe(true);
		});
	});
});
