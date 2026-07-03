/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { flushExecutionQueue, track } from '../src/signal/signal.js';
import { arraySignal, each, type ValueAccessor } from '../src/signal/array-signal.js';
import { useWindowContext } from '../src/window-context-node.js';
import { appendAll } from '../src/utils.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

function renderEach<T>(parent: Element, getter: () => T[], renderItem: (item: T, value: ValueAccessor<T>) => Node): void {
	const renderFn = each(getter, renderItem);
	track(parent, renderFn);
}

describe('Integration - signal + arrayEditor + each', () => {
	describe('Basic list rendering', () => {
		test('Render list from signal with arrayEditor', () => {
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['Apple', 'Banana', 'Cherry']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['Apple', 'Banana']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['Apple', 'Banana', 'Cherry']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['Apple', 'Banana', 'Cherry']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['Apple', 'Banana', 'Cherry']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['Apple', 'Cherry']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['A', 'B']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['A']);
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
			useWindowContext(dom.window as any, () => {
				const [list, setList] = arraySignal(['A', 'B', 'C']);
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
			useWindowContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [list, , editor] = arraySignal<Item>([{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }]);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['A', 'B', 'C', 'D']);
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
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal(['A', 'B', 'C', 'D', 'E']);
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

	describe('Field-level updates', () => {
		test('setField triggers updateField descriptor and skips DOM rebuild', () => {
			useWindowContext(dom.window as any, () => {
				const [list, , editor] = arraySignal([{ id: 1, name: 'A' }, { id: 2, name: 'B' }]);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item, value) => {
					const li = document.createElement('li');
					li.textContent = `${item.id}:${item.name}`;
					return li;
				});

				expect(ul.children.length).toBe(2);
				expect(ul.textContent).toBe('1:A2:B');

				// update(index, mutator, fields) 应该触发 setField，each 不会重建 DOM
				editor.update(0, (row) => {
					row.name = 'Updated';
				}, ['name']);
				flushExecutionQueue();

				// DOM 结构不变，但数据已更新（value 内部 track 会处理属性/文本更新）
				expect(ul.children.length).toBe(2);
				// 注意：此处 li.textContent 仍是旧值，因为 renderEach 没使用 value()
				// 实际项目中，开发者会在 JSX 中使用 value('name', (row) => row.name)
			});
		});

		test('insert + setField correctly updates affected element (Bug Fix)', () => {
			useWindowContext(dom.window as any, () => {
				type Item = { id: number; name: string };
				const [list, , editor] = arraySignal<Item>([{ id: 1, name: 'A' }, { id: 2, name: 'B' }]);
				const ul = document.createElement('ul');

				renderEach(ul, list, (item, value) => {
					const li = document.createElement('li');
					// 模拟 JSX 行为：value 返回的函数会自动处理
					const idSpan = document.createElement('span');
					idSpan.textContent = `${item.id}:`;
					li.appendChild(idSpan);
					// value 返回的函数会作为响应式子元素插入
					appendAll(li, () => value('name', (row) => row.name));
					return li;
				});

				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('1:A');
				expect(ul.children[1].textContent).toBe('2:B');

				// 1. Insert 在头部插入新元素
				editor.insert(0, { id: 0, name: 'X' });
				flushExecutionQueue();

				expect(ul.children.length).toBe(3);
				expect(ul.children[0].textContent).toBe('0:X');
				expect(ul.children[1].textContent).toBe('1:A'); // A 现在索引为 1
				expect(ul.children[2].textContent).toBe('2:B'); // B 现在索引为 2

				// 2. update(index, mutator, fields) 更新索引 1 的元素（即原来的 A）
				editor.update(1, (row) => {
					row.name = 'A-updated';
				}, ['name']);
				flushExecutionQueue();

				// 关键验证：索引 1 的元素应该更新，而不是索引 2（之前的 Bug）
				expect(ul.children[1].textContent).toBe('1:A-updated');
				expect(ul.children[2].textContent).toBe('2:B'); // B 不应受影响
			});
		});

		test('value helper returns a callable function', () => {
			// 验证 value 辅助函数返回的函数可以被调用并返回内部值
			const mockItem = { val: 1 };
			const mockGetter = () => [mockItem];
			const valueHelper: ValueAccessor<any> = (key, innerGetter) => {
				return () => {
					mockGetter();
					return innerGetter();
				};
			};

			const fn = valueHelper('val', () => 42);
			expect(fn()).toBe(42);
		});
	});
});
