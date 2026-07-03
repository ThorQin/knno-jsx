import { describe, expect, test } from 'vitest';
import { JSDOM } from 'jsdom';
import {
	signal, track, updateDOM, flushExecutionQueue, destroySubscription,
} from '../src/signal/signal';
import { useWindowContext } from '../src/window-context-node';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('valueToNodes 缺陷 3: 函数值创建的订阅 owner 为临时 DocumentFragment', () => {
	test('函数值在数组场景中创建的嵌套订阅能正常响应 signal 变化', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal('inner');

			const fnValue = () => getter();
			updateDOM(track(parent, () => ['prefix-', fnValue])[0], ['prefix-', fnValue]);
			expect(parent.textContent).toBe('prefix-inner');

			setter('updated');
			flushExecutionQueue();

			expect(parent.textContent).toBe('prefix-updated');
		});
	});

	test('多次信号更新后内容正确', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(0);

			// 使用 updateDOM 让 sub 有 DOM owner，从而 executeSubscription 能正确走 updateDOM
			const [sub] = track(parent, () => () => `count: ${getter()}`);
			const result = sub.fn({ changed: undefined, owner: parent, skipUpdateDOM: false });
			updateDOM(sub, result);
			expect(parent.textContent).toBe('count: 0');

			for (let i = 0; i < 5; i++) {
				setter(i + 1);
				flushExecutionQueue();
			}

			expect(parent.textContent).toBe('count: 5');
			expect(sub.children?.size ?? 0).toBe(1);
		});
	});

	test('destroy 外层订阅后，嵌套订阅应被清理（信号 Map 无泄漏）', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal('test');

			const [sub] = track(parent, () => () => getter());
			updateDOM(sub, () => getter());
			expect(parent.textContent).toBe('test');

			destroySubscription(sub);

			setter('after-destroy');
			flushExecutionQueue();

			// 嵌套订阅应已被清理，DOM 应保持 'test'
			expect(parent.textContent).toBe('test');
		});
	});

	test('函数值订阅应被正确追踪为外层订阅的子订阅', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter] = signal('check-owner');

			const [sub] = track(parent, () => () => getter());
			updateDOM(sub, () => getter());

			const hasChildren = (sub.children?.size ?? 0) > 0;

			// sub.children 应包含内层嵌套订阅
			expect(hasChildren).toBe(true);
		});
	});
});
