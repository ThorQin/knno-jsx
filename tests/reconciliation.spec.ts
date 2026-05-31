/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signal, pushOwner, popOwner, flushExecutionQueue, track } from '../src/signal.js';
import { arrayEditor, each } from '../src/array-signal.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

function renderEach<T>(parent: Element, getter: () => T[], renderItem: (item: T, index: number, oldNode?: Node) => Node): void {
	pushOwner(parent);
	const renderFn = each(getter, renderItem);
	track(parent, renderFn);
	popOwner();
}

describe('Reconciliation - each() DOM management', () => {
	describe('Initial render', () => {
		test('each renders all items on first call', () => {
			useContext(dom.window as any, () => {
				const [list] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				expect(parent.children.length).toBe(3);
				expect(parent.textContent).toBe('abc');
			});
		});

		test('each renders empty list correctly', () => {
			useContext(dom.window as any, () => {
				const [list] = signal<string[]>([], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				expect(parent.children.length).toBe(0);
			});
		});
	});

	describe('Push reconciliation', () => {
		test('push appends single node', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('c');
				flushExecutionQueue();

				expect(parent.children.length).toBe(3);
				expect(parent.children[2].textContent).toBe('c');
			});
		});

		test('multiple pushes append in order', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('b');
				editor.push('c');
				editor.push('d');
				flushExecutionQueue();

				expect(parent.children.length).toBe(4);
				expect(parent.textContent).toBe('abcd');
			});
		});
	});

	describe('Pop reconciliation', () => {
		test('pop removes last node', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.pop();
				flushExecutionQueue();

				expect(parent.children.length).toBe(2);
				expect(parent.textContent).toBe('ab');
			});
		});

		test('pop multiple removes from end', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c', 'd'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.pop(2);
				flushExecutionQueue();

				expect(parent.children.length).toBe(2);
				expect(parent.textContent).toBe('ab');
			});
		});
	});

	describe('Insert reconciliation', () => {
		test('insert adds node at correct position', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.insert(1, 'b');
				flushExecutionQueue();

				expect(parent.children.length).toBe(3);
				expect(parent.textContent).toBe('abc');
			});
		});

		test('insert at beginning', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.insert(0, 'a');
				flushExecutionQueue();

				expect(parent.textContent).toBe('abc');
			});
		});

		test('insert at end', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.insert(2, 'c');
				flushExecutionQueue();

				expect(parent.textContent).toBe('abc');
			});
		});
	});

	describe('Remove reconciliation', () => {
		test('remove deletes node at index', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.remove(1, 1);
				flushExecutionQueue();

				expect(parent.children.length).toBe(2);
				expect(parent.textContent).toBe('ac');
			});
		});

		test('remove multiple consecutive nodes', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c', 'd', 'e'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.remove(1, 3);
				flushExecutionQueue();

				expect(parent.children.length).toBe(2);
				expect(parent.textContent).toBe('ae');
			});
		});

		test('remove first node', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.remove(0, 1);
				flushExecutionQueue();

				expect(parent.textContent).toBe('bc');
			});
		});

		test('remove last node', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.remove(2, 1);
				flushExecutionQueue();

				expect(parent.textContent).toBe('ab');
			});
		});
	});

	describe('Update reconciliation', () => {
		test('update replaces node content', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.update(1, 'B');
				flushExecutionQueue();

				expect(parent.children.length).toBe(3);
				expect(parent.textContent).toBe('aBc');
			});
		});

		test('update preserves node order', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(
					[{ id: 1, v: 'a' }, { id: 2, v: 'b' }, { id: 3, v: 'c' }],
					arrayEditor(),
				);
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.dataset.id = String(item.id);
					li.textContent = item.v;
					return li;
				});

				editor.update(0, { id: 1, v: 'A' });
				flushExecutionQueue();

				expect(parent.children[0].dataset.id).toBe('1');
				expect(parent.children[0].textContent).toBe('A');
				expect(parent.children[1].dataset.id).toBe('2');
				expect(parent.children[2].dataset.id).toBe('3');
			});
		});
	});

	describe('Full replace reconciliation', () => {
		test('full replace rebuilds all nodes', () => {
			useContext(dom.window as any, () => {
				const [list, setList] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				setList(['x', 'y']);
				flushExecutionQueue();

				expect(parent.children.length).toBe(2);
				expect(parent.textContent).toBe('xy');
			});
		});

		test('full replace from empty to items', () => {
			useContext(dom.window as any, () => {
				const [list, setList] = signal<string[]>([], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				setList(['a', 'b']);
				flushExecutionQueue();

				expect(parent.children.length).toBe(2);
			});
		});

		test('full replace from items to empty', () => {
			useContext(dom.window as any, () => {
				const [list, setList] = signal(['a', 'b'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				setList([]);
				flushExecutionQueue();

				expect(parent.children.length).toBe(0);
			});
		});
	});

	describe('Mixed operations', () => {
		test('push then update', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('b');
				flushExecutionQueue();
				editor.update(0, 'A');
				flushExecutionQueue();

				expect(parent.textContent).toBe('Ab');
			});
		});

		test('insert then remove', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.insert(1, 'b');
				flushExecutionQueue();
				editor.remove(0, 1);
				flushExecutionQueue();

				expect(parent.textContent).toBe('bc');
			});
		});

		test('pop then push', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a', 'b', 'c'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.pop();
				flushExecutionQueue();
				editor.push('d');
				flushExecutionQueue();

				expect(parent.textContent).toBe('abd');
			});
		});

		test('complex sequence: push, update, remove, insert', () => {
			useContext(dom.window as any, () => {
				const [list, , editor] = signal(['a'], arrayEditor());
				const parent = document.createElement('ul');

				renderEach(parent, list, (item) => {
					const li = document.createElement('li');
					li.textContent = item;
					return li;
				});

				editor.push('b');
				flushExecutionQueue();
				editor.push('c');
				flushExecutionQueue();
				editor.update(1, 'B');
				flushExecutionQueue();
				editor.remove(0, 1);
				flushExecutionQueue();
				editor.insert(1, 'X');
				flushExecutionQueue();

				expect(parent.textContent).toBe('BXc');
			});
		});
	});
});
