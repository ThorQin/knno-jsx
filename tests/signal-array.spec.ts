/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signalArray, SignalArray } from '../src/signal-array.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('SignalArray', () => {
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
		test('push() adds items', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2]);
				const newLength = arr.push(3, 4);
				expect(arr.get()).toEqual([1, 2, 3, 4]);
				expect(newLength).toBe(4);
				expect(arr.length()).toBe(4);
			});
		});

		test('pop() removes last item', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const removed = arr.pop();
				expect(removed).toBe(3);
				expect(arr.get()).toEqual([1, 2]);
				expect(arr.length()).toBe(2);
			});
		});

		test('pop() on empty array returns undefined', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray<number>([]);
				const removed = arr.pop();
				expect(removed).toBeUndefined();
			});
		});

		test('shift() removes first item', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const removed = arr.shift();
				expect(removed).toBe(1);
				expect(arr.get()).toEqual([2, 3]);
			});
		});

		test('shift() on empty array returns undefined', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray<number>([]);
				const removed = arr.shift();
				expect(removed).toBeUndefined();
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

		test('splice() removes items', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3, 4, 5]);
				const removed = arr.splice(1, 2);
				expect(removed).toEqual([2, 3]);
				expect(arr.get()).toEqual([1, 4, 5]);
			});
		});

		test('splice() inserts items', () => {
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

		test('splice() removes from start to end', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3, 4, 5]);
				const removed = arr.splice(2);
				expect(removed).toEqual([3, 4, 5]);
				expect(arr.get()).toEqual([1, 2]);
			});
		});
	});

	describe('Structure change tracking', () => {
		test('length() tracks changes', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				expect(arr.length()).toBe(3);

				arr.push(4);
				expect(arr.length()).toBe(4);

				arr.pop();
				expect(arr.length()).toBe(3);
			});
		});

		test('get() returns snapshot', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const snapshot = arr.get();

				arr.push(4);
				expect(snapshot).toEqual([1, 2, 3]);
				expect(arr.get()).toEqual([1, 2, 3, 4]);
			});
		});
	});

	describe('map() for reactive lists', () => {
		test('map() returns ReactiveList', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				const mapped = arr.map((item) => item());
				expect(mapped).toBeDefined();
				expect(mapped._array).toBe(arr);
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
					(item, _) => item.id
				);
				expect(arr._getKey(0)).toBe(1);
				expect(arr._getKey(1)).toBe(2);
			});
		});

		test('getAllKeys returns all keys', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray(
					[{ id: 1 }, { id: 2 }, { id: 3 }],
					(item, _) => item.id
				);
				expect(arr._getAllKeys()).toEqual([1, 2, 3]);
			});
		});

		test('hasKeyFn returns true when key function provided', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3], (item) => item);
				expect(arr.hasKeyFn()).toBe(true);
			});
		});

		test('hasKeyFn returns false when no key function', () => {
			useContext(dom.window as any, () => {
				const arr = signalArray([1, 2, 3]);
				expect(arr.hasKeyFn()).toBe(false);
			});
		});
	});
});
