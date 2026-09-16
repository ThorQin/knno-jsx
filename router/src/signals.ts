import { signal, createContext } from '@knno/jsx';
import type { SignalGetter } from '@knno/jsx';
import type { RouterMode, RouterState, NavigateOptions, BreadcrumbItem } from './types';

// ─── Module-level state (singleton, single-router assumption) ───────────

export let _navigate: ((path: string, options?: NavigateOptions) => void) | undefined;
export let _mode: RouterMode = 'hash';
export let _path: SignalGetter<string> | undefined;
export let _pathParams: SignalGetter<Record<string, string>> | undefined;
export let _searchParams: SignalGetter<Record<string, string>> | undefined;
export let _routerState: SignalGetter<RouterState> | undefined;
export let _setRouterState: ((state: RouterState) => void) | undefined;

export function setModuleNavigate(fn: (path: string, options?: NavigateOptions) => void): void {
	_navigate = fn;
}
export function setModuleMode(m: RouterMode): void { _mode = m; }
export function setModulePath(p: SignalGetter<string> | undefined): void { _path = p; }
export function setModulePathParams(p: SignalGetter<Record<string, string>> | undefined): void { _pathParams = p; }
export function setModuleSearchParams(p: SignalGetter<Record<string, string>> | undefined): void { _searchParams = p; }
export function setModuleRouterState(s: SignalGetter<RouterState> | undefined): void { _routerState = s; }
export function setModuleRouterStateSetter(s: ((state: RouterState) => void) | undefined): void { _setRouterState = s; }

export function reload(): void {
	const state = _routerState?.();
	if (!state || !_setRouterState) return;
	// 用新对象引用触发所有订阅者重执行
	_setRouterState({ ...state });
}

export function _resetModuleState(): void {
	_navigate = undefined;
	_path = undefined;
	_pathParams = undefined;
	_searchParams = undefined;
	_mode = 'hash';
	_routerState = undefined;
	_setRouterState = undefined;
	_scrollPositions.clear();
	_lazyCache.clear();
	_keepAliveWrappers.clear();
	_animContexts.clear();
	_pendingLoads = 0;
	_setIsLoading(false);
}

/**
 * 实例作用域清理（Router dispose 时调用）：只清“仍指向该实例”的模块指针与共享缓存。
 * Router 原地重建/卸载时，不会误清新实例刚注册的状态。
 */
export function _disposeModuleState(owner: {
	navigate: (to: string, options?: NavigateOptions) => void;
	path: SignalGetter<string>;
	pathParams: SignalGetter<Record<string, string>>;
	searchParams: SignalGetter<Record<string, string>>;
	routerState: SignalGetter<RouterState>;
	setRouterState: (s: RouterState) => void;
}): void {
	const isCurrent =
		_navigate === owner.navigate || _path === owner.path || _routerState === owner.routerState;
	if (_navigate === owner.navigate) _navigate = undefined;
	if (_path === owner.path) _path = undefined;
	if (_pathParams === owner.pathParams) _pathParams = undefined;
	if (_searchParams === owner.searchParams) _searchParams = undefined;
	if (_routerState === owner.routerState) _routerState = undefined;
	if (_setRouterState === owner.setRouterState) _setRouterState = undefined;
	if (!isCurrent) return;
	// 只有清理的是“当前默认实例”时才重置模式与共享缓存（新实例会重新初始化）
	_mode = 'hash';
	_scrollPositions.clear();
	_lazyCache.clear();
	_keepAliveWrappers.clear();
	_animContexts.clear();
	_pendingLoads = 0;
	_setIsLoading(false);
}

// ─── Public navigation helpers ─────────────────────────────────────────

export function navigate(to: string, options?: NavigateOptions): void {
	if (_navigate) _navigate(to, options);
	else {
		if (_mode === 'history') history.pushState(null, '', to);
		else location.hash = '#' + to;
	}
}

export function push(to: string): void { navigate(to); }
export function replace(to: string): void { navigate(to, { replace: true }); }

// ─── Reactive URL helpers ──────────────────────────────────────────────

export function pathParams(): Record<string, string> { return _pathParams ? _pathParams() : {}; }

/** 当前路由的 meta（响应式），订阅后可响应导航变化 */
export function routeMeta(): Record<string, unknown> {
	const c = _routerState ? _routerState().chain : [];
	const last = c[c.length - 1];
	return last?.meta ?? {};
}
export function searchParams(): Record<string, string> { return _searchParams ? _searchParams() : {}; }
export function path(): string { return _path ? _path() : '/'; }

// ─── Global loading state ──────────────────────────────────────────────

export let _pendingLoads = 0;
const [_isLoading, _setIsLoading] = signal(false);

export function _startLoading(): void { _pendingLoads++; _setIsLoading(true); }
export function _endLoading(): void { if (--_pendingLoads <= 0) { _pendingLoads = 0; _setIsLoading(false); } }

/** Returns true when any route loader is still pending. Subscribe in reactive JSX via `{isLoading}`. */
export function isLoading(): boolean { return _isLoading(); }

/**
 * Get breadcrumb items for current route chain.
 * Rule: include a route if it has `breadcrumb` or `title`. Label = breadcrumb ?? title.
 * The list is ordered from root to the current route.
 */
export function breadcrumbs(): BreadcrumbItem[] {
	const state = _routerState?.();
	if (!state) return [];
	const result: BreadcrumbItem[] = [];
	const merged: Record<string, string> = {};
	for (const item of state.chain) {
		Object.assign(merged, item.params);
		const labelRaw = item.breadcrumb ?? item.title;
		if (labelRaw === undefined) continue;
		const label = typeof labelRaw === 'function' ? labelRaw(merged) : labelRaw;
		if (label) {
			result.push({ label, path: item.path });
		}
	}
	return result;
}

// ─── Outlet depth context ─────────────────────────────────────────────

export const OutletDepthCtx = createContext<number>(0);

// ─── Scroll position cache ────────────────────────────────────────────

export const _scrollPositions = new Map<string, number>();

export function saveScroll(key: string): void {
	_scrollPositions.set(key, window.scrollY);
}
export function restoreScroll(key: string): void {
	const y = _scrollPositions.get(key);
	if (y !== undefined) {
		requestAnimationFrame(() => window.scrollTo(0, y));
	}
}

// ─── Lazy loading cache ───────────────────────────────────────────────

/** @internal Cache for lazy-loaded modules: key → SignalGetter<(() => unknown) | null>. */
export const _lazyCache = new Map<string, SignalGetter<(() => unknown) | null>>();

export function lazyKey(path: string, depth: number): string {
	return depth + ':' + path;
}

// ─── Keep-alive wrapper contexts ──────────────────────────────────────

export const _keepAliveWrappers = new Map<string, {
	wrapper: HTMLElement;
	/** Per-routeKey cache of saved DOM fragments */
	cache: Map<string, DocumentFragment>;
	lastKey: string | undefined;
	loaderData?: Record<string, unknown>; loaderTime?: number; loaderError?: unknown;
	ver: SignalGetter<number>; bumpVer: (v: number) => void;
}>();

// ─── Animation contexts ───────────────────────────────────────────────

export const _animContexts = new Map<string, {
	wrapper: HTMLElement;
	currentKey: string | undefined;
	oldAnim: { enterClass?: string; leaveClass?: string } | null;
	animating: boolean;
}>();

/** Wait for an animation to finish on an element. Resolves immediately if no animation defined. */
export function waitForAnimation(el: Element): Promise<void> {
	const style = getComputedStyle(el);
	const hasAnim = style.animationName !== 'none' || parseFloat(style.transitionDuration) > 0;
	if (!hasAnim) return Promise.resolve();
	return new Promise(resolve => {
		el.addEventListener('animationend', () => resolve(), { once: true });
		el.addEventListener('transitionend', () => resolve(), { once: true });
	});
}

export function linkTo(path: string): string {
	return _mode === 'hash' ? `#${path}` : path;
}
