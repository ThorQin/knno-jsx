/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { flushExecutionQueue, track } from '../src/signal/signal.js';
import { arraySignal, each, reconcile } from '../src/signal/array-signal.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('arrayEditor.move', () => {
	describe('Single element move', () => {
		test('move single element forward', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3, 4, 5]);

				editor.move(1, 3); // 把索引1的元素移动到索引3
				expect(getter()).toEqual([1, 3, 4, 2, 5]);
			});
		});

		test('move single element backward', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3, 4, 5]);

				editor.move(3, 1); // 把索引3的元素移动到索引1
				expect(getter()).toEqual([1, 4, 2, 3, 5]);
			});
		});

		test('move first element to end', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.move(0, 2); // 把第一个元素移动到最后
				expect(getter()).toEqual([2, 3, 1]);
			});
		});

		test('move last element to beginning', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.move(2, 0); // 把最后一个元素移动到开头
				expect(getter()).toEqual([3, 1, 2]);
			});
		});

		test('move element to same position', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.move(1, 1); // 移动到同一位置
				expect(getter()).toEqual([1, 2, 3]);
			});
		});
	});

	describe('Multiple elements move', () => {
		test('move multiple elements forward', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3, 4, 5]);

				editor.move(0, 3, 2); // 把索引0、1的两个元素移动到索引3
				expect(getter()).toEqual([3, 4, 5, 1, 2]);
			});
		});

		test('move multiple elements backward', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3, 4, 5]);

				editor.move(2, 0, 3); // 把索引2、3、4的三个元素移动到索引0
				expect(getter()).toEqual([3, 4, 5, 1, 2]);
			});
		});

		test('move all elements', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.move(0, 0, 3); // 移动所有元素到同一位置
				expect(getter()).toEqual([1, 2, 3]);
			});
		});

		test('move single element with count=1', () => {
			useWindowContext(dom.window as any, () => {
				const [getter, , editor] = arraySignal([1, 2, 3]);

				editor.move(1, 0, 1); // 等同于 move(1, 0)
				expect(getter()).toEqual([2, 1, 3]);
			});
		});
	});

	describe('DOM move', () => {
		test('move updates DOM order', () => {
			useWindowContext(dom.window as any, () => {
				const [data, , editor] = arraySignal([1, 2, 3, 4, 5]);
				const parent = document.createElement('ul');

				// 渲染列表
				const renderFn = each(data, (item) => {
					const li = document.createElement('li');
					li.textContent = String(item);
					return li;
				});
				track(parent, renderFn);

				// 验证初始顺序
				expect(parent.children.length).toBe(5);
				expect(Array.from(parent.children).map(c => c.textContent)).toEqual(['1', '2', '3', '4', '5']);

				// 移动元素
				editor.move(1, 3);
				flushExecutionQueue();

				// 验证 DOM 更新后的顺序
				expect(Array.from(parent.children).map(c => c.textContent)).toEqual(['1', '3', '4', '2', '5']);
			});
		});

		test('move preserves DOM node references', () => {
			useWindowContext(dom.window as any, () => {
				const [data, , editor] = arraySignal([1, 2, 3]);
				const parent = document.createElement('ul');

				// 渲染列表
				const renderFn = each(data, (item) => {
					const li = document.createElement('li');
					li.textContent = String(item);
					return li;
				});
				track(parent, renderFn);

				// 保存原始节点引用
				const originalNodes = Array.from(parent.children);

				// 移动元素
				editor.move(0, 2);
				flushExecutionQueue();

				// 验证节点引用被保留（移动而非重建）
				expect(parent.children[0]).toBe(originalNodes[1]);
				expect(parent.children[1]).toBe(originalNodes[2]);
				expect(parent.children[2]).toBe(originalNodes[0]);
			});
		});
	});
});

describe('reconcile', () => {
	test('basic reconciliation with moves', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }],
				(item) => item.id
			);

			// 重新排序
			setData([{ id: 3, name: 'c' }, { id: 1, name: 'a' }, { id: 2, name: 'b' }]);

			const result = data();
			expect(result.map(item => item.id)).toEqual([3, 1, 2]);
		});
	});

	test('reconciliation with additions', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }],
				(item) => item.id
			);

			// 添加新元素
			setData([{ id: 1, name: 'a' }, { id: 3, name: 'c' }, { id: 2, name: 'b' }]);

			const result = data();
			expect(result.map(item => item.id)).toEqual([1, 3, 2]);
		});
	});

	test('reconciliation with removals', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }],
				(item) => item.id
			);

			// 删除元素
			setData([{ id: 1, name: 'a' }, { id: 3, name: 'c' }]);

			const result = data();
			expect(result.map(item => item.id)).toEqual([1, 3]);
		});
	});

	test('reconciliation with updates', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }],
				(item) => item.id
			);

			// 更新元素
			setData([{ id: 1, name: 'A' }, { id: 2, name: 'B' }]);

			const result = data();
			expect(result[0].name).toBe('A');
			expect(result[1].name).toBe('B');
		});
	});

	test('reconciliation with mixed operations', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }, { id: 4, name: 'd' }],
				(item) => item.id
			);

			// 混合操作：删除2，移动3到前面，添加5，更新1
			setData([{ id: 3, name: 'c' }, { id: 1, name: 'A' }, { id: 4, name: 'd' }, { id: 5, name: 'e' }]);

			const result = data();
			expect(result.map(item => item.id)).toEqual([3, 1, 4, 5]);
			expect(result.find(item => item.id === 1)?.name).toBe('A');
			expect(result.find(item => item.id === 5)?.name).toBe('e');
		});
	});

	test('reconciliation preserves DOM nodes for moved items', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }, { id: 3, name: 'c' }],
				(item) => item.id
			);
			const parent = document.createElement('ul');

			// 渲染列表
			const renderFn = each(data, (item) => {
				const li = document.createElement('li');
				li.textContent = item.name;
				return li;
			});
			track(parent, renderFn);

			// 保存原始节点引用
			const originalNodes = Array.from(parent.children);

			// 重新排序
			setData([{ id: 3, name: 'c' }, { id: 1, name: 'a' }, { id: 2, name: 'b' }]);
			flushExecutionQueue();

			// 验证节点顺序正确
			expect(parent.children.length).toBe(3);
			expect(Array.from(parent.children).map(c => c.textContent)).toEqual(['c', 'a', 'b']);

			// 验证节点引用被保留（移动而非重建）
			// id:3 的节点（原来在索引2）应该被移动到索引0
			// id:1 的节点（原来在索引0）应该被移动到索引1
			// id:2 的节点（原来在索引1）应该被移动到索引2
			expect(parent.children[0]).toBe(originalNodes[2]); // id:3
			expect(parent.children[1]).toBe(originalNodes[0]); // id:1
			expect(parent.children[2]).toBe(originalNodes[1]); // id:2
		});
	});

	test('reconciliation without key function does full replace', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData] = arraySignal([1, 2, 3]);

			// 没有 key 函数，全量替换
			setData([4, 5, 6]);

			const result = data();
			expect(result).toEqual([4, 5, 6]);
		});
	});
});

describe('Integration: editor + reconcile', () => {
	test('editor operations work after reconcile', () => {
		useWindowContext(dom.window as any, () => {
			const [data, setData, editor] = arraySignal(
				[{ id: 1, name: 'a' }, { id: 2, name: 'b' }],
				(item) => item.id
			);

			// 使用 reconcile
			setData([{ id: 2, name: 'b' }, { id: 1, name: 'a' }]);
			expect(data().map(item => item.id)).toEqual([2, 1]);

			// 使用 editor
			editor.push({ id: 3, name: 'c' });
			expect(data().map(item => item.id)).toEqual([2, 1, 3]);

			editor.move(0, 2);
			expect(data().map(item => item.id)).toEqual([1, 3, 2]);
		});
	});
});
