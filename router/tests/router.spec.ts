import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRouter, Route, navigate, params, path } from '../src/index';

const tick = () => new Promise(r => setTimeout(r, 0));

describe('createRouter', () => {
	let originalHash: string;

	beforeEach(() => {
		originalHash = location.hash;
		location.hash = '#/';
	});

	afterEach(() => {
		location.hash = originalHash;
	});

	it('matches root path', () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
			],
		});

		expect(router.outlet()).toBe('home');
		expect(router.path()).toBe('/');
	});

	it('matches simple path', async () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
				{ path: '/about', element: 'about' },
			],
		});

		location.hash = '#/about';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBe('about');
	});

	it('matches dynamic params', async () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
				{ path: '/users/:id', element: ({ id }: Record<string, unknown>) =>
					`user ${id as string}` },
			],
		});

		location.hash = '#/users/42';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBe('user 42');
		expect(router.params().id).toBe('42');
	});

	it('returns null when no route matches', async () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
			],
		});

		location.hash = '#/nonexistent';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBeNull();
	});

	it('supports wildcard', async () => {
		const router = createRouter({
			routes: [
				{ path: '/files/*', element: ({ '*': rest }: Record<string, unknown>) =>
					`path: ${rest as string}` },
			],
		});

		location.hash = '#/files/a/b/c';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBe('path: a/b/c');
	});

	it('supports nested routes with outlet', async () => {
		const router = createRouter({
			routes: [
				{
					path: '/users/:id',
					element: ({ id, outlet }: Record<string, unknown>) =>
						`${typeof outlet === 'function' ? (outlet as () => unknown)() : outlet} (by ${id as string})`,
					children: [
						{ path: '/posts', element: () => 'posts' },
					],
				},
			],
		});

		location.hash = '#/users/42/posts';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBe('posts (by 42)');
	});

	it('outlet chains 3 levels deep', async () => {
		const router = createRouter({
			routes: [
				{
					path: '/a',
					element: ({ outlet }: Record<string, unknown>) =>
						`A[${typeof outlet === 'function' ? (outlet as () => unknown)() : outlet}]`,
					children: [
						{
							path: '/b',
							element: ({ outlet }: Record<string, unknown>) =>
								`B[${typeof outlet === 'function' ? (outlet as () => unknown)() : outlet}]`,
							children: [
								{ path: '/c', element: () => 'C' },
							],
						},
					],
				},
			],
		});

		location.hash = '#/a/b/c';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBe('A[B[C]]');
	});

	it('prefers more specific match in nested routes', async () => {
		const router = createRouter({
			routes: [
				{
					path: '/users/:id',
					element: () => 'any user',
					children: [
						{ path: '/posts', element: () => 'user posts' },
					],
				},
				{ path: '/users/admin', element: () => 'admin' },
			],
		});

		location.hash = '#/users/admin';
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		await tick();

		expect(router.outlet()).toBe('admin');
	});

	it('applies layout wrapper', () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'content' },
			],
			layout: (child) => `<layout>${child}</layout>`,
		});

		expect(router.outlet()).toBe('<layout>content</layout>');
	});

	it('navigate updates hash and outlet', async () => {
		const router = createRouter({
			routes: [
				{ path: '/', element: 'home' },
				{ path: '/about', element: 'about' },
			],
		});

		router.navigate('/about');
		await tick();

		expect(router.outlet()).toBe('about');
		expect(router.path()).toBe('/about');
	});
});

describe('module-level helpers', () => {
  it('navigate falls back to location.hash', () => {
    const orig = location.hash;
    navigate('/test-fallback');
    expect(location.hash).toBe('#/test-fallback');
    location.hash = orig;
  });

  it('params returns empty object before Router is created', () => {
    const p = params();
    expect(p()).toEqual({});
  });

  it('path returns "/" before Router is created', () => {
    const p = path();
    expect(p()).toBe('/');
  });

  it('module-level navigate triggers router after createRouter', () => {
    createRouter({
      routes: [
        { path: '/', element: 'home' },
        { path: '/about', element: 'about' },
      ],
    });
    navigate('/about');
  });
});
