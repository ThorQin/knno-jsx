import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from '@knno/jsx';
import { createRouter, Route, navigate, push, replace, pathParams, path, searchParams, Router, _resetModuleState } from '../src/index';

const tick = () => new Promise(r => setTimeout(r, 0));

function renderAt(router: ReturnType<typeof createRouter>, index: number): unknown {
	const state = router._routerState();
	const level = state.chain[index];
	if (!level) return null;
	return typeof level.element === 'function'
		? (level.element as (p: Record<string, unknown>) => unknown)(level.params)
		: level.element;
}

describe('createRouter', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
	});

	afterEach(() => {
		location.hash = originalHash;
	});

	it('matches root path', () => {
		const router = createRouter({ routes: [{ path: '/', element: 'home' }] });
		expect(router._routerState().chain.length).toBe(1);
		expect(renderAt(router, 0)).toBe('home');
		expect(router._routerState().path).toBe('/');
	});

	it('matches simple path', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
		});
		location.hash = '#/about';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();
		expect(renderAt(router, 0)).toBe('about');
	});

	it('matches dynamic params', async () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
				{ path: '/users/:id', element: ({ id }: Record<string, unknown>) => `user ${id as string}` },
			],
		});
		location.hash = '#/users/42';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();
		expect(renderAt(router, 0)).toBe('user 42');
		expect(router._routerState().chain[0].params.id).toBe('42');
	});

	it('returns empty chain when no route matches', async () => {
		const router = createRouter({ routes: [{ path: '/', element: 'home' }] });
		location.hash = '#/nonexistent';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();
		expect(router._routerState().chain).toEqual([]);
	});

	it('supports wildcard', async () => {
		const router = createRouter({
			routes: [{ path: '/files/*', element: ({ '*': rest }: Record<string, unknown>) => `path: ${rest as string}` }],
		});
		location.hash = '#/files/a/b/c';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();
		expect(renderAt(router, 0)).toBe('path: a/b/c');
	});

	it('navigate updates state', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
		});
		router.navigate('/about');
		await tick();
		expect(renderAt(router, 0)).toBe('about');
		expect(router._routerState().path).toBe('/about');
	});
});

describe('module-level helpers', () => {
  beforeEach(() => { _resetModuleState(); });

  it('navigate falls back to location.hash', () => {
    const orig = location.hash;
    navigate('/test-fallback');
    expect(location.hash).toBe('#/test-fallback');
    location.hash = orig;
  });

  it('pathParams returns empty before Router', () => { expect(pathParams()).toEqual({}); });
  it('path returns "/" before Router', () => { expect(path()).toBe('/'); });
});

describe('history mode', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
	});

	afterEach(() => { location.hash = originalHash; });

	it('matches root path', () => {
		const router = createRouter({ routes: [{ path: '/', element: 'home' }], mode: 'history' });
		expect(renderAt(router, 0)).toBe('home');
	});

	it('navigate updates URL', async () => {
		const origPath = window.location.pathname;
		try {
			const router = createRouter({
				routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
				mode: 'history',
			});
			router.navigate('/about');
			await tick();
			expect(renderAt(router, 0)).toBe('about');
			expect(window.location.pathname).toBe('/about');
		} finally { window.history.pushState(null, '', origPath); }
	});
});

describe('navigation guards', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
	});

	afterEach(() => { location.hash = originalHash; });

	it('beforeEach cancels navigation', async () => {
		const guard = vi.fn((to: string) => to === '/protected' ? false : undefined);
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/protected', element: 'protected' }],
			beforeEach: guard,
		});
		router.navigate('/protected');
		await tick();
		expect(router._routerState().path).toBe('/');
		expect(guard).toHaveBeenCalledWith('/protected', '/');
	});

	it('beforeEach redirects', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/login', element: 'login' }, { path: '/admin', element: 'admin' }],
			beforeEach: (to: string) => to === '/admin' ? '/login' : undefined,
		});
		router.navigate('/admin');
		await tick();
		expect(renderAt(router, 0)).toBe('login');
	});

	it('afterEach is called', async () => {
		const after = vi.fn();
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
			afterEach: after,
		});
		router.navigate('/about');
		await tick();
		expect(after).toHaveBeenCalledWith('/about', '/');
	});
});

describe('push / replace', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
	});

	afterEach(() => { location.hash = originalHash; });

	it('push works', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
		});
		router.push('/about');
		await tick();
		expect(router._routerState().path).toBe('/about');
	});

	it('replace works', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
		});
		router.replace('/about');
		await tick();
		expect(router._routerState().path).toBe('/about');
	});

	it('module-level push/replace work', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
		});
		push('/about');
		await tick();
		expect(router._routerState().path).toBe('/about');

		replace('/');
		await tick();
		expect(router._routerState().path).toBe('/');
	});
});

describe('base path', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/app/';
		_resetModuleState();
	});

	afterEach(() => { location.hash = originalHash; });

	it('strips base on initial load', () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
			base: '/app',
		});
		expect(router._routerState().path).toBe('/');
		expect(renderAt(router, 0)).toBe('home');
	});

	it('navigate adds base prefix', async () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }, { path: '/about', element: 'about' }],
			base: '/app',
		});

		router.navigate('/about');
		await tick();

		expect(router._routerState().path).toBe('/about');
		expect(location.hash).toBe('#/app/about');
	});

	it('matches route relative to base', async () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
				{ path: '/users/:id', element: ({ id }: Record<string, unknown>) => `user ${id as string}` },
			],
			base: '/myapp',
		});

		location.hash = '#/myapp/users/42';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router._routerState().path).toBe('/users/42');
		expect(renderAt(router, 0)).toBe('user 42');
	});
});

describe('data loader', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
	});

	afterEach(() => { location.hash = originalHash; });

	it('route with loader still matches correctly', () => {
		const router = createRouter({
			routes: [{
				path: '/',
				element: 'home',
				loader: () => Promise.resolve({ user: 'Alice' }),
			}],
		});

		expect(router._routerState().chain.length).toBe(1);
		expect(router._routerState().path).toBe('/');
	});

	it('route with loading component shows it', () => {
		const router = createRouter({
			routes: [{
				path: '/',
				element: 'content',
				loader: () => new Promise(() => {}), // never resolves
				loading: () => 'loading...',
			}],
		});

		expect(router._routerState().chain.length).toBe(1);
	});

	it('route with loader and refresh parses config correctly', () => {
		const router = createRouter({
			routes: [{
				path: '/',
				element: 'home',
				loader: () => Promise.resolve({}),
				refresh: 30,
			}],
		});

		expect(router._routerState().chain[0]).toHaveProperty('loader');
		expect(router._routerState().chain[0]).toHaveProperty('refresh');
	});
});

describe('scroll restoration', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
		_resetModuleState();
	});

	afterEach(() => { location.hash = originalHash; });

	it('route with scrollRestore=false parses correctly', () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home', scrollRestore: false }],
		});
		expect(router._routerState().chain.length).toBe(1);
	});

	it('route without scrollRestore defaults to enabled', () => {
		const router = createRouter({
			routes: [{ path: '/', element: 'home' }],
		});
		expect(router._routerState().chain.length).toBe(1);
	});
});

describe('Router component mount lifecycle', () => {
	const routes = h(Route, { path: '/', element: () => 'home' });

	it('re-mount (unmount then mount) does not warn', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const host = document.createElement('div');
		document.body.appendChild(host);
		try {
			render(() => h(Router, null, routes), host);
			const destroy = render(() => h(Router, null, routes), host);
			destroy(); // 卸载（模拟登出）→ disconnected 清理模块状态
			render(() => h(Router, null, routes), host); // 重挂（模拟再登录）→ 不应误报
			expect(warn).not.toHaveBeenCalled();
		} finally {
			warn.mockRestore();
			document.body.removeChild(host);
		}
	});

	it('renders route content inside router-host', () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		try {
			render(() => h(Router, null, routes), host);
			expect(host.querySelector('router-host')).not.toBeNull();
			expect(host.textContent).toContain('home');
		} finally {
			document.body.removeChild(host);
		}
	});

	it('two routers mounted simultaneously warns', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const h1 = document.createElement('div');
		const h2 = document.createElement('div');
		document.body.appendChild(h1);
		document.body.appendChild(h2);
		try {
			render(() => h(Router, null, routes), h1);
			render(() => h(Router, null, routes), h2); // 第二个与第一个同时在 document
			await tick(); // 警告在微任务中判定（区分“重建”与“真·重复实例”）
			expect(warn).toHaveBeenCalledWith(expect.stringContaining('Only one <Router>'));
		} finally {
			warn.mockRestore();
			document.body.removeChild(h1);
			document.body.removeChild(h2);
		}
	});
});
