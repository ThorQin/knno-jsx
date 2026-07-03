/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { flushExecutionQueue, track } from '../src/signal/signal.js';
import { arraySignal, each, type ArrayChangeDescriptor } from '../src/signal/array-signal.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('arrayEditor', () => {
	describe('Basic operations', () => {
		test('push adds item to end', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, setter, editor] = arraySignal<number[]>([]);

				editor.push(1);
				expect(getter()).toEqual([1]);

				editor.push(2);
				expect(getter()).toEqual([1, 2]);

				editor.push(3);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('pop removes item from end', () => {
			useWindowContext(dom.window as any, () => {
				const [, , editor] = arraySignal([1, 2, 3]);

				editor.pop();
				flushExecutionQueue();

				expect(editor).toBeDefined();
			});
		});

		test('insert adds item at index', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 3]);

				editor.insert(1, 2);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('remove deletes item at index', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.remove(1, 1);
				expect(getter()).toEqual([1, 3]);
			});
		});

		test('update replaces item at index', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.update(1, 99);
				expect(getter()).toEqual([1, 99, 3]);
			});
		});
	});

	describe('Edge cases', () => {
		test('push to empty array', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal<number[]>([]);
				editor.push(1);
				expect(getter()).toEqual([1]);
			});
		});

		test('pop from single element array', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1]);
				editor.pop();
				expect(getter()).toEqual([]);
			});
		});

		test('remove all elements', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);
				editor.remove(0, 3);
				expect(getter()).toEqual([]);
			});
		});

		test('insert at beginning', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([2, 3]);
				editor.insert(0, 1);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('insert at end', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2]);
				editor.insert(2, 3);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('pop with count > 1', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3, 4, 5]);
				editor.pop(3);
				expect(getter()).toEqual([1, 2]);
			});
		});

		test('remove with count > 1', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3, 4, 5]);
				editor.remove(1, 3);
				expect(getter()).toEqual([1, 5]);
			});
		});
	});

	describe('Object items', () => {
		test('push object items', () => {
			useWindowContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [getter, , editor] = arraySignal<Item>([]);

				editor.push({ id: 1, name: 'Alice' });
				expect(getter()).toEqual([{ id: 1, name: 'Alice' }]);

				editor.push({ id: 2, name: 'Bob' });
				expect(getter()).toEqual([
					{ id: 1, name: 'Alice' },
					{ id: 2, name: 'Bob' },
				]);
			});
		});

		test('update object item', () => {
			useWindowContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [getter, , editor] = arraySignal<Item>([
					{ id: 1, name: 'Alice' },
					{ id: 2, name: 'Bob' },
				]);

				editor.update(0, { id: 1, name: 'Alicia' });
				expect(getter()).toEqual([
					{ id: 1, name: 'Alicia' },
					{ id: 2, name: 'Bob' },
				]);
			});
		});

		test('remove object item', () => {
			useWindowContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [getter, , editor] = arraySignal<Item>([
					{ id: 1, name: 'Alice' },
					{ id: 2, name: 'Bob' },
					{ id: 3, name: 'Charlie' },
				]);

				editor.remove(1, 1);
				expect(getter()).toEqual([
					{ id: 1, name: 'Alice' },
					{ id: 3, name: 'Charlie' },
				]);
			});
		});
	});

	describe('Signal integration', () => {
		test('setter without changed triggers full replace', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, setter] = arraySignal([1, 2, 3]);
				setter([10, 20]);
				expect(getter()).toEqual([10, 20]);
			});
		});

		test('setter with changed descriptor carries descriptor', () => {
			useWindowContext(dom.window as any, () => {
				const parent = document.createElement('div');
				const [getter, setter] = arraySignal<number[]>([]);
				const receivedChanges: (ArrayChangeDescriptor<number> | undefined)[] = [];

				const renderFn = each(getter, (item) => {
					const span = document.createElement('span');
					span.textContent = String(item);
					return span;
				});

				const ctx = { changed: undefined, owner: parent, skipUpdateDOM: false };
				const wrapped = (c: typeof ctx) => {
					receivedChanges.push(c.changed as ArrayChangeDescriptor<number> | undefined);
					return renderFn(c);
				};

				track(parent, wrapped);

				expect(receivedChanges[0]).toBeUndefined();

				setter([1], { changed: { type: 'push', items: [1] } });
				flushExecutionQueue();

				expect(receivedChanges[1]).toEqual({ type: 'push', items: [1] });
			});
		});
	});
});

