/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { flushExecutionQueue, track } from '../src/signal/signal.js';
import { arraySignal, each } from '../src/signal/array-signal.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

function renderEach<T>(parent: Element, getter: () => T[], renderItem: (item: T, index: number, oldNode?: Node) => Node): void {
	const renderFn = each(getter, renderItem);
	track(parent, renderFn);
}

describe('Reconciliation - each() DOM management', () => {
	describe('Initial render', () => {
		test('each renders all items on first call', () => {
			useWindowContext(dom.window as any, () => {
				const [list] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list] = arraySignal<string[]>([]);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c', 'd']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c', 'd', 'e']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal<Item>([{ id: 1, v: 'a' }, { id: 2, v: 'b' }, { id: 3, v: 'c' }]);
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
			useWindowContext(dom.window as any, () => {
				const [list, setList] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, setList] = arraySignal<string[]>([]);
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
			useWindowContext(dom.window as any, () => {
				const [list, setList] = arraySignal(['a', 'b']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a', 'b', 'c']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['a']);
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
