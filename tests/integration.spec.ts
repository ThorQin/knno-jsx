/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signal, pushOwner, popOwner, flushExecutionQueue, track } from '../src/signal.js';
import { ListEditor, each } from '../src/list-manager.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

function renderEach<T>(parent: Element, getter: () => T[], renderItem: (item: T, index: number, oldNode?: Node) => Node): void {
	pushOwner(parent);
	const renderFn = each(getter, renderItem);
	track(parent, renderFn);
	popOwner();
}

describe('Integration - signal + ListEditor + each', () => {
	describe('Basic list rendering', () => {
		test('Render list from signal with ListEditor', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['Apple', 'Banana', 'Cherry'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				expect(ul.children.length).toBe(3);
				expect(ul.children[0].textContent).toBe('Apple');
				expect(ul.children[1].textContent).toBe('Banana');
				expect(ul.children[2].textContent).toBe('Cherry');
			});
		});

		test('Push adds element to DOM', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['Apple', 'Banana'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('Cherry');
				flushExecutionQueue();

				expect(ul.children.length).toBe(3);
				expect(ul.children[2].textContent).toBe('Cherry');
			});
		});

		test('Remove removes element from DOM', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['Apple', 'Banana', 'Cherry'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.remove(1, 1);
				flushExecutionQueue();

				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('Apple');
				expect(ul.children[1].textContent).toBe('Cherry');
			});
		});

		test('Update replaces element in DOM', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['Apple', 'Banana', 'Cherry'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.update(1, 'Blueberry');
				flushExecutionQueue();

				expect(ul.children.length).toBe(3);
				expect(ul.children[1].textContent).toBe('Blueberry');
			});
		});

		test('Pop removes last element from DOM', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['Apple', 'Banana', 'Cherry'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.pop();
				flushExecutionQueue();

				expect(ul.children.length).toBe(2);
				expect(ul.children[1].textContent).toBe('Banana');
			});
		});

		test('Insert adds element at specific index', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['Apple', 'Cherry'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.insert(1, 'Banana');
				flushExecutionQueue();

				expect(ul.children.length).toBe(3);
				expect(ul.children[0].textContent).toBe('Apple');
				expect(ul.children[1].textContent).toBe('Banana');
				expect(ul.children[2].textContent).toBe('Cherry');
			});
		});
	});

	describe('Multiple operations', () => {
		test('Push then remove maintains correct DOM', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['A', 'B'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('C');
				flushExecutionQueue();
				expect(ul.children.length).toBe(3);

				editor.remove(0, 1);
				flushExecutionQueue();
				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('B');
				expect(ul.children[1].textContent).toBe('C');
			});
		});

		test('Multiple pushes batch correctly', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['A'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('B');
				editor.push('C');
				editor.push('D');
				flushExecutionQueue();

				expect(ul.children.length).toBe(4);
				expect(ul.children[0].textContent).toBe('A');
				expect(ul.children[1].textContent).toBe('B');
				expect(ul.children[2].textContent).toBe('C');
				expect(ul.children[3].textContent).toBe('D');
			});
		});

		test('Full replace via setter triggers rebuild', () => {
			useContext(dom.window as any, () => {
				const [list, setList] = signal(['A', 'B', 'C'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				setList(['X', 'Y']);
				flushExecutionQueue();

				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('X');
				expect(ul.children[1].textContent).toBe('Y');
			});
		});
	});

	describe('Complex items', () => {
		test('List of objects with update', () => {
			useContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [list, , editor] = signal<Item>(
					[{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }],
					ListEditor,
				);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = `${item.id}: ${item.name}`;
					return li;
				});

				editor.update(1, { id: 2, name: 'Bobby' });
				flushExecutionQueue();

				expect(ul.children[1].textContent).toBe('2: Bobby');
			});
		});

		test('Pop multiple items', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['A', 'B', 'C', 'D'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.pop(2);
				flushExecutionQueue();

				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('A');
				expect(ul.children[1].textContent).toBe('B');
			});
		});

		test('Remove multiple items', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['A', 'B', 'C', 'D', 'E'], ListEditor);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.remove(1, 3);
				flushExecutionQueue();

				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('A');
				expect(ul.children[1].textContent).toBe('E');
			});
		});
	});
});
