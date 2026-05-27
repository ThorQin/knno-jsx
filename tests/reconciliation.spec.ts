/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signalArray, mountReactiveList } from '../src/signal-array.js';
import { signal, effect } from '../src/signal.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('Reconciliation - DOM integration', () => {
	describe('Reference mode (no keyFn)', () => {
		test('mountReactiveList renders initial items', () => {
			useContext(dom.window as any, () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'b', 'c']);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item();
					return li;
				});

				mountReactiveList(parent, list);

				// Should have 3 li elements (plus comment anchors)
				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(3);
				expect(lis[0].textContent).toBe('a');
				expect(lis[1].textContent).toBe('b');
				expect(lis[2].textContent).toBe('c');
			});
		});

		test('push adds DOM elements', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'b']);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item();
					return li;
				});

				mountReactiveList(parent, list);
				expect(parent.querySelectorAll('li').length).toBe(2);

				items.push('c');
				await new Promise(resolve => setTimeout(resolve, 0));

				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(3);
				expect(lis[2].textContent).toBe('c');
			});
		});

		test('pop removes DOM elements', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'b', 'c']);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item();
					return li;
				});

				mountReactiveList(parent, list);
				expect(parent.querySelectorAll('li').length).toBe(3);

				items.pop();
				await new Promise(resolve => setTimeout(resolve, 0));

				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(2);
				expect(lis[0].textContent).toBe('a');
				expect(lis[1].textContent).toBe('b');
			});
		});

		test('splice removes DOM elements', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'b', 'c', 'd']);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item();
					return li;
				});

				mountReactiveList(parent, list);

				items.splice(1, 2); // Remove 'b' and 'c'
				await new Promise(resolve => setTimeout(resolve, 0));

				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(2);
				expect(lis[0].textContent).toBe('a');
				expect(lis[1].textContent).toBe('d');
			});
		});

		test('delete one item then delete another - indexGetter correctness', async () => {
			// This is the bug we fixed: after deleting 'a', deleting 'b' failed
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'b']);

				const list = items.map((item, index) => {
					const li = document.createElement('li');
					const btn = document.createElement('button');
					btn.textContent = 'x';
					btn.onclick = () => items.splice(index(), 1);
					li.appendChild(document.createTextNode(item()));
					li.appendChild(btn);
					return li;
				});

				mountReactiveList(parent, list);
				expect(parent.querySelectorAll('li').length).toBe(2);

				// Delete 'a' (first item)
				const firstBtn = parent.querySelector('button')!;
				firstBtn.click();
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(parent.querySelectorAll('li').length).toBe(1);
				expect(items.get()).toEqual(['b']);

				// Delete 'b' (now the only item)
				const remainingBtn = parent.querySelector('button')!;
				remainingBtn.click();
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(parent.querySelectorAll('li').length).toBe(0);
				expect(items.get()).toEqual([]);
			});
		});

		test('duplicate values - delete works correctly', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'a', 'b']);

				const list = items.map((item, index) => {
					const li = document.createElement('li');
					li.textContent = item();
					li.dataset.index = String(index());
					return li;
				});

				mountReactiveList(parent, list);
				expect(parent.querySelectorAll('li').length).toBe(3);

				// Remove first 'a'
				items.splice(0, 1);
				await new Promise(resolve => setTimeout(resolve, 0));

				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(2);
				expect(items.get()).toEqual(['a', 'b']);
			});
		});

		test('clear all items removes all DOM elements', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(['a', 'b', 'c']);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item();
					return li;
				});

				mountReactiveList(parent, list);
				expect(parent.querySelectorAll('li').length).toBe(3);

				items.splice(0, items.length());
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(parent.querySelectorAll('li').length).toBe(0);
				expect(items.get()).toEqual([]);
			});
		});
	});

	describe('Keyed mode (with keyFn)', () => {
		test('mountReactiveList renders with keys', () => {
			useContext(dom.window as any, () => {
				const parent = document.createElement('ul');
				const items = signalArray(
					[{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }],
					(item) => item.id
				);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item().name;
					return li;
				});

				mountReactiveList(parent, list);

				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(2);
				expect(lis[0].textContent).toBe('Alice');
				expect(lis[1].textContent).toBe('Bob');
			});
		});

		test('keyed reorder preserves DOM nodes', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(
					[{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }, { id: 3, name: 'Charlie' }],
					(item) => item.id
				);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item().name;
					return li;
				});

				mountReactiveList(parent, list);

				const lisBefore = parent.querySelectorAll('li');
				expect(lisBefore[0].textContent).toBe('Alice');
				expect(lisBefore[1].textContent).toBe('Bob');
				expect(lisBefore[2].textContent).toBe('Charlie');

				// Move first item to end
				const first = items.get()[0];
				items.splice(0, 1);
				items.push(first);
				await new Promise(resolve => setTimeout(resolve, 0));

				const lisAfter = parent.querySelectorAll('li');
				expect(lisAfter.length).toBe(3);
				expect(lisAfter[0].textContent).toBe('Bob');
				expect(lisAfter[1].textContent).toBe('Charlie');
				expect(lisAfter[2].textContent).toBe('Alice');
			});
		});

		test('keyed delete preserves other DOM nodes', async () => {
			await useContext(dom.window as any, async () => {
				const parent = document.createElement('ul');
				const items = signalArray(
					[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }],
					(item) => item.id
				);

				const list = items.map((item) => {
					const li = document.createElement('li');
					li.textContent = item().name;
					return li;
				});

				mountReactiveList(parent, list);

				// Delete middle item
				items.splice(1, 1);
				await new Promise(resolve => setTimeout(resolve, 0));

				const lis = parent.querySelectorAll('li');
				expect(lis.length).toBe(2);
				expect(lis[0].textContent).toBe('a');
				expect(lis[1].textContent).toBe('c');
			});
		});
	});
});

describe('SignalArray API', () => {
	describe('Basic operations', () => {
		test('Create empty array', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray<number>([]);
				expect(arr.get()).toEqual([]);
				expect(arr.length()).toBe(0);
			});
		});

		test('Create array with initial values', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				expect(arr.get()).toEqual([1, 2, 3]);
				expect(arr.length()).toBe(3);
			});
		});

		test('at() returns correct value', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray(['a', 'b', 'c']);
				expect(arr.at(0)).toBe('a');
				expect(arr.at(1)).toBe('b');
				expect(arr.at(2)).toBe('c');
			});
		});

		test('set() updates value at index', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				arr.set(1, 20);
				expect(arr.get()).toEqual([1, 20, 3]);
			});
		});

		test('Iterator works', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const items: number[] = [];
				for (const item of arr) {
					items.push(item);
				}
				expect(items).toEqual([1, 2, 3]);
			});
		});
	});

	describe('Mutation methods', () => {
		test('push() adds items and returns new length', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2]);
				const newLength = arr.push(3, 4);
				expect(arr.get()).toEqual([1, 2, 3, 4]);
				expect(newLength).toBe(4);
				expect(arr.length()).toBe(4);
			});
		});

		test('pop() removes and returns last item', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const removed = arr.pop();
				expect(removed).toBe(3);
				expect(arr.get()).toEqual([1, 2]);
			});
		});

		test('pop() on empty array returns undefined', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray<number>([]);
				expect(arr.pop()).toBeUndefined();
			});
		});

		test('shift() removes and returns first item', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const removed = arr.shift();
				expect(removed).toBe(1);
				expect(arr.get()).toEqual([2, 3]);
			});
		});

		test('unshift() adds items to beginning', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([3, 4]);
				const newLength = arr.unshift(1, 2);
				expect(arr.get()).toEqual([1, 2, 3, 4]);
				expect(newLength).toBe(4);
			});
		});

		test('splice() removes and returns removed items', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3, 4, 5]);
				const removed = arr.splice(1, 2);
				expect(removed).toEqual([2, 3]);
				expect(arr.get()).toEqual([1, 4, 5]);
			});
		});

		test('splice() inserts items at index', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 5]);
				arr.splice(1, 0, 2, 3, 4);
				expect(arr.get()).toEqual([1, 2, 3, 4, 5]);
			});
		});

		test('splice() replaces items', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const removed = arr.splice(1, 1, 20);
				expect(removed).toEqual([2]);
				expect(arr.get()).toEqual([1, 20, 3]);
			});
		});
	});

	describe('Structure change tracking', () => {
		test('length() tracks changes', async () => {
			await useContext(dom.window as any, async () => {
				const arr = signalArray([1, 2, 3]);
				let length = 0;

				const dispose = effect(() => {
					length = arr.length();
				});

				expect(length).toBe(3);

				arr.push(4);
				await new Promise(resolve => setTimeout(resolve, 0));
				expect(length).toBe(4);

				arr.pop();
				await new Promise(resolve => setTimeout(resolve, 0));
				expect(length).toBe(3);

				dispose();
			});
		});

		test('get() returns independent snapshot', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const snapshot = arr.get();

				arr.push(4);
				expect(snapshot).toEqual([1, 2, 3]); // Unchanged
				expect(arr.get()).toEqual([1, 2, 3, 4]);
			});
		});
	});

	describe('Key function', () => {
		test('getKey returns index by default', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([10, 20, 30]);
				expect(arr._getKey(0)).toBe(0);
				expect(arr._getKey(1)).toBe(1);
				expect(arr._getKey(2)).toBe(2);
			});
		});

		test('getKey returns custom key', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray(
					[{ id: 1, name: 'a' }, { id: 2, name: 'b' }],
					(item) => item.id
				);
				expect(arr._getKey(0)).toBe(1);
				expect(arr._getKey(1)).toBe(2);
			});
		});

		test('hasKeyFn returns correct value', () => {
			useContext(dom.window as any, () => {
				expect(signalArray([1, 2, 3]).hasKeyFn()).toBe(false);
				expect(signalArray([1, 2, 3], (x) => x).hasKeyFn()).toBe(true);
			});
		});
	});
});
