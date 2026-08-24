/** @jsxImportSource @knno/jsx */
import { describe, expect, test } from 'vitest';
import { JSDOM } from 'jsdom';
import { Component, keepAlive, render, signal } from '@knno/jsx';
import { useWindowContext } from '../src/window-context-node.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });
const tick = () => new Promise<void>((r) => queueMicrotask(r));

/**
 * ref cleanup 机制（重构后）行为验证：
 * - 注册表路由：订阅 / 行级 / rootRenderCtx
 * - 嵌套元素 cleanup（原 bug：只清理 _domNodes 顶层）
 * - 订阅重跑、keepAlive 恢复、render destroy、组件实例 ref、幽灵订阅隔离、非函数返回值
 */
describe('ref cleanup', () => {
	test('nested ref cleanup fires when conditional branch is removed', async () => {
		useWindowContext(dom.window as any, async () => {
			const [show, setShow] = signal(true);
			const log: string[] = [];
			const c = document.createElement('div');

			const destroy = render(
				() => (
					<div>
						{() =>
							show() ? (
								<div>
									{/* 嵌套元素：重构前只清 _domNodes 顶层（外层 div），span 的 cleanup 永不触发 */}
									<span ref={() => () => log.push('nested-cleanup')} />
								</div>
							) : (
								''
							)
						}
					</div>
				),
				c,
			);

			expect(c.querySelector('span')).not.toBeNull();

			setShow(false);
			await tick();

			expect(c.querySelector('span')).toBeNull();
			expect(log).toEqual(['nested-cleanup']);
			destroy();
		});
	});

	test('subscription re-run: old cleanup fires, ref re-invoked, new cleanup registered', async () => {
		useWindowContext(dom.window as any, async () => {
			const [n, setN] = signal(1);
			const log: string[] = [];
			let refCalls = 0;
			const c = document.createElement('div');

			const destroy = render(
				() => (
					<div>
						{() => {
							const cur = n(); // 函数 child 依赖 n → 订阅重跑
							return (
								<span
									ref={() => {
										refCalls++;
										return () => log.push('cleanup:' + cur);
									}}
								/>
							);
						}}
					</div>
				),
				c,
			);

			expect(refCalls).toBe(1);

			setN(2);
			await tick();

			// 重跑：cleanupSubscription 先触发旧 cleanup（闭包 cur=1），fn 重跑 ref 重调注册新
			expect(refCalls).toBe(2);
			expect(log).toEqual(['cleanup:1']);

			destroy();
			expect(log).toEqual(['cleanup:1', 'cleanup:2']);
		});
	});

	test('keepAlive restore: old cleanup fires, ref re-invoked, new cleanup registered', async () => {
		useWindowContext(dom.window as any, async () => {
			const [show, setShow] = signal(true);
			const log: string[] = [];
			const c = document.createElement('div');

			const destroy = render(
				() => (
					<div>
						{() =>
							show()
								? (keepAlive('ka', () => (
										<span ref={() => () => log.push('ka-cleanup')} />
									))() as any)
								: ''
						}
					</div>
				),
				c,
			);

			expect(c.querySelector('span')).not.toBeNull();

			setShow(false);
			await tick();
			expect(c.querySelector('span')).toBeNull();

			// 缓存命中恢复：订阅复用、元素重建 → cleanupSubscription(cached) 触发旧 cleanup，ref 重调注册新
			setShow(true);
			await tick();
			expect(c.querySelector('span')).not.toBeNull();
			expect(log).toEqual(['ka-cleanup']);

			// 销毁触发恢复时新注册的 cleanup
			destroy();
			expect(log).toEqual(['ka-cleanup', 'ka-cleanup']);
		});
	});

	test('render destroy: top-level element cleanup fires via rootCtx', () => {
		useWindowContext(dom.window as any, () => {
			const log: string[] = [];
			const c = document.createElement('div');

			const destroy = render(() => <div ref={() => () => log.push('root-cleanup')} />, c);
			destroy();

			expect(log).toEqual(['root-cleanup']);
		});
	});

	test('component instance ref cleanup fires on subscription destroy', () => {
		useWindowContext(dom.window as any, () => {
			class Box extends Component {
				render() {
					return <div class="box" />;
				}
			}
			const log: string[] = [];
			const c = document.createElement('div');

			// 组件在函数 child（子订阅）内创建 → ref cleanup 注册到子订阅
			const destroy = render(
				() => (
					<div>
						{() => <Box ref={() => () => log.push('comp-cleanup')} />}
					</div>
				),
				c,
			);
			destroy();

			expect(log).toEqual(['comp-cleanup']);
		});
	});

	test('ref reading signal does not create ghost subscription', async () => {
		useWindowContext(dom.window as any, async () => {
			const [n, setN] = signal(1);
			let refCalls = 0;
			const c = document.createElement('div');

			const destroy = render(
				() => (
					<div>
						{() => (
							<span
								ref={() => {
									refCalls++;
									void n(); // pushTracking(null) 隔离：ref 内读信号不产生订阅依赖
									return undefined;
								}}
							/>
						)}
					</div>
				),
				c,
			);

			expect(refCalls).toBe(1);

			setN(2);
			await tick();

			// 无幽灵订阅：订阅不依赖 n → 不重跑 → ref 不重调
			expect(refCalls).toBe(1);
			destroy();
		});
	});

	test('non-function ref return value is ignored', () => {
		useWindowContext(dom.window as any, () => {
			const c = document.createElement('div');
			const destroy = render(() => <div ref={() => 'not-a-function' as any} />, c);
			expect(() => destroy()).not.toThrow();
		});
	});
});
