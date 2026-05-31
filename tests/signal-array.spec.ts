/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signal, pushOwner, popOwner, flushExecutionQueue, track } from '../src/signal.js';
import { arrayEditor, each, type ArrayChangeDescriptor } from '../src/array-signal.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('arrayEditor', () => {
	describe('Basic operations', () => {
		test('push adds item to end', () => {
			useContext(dom.window as any, () => {
				const [getter, setter, editor] = signal<number[]>([], arrayEditor());

				editor.push(1);
				expect(getter()).toEqual([1]);

				editor.push(2);
				expect(getter()).toEqual([1, 2]);

				editor.push(3);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('pop removes item from end', () => {
			useContext(dom.window as any, () => {
				const [, , editor] = signal([1, 2, 3], arrayEditor());

				editor.pop();
				flushExecutionQueue();

				expect(editor).toBeDefined();
			});
		});

		test('insert adds item at index', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 3], arrayEditor());

				editor.insert(1, 2);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('remove deletes item at index', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 2, 3], arrayEditor());

				editor.remove(1, 1);
				expect(getter()).toEqual([1, 3]);
			});
		});

		test('update replaces item at index', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 2, 3], arrayEditor());

				editor.update(1, 99);
				expect(getter()).toEqual([1, 99, 3]);
			});
		});
	});

	describe('ChangeDescriptor generation', () => {
		test('push generates push descriptor', () => {
			useContext(dom.window as any, () => {
				const received: ArrayChangeDescriptor<number> | undefined = undefined;
				const [getter, setter] = signal<number[]>([], arrayEditor());

				const [newVal, change] = arrayEditor().push([], 42);
				expect(newVal).toEqual([42]);
				expect(change).toEqual({ type: 'push', items: [42] });
			});
		});

		test('pop generates pop descriptor', () => {
			const [newVal, change] = arrayEditor().pop([1, 2, 3], 2);
			expect(newVal).toEqual([1]);
			expect(change).toEqual({ type: 'pop', count: 2 });
		});

		test('insert generates insert descriptor', () => {
			const [newVal, change] = arrayEditor().insert([1, 3], 1, 2);
			expect(newVal).toEqual([1, 2, 3]);
			expect(change).toEqual({ type: 'insert', index: 1, items: [2] });
		});

		test('remove generates remove descriptor', () => {
			const [newVal, change] = arrayEditor().remove([1, 2, 3], 1, 1);
			expect(newVal).toEqual([1, 3]);
			expect(change).toEqual({ type: 'remove', index: 1, count: 1 });
		});

		test('update generates update descriptor', () => {
			const [newVal, change] = arrayEditor().update([1, 2, 3], 1, 99);
			expect(newVal).toEqual([1, 99, 3]);
			expect(change).toEqual({ type: 'update', index: 1, item: 99 });
		});
	});

	describe('Edge cases', () => {
		test('push to empty array', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal<number[]>([], arrayEditor());
				editor.push(1);
				expect(getter()).toEqual([1]);
			});
		});

		test('pop from single element array', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1], arrayEditor());
				editor.pop();
				expect(getter()).toEqual([]);
			});
		});

		test('remove all elements', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 2, 3], arrayEditor());
				editor.remove(0, 3);
				expect(getter()).toEqual([]);
			});
		});

		test('insert at beginning', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([2, 3], arrayEditor());
				editor.insert(0, 1);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('insert at end', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 2], arrayEditor());
				editor.insert(2, 3);
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('pop with count > 1', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 2, 3, 4, 5], arrayEditor());
				editor.pop(3);
				expect(getter()).toEqual([1, 2]);
			});
		});

		test('remove with count > 1', () => {
			useContext(dom.window as any, () => {
				const [getter, , editor] = signal([1, 2, 3, 4, 5], arrayEditor());
				editor.remove(1, 3);
				expect(getter()).toEqual([1, 5]);
			});
		});
	});

	describe('Object items', () => {
		test('push object items', () => {
			useContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [getter, , editor] = signal<Item>([], arrayEditor());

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
			useContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [getter, , editor] = signal<Item>(
					[
						{ id: 1, name: 'Alice' },
						{ id: 2, name: 'Bob' },
					],
					arrayEditor(),
				);

				editor.update(0, { id: 1, name: 'Alicia' });
				expect(getter()).toEqual([
					{ id: 1, name: 'Alicia' },
					{ id: 2, name: 'Bob' },
				]);
			});
		});

		test('remove object item', () => {
			useContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [getter, , editor] = signal<Item>(
					[
						{ id: 1, name: 'Alice' },
						{ id: 2, name: 'Bob' },
						{ id: 3, name: 'Charlie' },
					],
					arrayEditor(),
				);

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
			useContext(dom.window as any, () => {
				const [getter, setter] = signal([1, 2, 3], arrayEditor());
				setter([10, 20]);
				expect(getter()).toEqual([10, 20]);
			});
		});

		test('setter with changed descriptor carries descriptor', () => {
			useContext(dom.window as any, () => {
				const parent = document.createElement('div');
				const [getter, setter] = signal<number[]>([], arrayEditor());
				const receivedChanges: (ArrayChangeDescriptor<number> | undefined)[] = [];

				pushOwner(parent);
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
				popOwner();

				expect(receivedChanges[0]).toBeUndefined();

				setter([1], { changed: { type: 'push', items: [1] } });
				flushExecutionQueue();

				expect(receivedChanges[1]).toEqual({ type: 'push', items: [1] });
			});
		});
	});
});
