import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { signal, render, h } from '@knno/jsx';
import { Route, Router, navigate, path, pathParams, routeMeta, breadcrumbs, _resetModuleState } from '../src/index';

const tick = () => new Promise(r => setTimeout(r, 0));

/** 把 Router 挂进一个订阅了 theme 信号的响应式子树下 → setTheme 会触发 Router 整体重建 */
function mountRebuildableRouter(host: HTMLElement, routes: unknown, opts?: { mode?: 'hash' | 'history' }) {
	const [theme, setTheme] = signal<'light' | 'dark'>('light');
	render(() => (
		h('div', null,
			() => h('div', null,
				theme(),
				() => h(Router, opts, routes),
			),
		)
	), host);
	return { setTheme };
}

describe('Router rebuilt in-place by parent signal (regression)', () => {
	let originalHash: string;
	let host: HTMLDivElement;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
		host = document.createElement('div');
		document.body.appendChild(host);
	});

	afterEach(() => {
		location.hash = originalHash;
		document.body.removeChild(host);
	});

	it('rebuild: no duplicate warning, no listener leak', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const addSpy = vi.spyOn(window, 'addEventListener');
		const removeSpy = vi.spyOn(window, 'removeEventListener');

		const routes = h(Route, { path: '/', element: () => 'home' });
		const { setTheme } = mountRebuildableRouter(host, routes);
		await tick();

		const addsAfterMount = addSpy.mock.calls.length; // 1（router#1 的 popstate）
		expect(addsAfterMount).toBe(1);

		// 连续重建 3 次
		for (let i = 0; i < 3; i++) {
			setTheme(i % 2 === 0 ? 'dark' : 'light');
			await tick();
		}

		const adds = addSpy.mock.calls.length;
		const removes = removeSpy.mock.calls.length;
		console.log('adds:', adds, 'removes:', removes);
		expect(adds - removes).toBe(1); // 只有当前 router 的 1 个活跃监听，旧监听全部释放
		expect(host.querySelectorAll('router-host').length).toBe(1);
		expect(warn).not.toHaveBeenCalled();

		warn.mockRestore();
		addSpy.mockRestore();
		removeSpy.mockRestore();
	});

	it('rebuild: navigation still works — guards run, state updates, content switches', async () => {
		const guard = vi.fn();
		const routes = h(Route, { path: '/', element: () => 'HOME' });
		const { setTheme } = mountRebuildableRouter(host, routes, { beforeEach: guard });
		await tick();
		expect(host.textContent).toContain('HOME');

		setTheme('dark'); // 重建
		await tick();
		expect(host.textContent).toContain('HOME');

		navigate('/about'); // 走新实例的完整 navigate（守卫 + 状态）
		await tick();
		expect(guard).toHaveBeenCalledWith('/about', '/');
		expect(path()).toBe('/about');
		expect(host.textContent).not.toContain('HOME'); // /about 无匹配路由 → 渲染空（正确）

		// 回到首页，内容仍在
		navigate('/');
		await tick();
		expect(path()).toBe('/');
		expect(host.textContent).toContain('HOME');
	});

	it('rebuild: history mode navigation works (pushState path)', async () => {
		const origPath = window.location.pathname;
		try {
			history.replaceState(null, '', '/');
			const routes = h(Route, { path: '/', element: () => 'HOME' });
			const { setTheme } = mountRebuildableRouter(host, routes, { mode: 'history' });
			await tick();
			expect(host.textContent).toContain('HOME');

			setTheme('dark');
			await tick();

			navigate('/about');
			await tick();
			expect(path()).toBe('/about');
			expect(window.location.pathname).toBe('/about');
		} finally {
			history.pushState(null, '', origPath);
		}
	});

	it('rebuild: reactive helpers (pathParams / routeMeta / breadcrumbs) stay live', async () => {
		const routes = h(Route, { path: '/users/:id', element: () => 'USER', meta: { needsAuth: true }, title: 'U' });
		const { setTheme } = mountRebuildableRouter(host, routes);
		await tick();

		location.hash = '#/users/42';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();
		expect(pathParams().id).toBe('42');

		setTheme('dark'); // 重建
		await tick();

		expect(path()).toBe('/users/42');
		expect(pathParams().id).toBe('42');
		expect(routeMeta().needsAuth).toBe(true);
		expect(breadcrumbs().length).toBeGreaterThan(0);

		// 重建后再导航
		location.hash = '#/users/99';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();
		expect(pathParams().id).toBe('99');
	});

	it('destroy: unmount still cleans listeners + module state', async () => {
		const removeSpy = vi.spyOn(window, 'removeEventListener');
		const routes = h(Route, { path: '/', element: () => 'home' });
		const destroy = render(() => h(Router, null, routes), host);
		await tick();
		expect(path()).toBe('/');

		destroy();
		await tick();
		expect(removeSpy.mock.calls.length).toBeGreaterThan(0); // 监听已释放
		expect(path()).toBe('/'); // 模块状态被清 → 回退默认
		removeSpy.mockRestore();
	});

	it('two truly simultaneous routers still warn', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const h2 = document.createElement('div');
		document.body.appendChild(h2);
		const routes = h(Route, { path: '/', element: () => 'home' });
		try {
			render(() => h(Router, null, routes), host);
			render(() => h(Router, null, routes), h2);
			await tick();
			expect(warn).toHaveBeenCalledWith(expect.stringContaining('Only one <Router>'));
		} finally {
			warn.mockRestore();
			document.body.removeChild(h2);
		}
	});
});
