import { describe, expect, test } from 'vitest';
import { JSDOM } from 'jsdom';
import { signal, track, updateDOM, flushExecutionQueue } from '../src/signal/signal';
import { useWindowContext } from '../src/window-context-node';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('updateDOM 缺陷 1: 快速路径缺少 parentNode 检查', () => {
	test('文本节点被外部移除后，signal 文本更新应正常刷新 DOM', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub] = track(parent, () => 'Hello');

			updateDOM(sub, 'Hello');
			expect(parent.textContent).toBe('Hello');

			const textNode = sub._domNodes[0];
			textNode.parentNode!.removeChild(textNode);
			expect(parent.textContent).toBe('');

			updateDOM(sub, 'World');
			expect(parent.textContent).toBe('World');
		});
	});

	test('文本节点被外部移除后，数字值更新应正常刷新；布尔值则不渲染', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub] = track(parent, () => 42);

			updateDOM(sub, 42);
			expect(parent.textContent).toBe('42');

			sub._domNodes[0].parentNode!.removeChild(sub._domNodes[0]);
			updateDOM(sub, 100);
			expect(parent.textContent).toBe('100');

			// 布尔：新契约 = children 里的布尔**不渲染**（不再变成字面 "true"/"false"）
			// 见 tests/boolean-children.spec.tsx —— 这里顺带钉住 updateDOM 这一层
			sub._domNodes[0].parentNode?.removeChild(sub._domNodes[0]);
			updateDOM(sub, true);
			expect(parent.textContent).toBe('');
		});
	});
});

describe('updateDOM 缺陷 2: 旧节点游离时 _domNodes 未清理', () => {
	test('元素节点被外部移除后，非快速路径更新应正确替换', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const oldSpan = document.createElement('span');
			oldSpan.textContent = 'old';
			const [sub] = track(parent, () => oldSpan);

			updateDOM(sub, oldSpan);
			expect(parent.children.length).toBe(1);

			oldSpan.parentNode!.removeChild(oldSpan);
			expect(parent.children.length).toBe(0);

			const newSpan = document.createElement('span');
			newSpan.textContent = 'new';
			updateDOM(sub, newSpan);

			expect(parent.children.length).toBe(1);
			expect(parent.children[0].textContent).toBe('new');
		});
	});

	test('_domNodes 引用清理后，后续文本更新应恢复正常（级联效应）', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub] = track(parent, () => 'initial');

			updateDOM(sub, 'initial');
			expect(parent.textContent).toBe('initial');

			sub._domNodes[0].parentNode!.removeChild(sub._domNodes[0]);

			const span = document.createElement('span');
			span.textContent = 'element';
			updateDOM(sub, span);

			updateDOM(sub, 'text after element');
			expect(parent.textContent).toBe('text after element');
		});
	});

	test('级联失效已修复：signal 触发更新后 DOM 能自愈', () => {
		useWindowContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal('first');
			const [sub] = track(parent, () => getter());

			updateDOM(sub, 'first');
			expect(parent.textContent).toBe('first');

			sub._domNodes[0].parentNode!.removeChild(sub._domNodes[0]);

			setter('second');
			flushExecutionQueue();
			expect(parent.textContent).toBe('second');

			setter('third');
			flushExecutionQueue();
			expect(parent.textContent).toBe('third');
		});
	});
});
