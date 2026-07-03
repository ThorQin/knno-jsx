import { signal, appendAll } from '@knno/jsx';
import type { ChainItem } from './types';
import {
	OutletDepthCtx, _routerState,
	_lazyCache, lazyKey,
	_startLoading, _endLoading,
	_scrollPositions, saveScroll, restoreScroll,
	_keepAliveWrappers, _animContexts, waitForAnimation,
} from './signals';

/**
 * Render a route's element. Handles sync, async (lazy), and static values.
 * For async elements, shows a loading placeholder until resolved.
 */
export function renderElement(
	level: ChainItem,
	params: Record<string, unknown>,
	parentDepth: number,
	myDepth: number,
	fallback: unknown,
	cachedData?: Record<string, unknown>,
): Node {
	// ─── Buffered loader data (from renderBuffered) ───────────────────
	if (cachedData) params = { ...params, ...cachedData };

	// ─── Non-buffered loader (no cache, always fresh) ─────────────────
	if (level.loader && cachedData === undefined) {
		const [dataReady, setData] = signal<Record<string, unknown> | null>(null);
		const [loadError, setError] = signal<unknown>(null);
		_startLoading();
		level.loader(params as Record<string, string>).then(data => {
			setData(data);
		}).catch(err => {
			setError(err);
		}).finally(() => _endLoading());

		return (() => {
			const err = loadError();
			if (err && level.errorElement) return level.errorElement() as unknown as Node;
			const data = dataReady();
			if (!data) return (level.loading ? level.loading() : null) as unknown as Node;
			return OutletDepthCtx.provide(myDepth, () => {
				const merged: Record<string, unknown> = { ...params, ...data };
				const result = typeof level.element === 'function'
					? (level.element as (p: Record<string, unknown>) => unknown)(merged)
					: level.element;
				return result ?? (fallback ?? null);
			}) as unknown as Node;
		}) as unknown as Node;
	}

	// ─── Lazy loading ──────────────────────────────────────────────────
	return OutletDepthCtx.provide(myDepth, () => {
		const state = _routerState?.();
		const key = state?.path ? lazyKey(state.path, parentDepth) : '';

		// Check cache — always stores a SignalGetter<(() => unknown) | null>
		const loadedSignal = key ? _lazyCache.get(key) : undefined;
		if (loadedSignal) {
			return (() => {
				const fn = loadedSignal();
				return fn ? fn() : 'Loading...';
			}) as unknown as Node;
		}

		const result = typeof level.element === 'function'
			? (level.element as (p: Record<string, unknown>) => unknown)(params)
			: level.element;

		if (!(result instanceof Promise)) {
			return result;
		}

		// Lazy load — cache a signal, resolve the promise
		const [loaded, setLoaded] = signal<(() => unknown) | null>(null);
		_lazyCache.set(key ?? '', loaded);
		result.then((mod: any) => {
			const comp = mod?.default ?? mod;
			const resolved = typeof comp === 'function' ? () => comp({ ...params }) : () => comp;
			setLoaded(() => resolved);
		});

		return (() => {
			const fn = loaded();
			return fn ? fn() : 'Loading...';
		}) as unknown as Node;
	}) as unknown as Node;
}

/**
 * Render a route level with enter/leave CSS animations.
 * Old and new content coexist during animation.
 * Uses _animContexts Map (keyed by parentDepth) for persistent wrapper state.
 */
export function renderAnimated(
	level: ChainItem, parentDepth: number, myDepth: number, fallback: unknown,
): Node {
	const key = '_anim_' + parentDepth;
	let ctx = _animContexts.get(key);
	if (!ctx) {
		ctx = { wrapper: document.createElement('div'), currentKey: undefined, oldAnim: null, animating: false };
		_animContexts.set(key, ctx);
	}

	const state = _routerState?.();
	const routeKey = state?.path ?? '';

	if (routeKey === ctx.currentKey && !ctx.animating) {
		return ctx.wrapper as unknown as Node;
	}

	if (ctx.animating) {
		ctx.wrapper.innerHTML = '';
		ctx.animating = false;
	}

	const isFirstVisit = ctx.currentKey === undefined;
	const prevKey = ctx.currentKey;
	const prevAnim = ctx.oldAnim;

	ctx.animating = true;
	ctx.currentKey = routeKey;
	ctx.oldAnim = { enterClass: level.enterClass ?? undefined, leaveClass: level.leaveClass ?? undefined };

	if (prevKey && level.scrollRestore !== false) saveScroll(prevKey);

	// 首次进入：无旧内容，直接渲染新内容到 newDiv
	const newDiv = document.createElement('div');
	const params: Record<string, unknown> = { ...level.params };
	OutletDepthCtx.provide(myDepth, () => {
		const rendered = renderElement(level, params, parentDepth, myDepth, fallback);
		appendAll(newDiv, rendered as any);
	});

	const oldContent = isFirstVisit ? [] : Array.from(ctx.wrapper.children);
	const leaveClass = isFirstVisit ? '' : (prevAnim?.leaveClass ?? '');
	const enterClass = level.enterClass ?? '';

	const hasLeave = !isFirstVisit && !!leaveClass;
	const hasEnter = !!enterClass;

	ctx.wrapper.style.position = 'relative';

	if (hasLeave) {
		for (const el of oldContent) {
			(el as HTMLElement).classList.add(leaveClass);
			// 只有新内容也有动画时，旧内容才设 absolute（两者重叠）
			// 仅旧内容有动画时，保持 normal flow（新内容在下方，旧消失后自动上移）
			if (hasEnter) {
				(el as HTMLElement).style.position = 'absolute';
			}
		}
	}
	if (hasEnter) {
		newDiv.classList.add(enterClass);
		newDiv.style.position = 'absolute';
	} else if (!hasLeave) {
		// 无任何动画或仅 enter 动画：用新内容替换 wrapper
		ctx.wrapper.replaceChildren(...Array.from(newDiv.childNodes));
		ctx.wrapper.style.position = '';
		ctx.animating = false;
		return ctx.wrapper as unknown as Node;
	}
	// 仅旧内容有动画时，新内容追加在下方

	ctx.wrapper.appendChild(newDiv);

	// 仅新内容有动画时（旧内容无动画），立即移除旧内容
	if (hasEnter && !hasLeave) {
		for (const el of oldContent) el.remove();
	}

	Promise.all([
		hasLeave && oldContent.length > 0 ? waitForAnimation(oldContent[0]) : Promise.resolve(),
		hasEnter ? waitForAnimation(newDiv) : Promise.resolve(),
	]).then(() => {
		if (!ctx.animating) return;
		// 如果上面已经移除了旧内容（仅 enter 场景），这里不再重复移除
		if (hasLeave) {
			for (const el of oldContent) el.remove();
		}
		if (hasEnter) {
			if (level.scrollRestore !== false) restoreScroll(routeKey);
			newDiv.classList.remove(enterClass);
			newDiv.style.position = '';
		}
		ctx.wrapper.style.position = '';
		ctx.animating = false;
	});

	return ctx.wrapper as unknown as Node;
}

/**
 * Render a route level with keep-alive caching.
 * Each route's DOM is cached separately in a per-routeKey Map.
 * On return, cached DOM is restored and scroll position is recovered.
 * On first visit, handles loader (if configured) and calls renderElement.
 */
export function renderBuffered(level: ChainItem, parentDepth: number, myDepth: number): Node {
	const key = '_bw_' + parentDepth;
	let ctx = _keepAliveWrappers.get(key);
	if (!ctx) {
		const [ver, bumpVer] = signal(0);
		ctx = {
			wrapper: document.createElement('div'),
			cache: new Map(),
			lastKey: undefined,
			ver, bumpVer,
		};
		_keepAliveWrappers.set(key, ctx);
	}
	const { wrapper, cache } = ctx;
	const state = _routerState?.();
	const routeKey = state?.path ?? '';

	// 防重入守卫：如果 wrapper 已有内容且已显示为目标路由，跳过
	// 防止父级 Outlet 重新执行时创建的新内层 Outlet 干扰共享状态
	if (wrapper.children.length > 0 && ctx.lastKey === routeKey) {
		return wrapper as unknown as Node;
	}

	// Save current content to cache before switching
	if (ctx.lastKey !== undefined && ctx.lastKey !== routeKey && wrapper.children.length > 0) {
		if (level.scrollRestore !== false) saveScroll(ctx.lastKey);
		const frag = document.createDocumentFragment();
		frag.append(...wrapper.children);
		cache.set(ctx.lastKey, frag);
	}
	ctx.lastKey = routeKey;

	// Restore from cache if available
	const cached = cache.get(routeKey);
	if (cached && cached.children.length > 0) {
		wrapper.replaceChildren(...cached.childNodes);

		if (level.loader) {
			const stale = !ctx.loaderTime
				|| level.refresh === true
				|| (typeof level.refresh === 'number' && Date.now() - ctx.loaderTime > level.refresh * 1000);
			if (stale) {
				_startLoading();
				level.loader(level.params).then(data => {
					ctx.loaderData = data;
					ctx.loaderTime = Date.now();
				}).finally(() => _endLoading());
			}
		}

		if (level.scrollRestore !== false) restoreScroll(routeKey);
		return wrapper as unknown as Node;
	}

	if (level.loader) {
		let _verNum = 0;
		let needsInit = !ctx.loaderData;

		if (needsInit) {
			_startLoading();
			level.loader(level.params).then(data => {
				ctx.loaderData = data;
				ctx.loaderTime = Date.now();
				ctx.loaderError = undefined;
				ctx.bumpVer(++_verNum);
			}).catch(err => {
				ctx.loaderError = err;
				ctx.bumpVer(++_verNum);
			}).finally(() => _endLoading());
		}

		return (() => {
			ctx.ver();
			wrapper.innerHTML = '';
			if (ctx.loaderError && level.errorElement) {
				const el = level.errorElement();
				if (el != null) appendAll(wrapper, el as any);
				return wrapper;
			}
			if (ctx.loaderData) {
				const params: Record<string, unknown> = { ...level.params };
				OutletDepthCtx.provide(myDepth, () => {
					const rendered = renderElement(level, params, parentDepth, myDepth, null, ctx.loaderData);
					appendAll(wrapper, rendered as any);
				});
				return wrapper;
			}
			if (level.loading) {
				const el = level.loading();
				if (el != null) appendAll(wrapper, el as any);
			}
			return wrapper;
		}) as unknown as Node;
	}

	wrapper.innerHTML = '';
	const params: Record<string, unknown> = { ...level.params };
	OutletDepthCtx.provide(myDepth, () => {
		const rendered = renderElement(level, params, parentDepth, myDepth, null);
		appendAll(wrapper, rendered as any);
	});

	return wrapper as unknown as Node;
}
