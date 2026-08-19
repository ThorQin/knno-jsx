import { effect, getCurrentSub, VNODE, h, WebComponents } from '@knno/jsx';
import type { JSXNode, ChildType, RenderCtx, VNode } from '@knno/jsx';
import type { RouteConfig, RouterOptions, GuardFn, RouterMode, RouteParams } from './types';
import { createRouter } from './create-router';
import { renderAnimated, renderBuffered, renderElement } from './render';
import { OutletDepthCtx, _animContexts, _routerState, saveScroll, restoreScroll, setModuleNavigate, setModulePath, setModulePathParams, setModuleSearchParams, setModuleRouterState, navigate } from './signals';

function toRouteArray(children: unknown): RouteConfig[] {
	if (!children) return [];
	if (Array.isArray(children)) return children.flatMap(toRouteArray);
	if (typeof children === 'object' && children !== null && 'path' in children) return [children as RouteConfig];
	return [];
}

export function Route(props: {
	path: string;
	element: ((params: RouteParams) => JSXNode) | JSXNode;
	children?: JSXNode;
	beforeEnter?: GuardFn;
	meta?: Record<string, unknown>;
	keepAlive?: boolean;
	enterClass?: string;
	leaveClass?: string;
	loader?: (params: Record<string, string>) => Promise<Record<string, unknown>>;
	loading?: () => JSXNode;
	refresh?: boolean | number;
	scrollRestore?: boolean;
	/**@see RouteConfig.title */
	title?: string | ((params: Record<string, string>) => string);
	/**@see RouteConfig.breadcrumb */
	breadcrumb?: string | ((params: Record<string, string>) => string);
	/**@see RouteConfig.errorElement */
	errorElement?: () => JSXNode;
}): RouteConfig {
	const ch = props.children !== undefined
		? (Array.isArray(props.children) ? props.children : [props.children])
		: undefined;
	return {
		[VNODE]: true,
		path: props.path,
		element: props.element,
		children: ch?.filter((c: unknown) => c !== null && c !== false) as RouteConfig[] | undefined,
		beforeEnter: props.beforeEnter,
		meta: props.meta,
		keepAlive: props.keepAlive,
		enterClass: props.enterClass,
		leaveClass: props.leaveClass,
		loader: props.loader,
		loading: props.loading,
		refresh: props.refresh,
		scrollRestore: props.scrollRestore,
		title: props.title,
		breadcrumb: props.breadcrumb,
		errorElement: props.errorElement,
	};
}

export function Navigate({ to, replace: isReplace }: { to: string; replace?: boolean }): VNode {
	effect(() => navigate(to, { replace: isReplace }));
	return { [VNODE]: true };
}

export function Outlet(props?: { children?: JSXNode }): (ctx: RenderCtx) => JSXNode {
	const depthGetter = OutletDepthCtx.use();
	const parentDepth = depthGetter() ?? 0;
	const myDepth = parentDepth + 1;

	// 非响应式读取当前 routeKey，用于 keepAlive 缓存 key
	const currentRouteKey = _routerState?.value?.path;

	/** 记录上一个路由路径，用于离开时保存滚动位置 */
	/** 记录上一个路由路径，用于离开时保存滚动位置 */
	let _prevPath: string | undefined;

	const outletFn = (ctx: RenderCtx): JSXNode => {
		const state = _routerState?.();
		const path = state?.path;
		const level = state?.chain[parentDepth] ?? null;

		// 非 keepAlive/非动画路由的滚动保存与恢复
		if (path && !level?.keepAlive && !level?.enterClass && !level?.leaveClass) {
			if (_prevPath !== undefined && _prevPath !== path) {
				if (level?.scrollRestore !== false) saveScroll(_prevPath);
			}
			if (level?.scrollRestore !== false) restoreScroll(path);
			_prevPath = path;
		}

		if (!level) {
			return props?.children;
		}

		if (level.enterClass || level.leaveClass) {
			ctx.skipUpdateDOM = true;
			// manual keepAlive for animated routes
			const sub = getCurrentSub?.();
			if (sub) sub.keepAlive = true;
			return renderAnimated(level, parentDepth, myDepth, props?.children);
		}

		// 从动画路由离开时，调用 renderAnimated 处理 leave 动画
		if (!level.keepAlive) {
			const animKey = '_anim_' + parentDepth;
			const animCtx = _animContexts.get(animKey);
			if (animCtx?.currentKey !== undefined && animCtx.currentKey !== state?.path) {
				ctx.skipUpdateDOM = true;
				const sub = getCurrentSub?.();
				if (sub) sub.keepAlive = true;
				return renderAnimated(level, parentDepth, myDepth, props?.children);
			}
		}

		if (level.keepAlive) {
			ctx.skipUpdateDOM = true;
			// manual keepAlive for buffered routes
			const sub = getCurrentSub?.();
			if (sub) sub.keepAlive = true;
			return renderBuffered(level, parentDepth, myDepth);
		}

		const params: Record<string, unknown> = { ...level.params };
		const content = renderElement(level, params, parentDepth, myDepth, props?.children);
		// 只有没显式子路由的 level 才自动嵌套（平级路由撞路径前缀时的 fallback）
		if (state?.chain[myDepth] && !level._children) {
			const nextOutlet = OutletDepthCtx.provide(myDepth, () => Outlet({}));
			return [content, nextOutlet] as unknown as JSXNode;
		}
		return content;
	};
	(outletFn as any)._key = currentRouteKey;
	return outletFn;
}

/**
 * Guard factory: redirects to /login if `check()` returns false.
 *
 * ```tsx
 * <Router mode="hash">
 *   <Route path="/login" element={() => <Login />} />
 *   <Route path="/" element={() => <h1>hello</h1>} beforeEnter={requiresAuth(() => isLoggedIn)} />
 * </Router>
 * ```
 */
export function requiresAuth(check: () => boolean): GuardFn {
	return () => { if (!check()) return '/login'; };
}

/**
 * 占位自定义元素（display: contents 透明容器）：
 * 利用 connected/disconnected 生命周期精确管理 Router 单例——
 * 重挂（登录态切换等）时旧元素先断开（清理模块状态），新元素挂载不再误报 duplicate；
 * 两个 Router 同时在 document 时仍警告（真·重复实例）。
 */
let activeHost: RouterHostElement | null = null;

/** 全局 tag 样式注入一次：router-host 默认 display: contents（透明容器，不破坏布局） */
const STYLE_MARK = 'knno-data-router-host-style';
function ensureHostStyle(): void {
	if (typeof document === 'undefined') return;
	if (document.head.querySelector(`[${STYLE_MARK}]`)) return;
	const s = document.createElement('style');
	s.setAttribute(STYLE_MARK, '');
	s.textContent = 'router-host { display: contents; }';
	document.head.appendChild(s);
}

class RouterHostElement extends HTMLElement {
	/** Router 渲染时注入：本实例卸载时的清理（释放 window 监听 + 清模块状态） */
	_cleanup: (() => void) | null = null;

	connectedCallback() {
		ensureHostStyle();
		// 原地替换（重建）时旧元素即将被移除，不算真·重复实例：
		// 用微任务延后判断，重建流程结束后旧元素已不在 DOM → 不警告。
		const prev = activeHost;
		if (prev && prev !== this) {
			queueMicrotask(() => {
				if (prev.isConnected) {
					console.warn('[router] Only one <Router> is supported per app. Ignoring duplicate instance.');
				}
			});
		}
		activeHost = this;
	}

	disconnectedCallback() {
		if (activeHost === this) {
			activeHost = null;
			this._cleanup?.();
			this._cleanup = null;
		}
	}
}

const RouterHost = WebComponents.register(RouterHostElement, 'router-host');

export function Router(props: {
	children?: unknown;
	layout?: (child: Node) => JSXNode;
	mode?: RouterMode;
	beforeEach?: GuardFn | GuardFn[];
	afterEach?: GuardFn | GuardFn[];
	fallback?: () => JSXNode;
	base?: string;
}): Node {
	const routes = toRouteArray(props.children);
	const router = createRouter({
		routes, layout: props.layout, mode: props.mode,
		beforeEach: props.beforeEach, afterEach: props.afterEach, fallback: props.fallback,
		base: props.base,
	});
	setModuleNavigate(router.navigate);
	setModulePath(router._path);
	setModulePathParams(router._pathParams);
	setModuleSearchParams(router._searchParams);
	setModuleRouterState(router._routerState);

	const rootContent = (() => {
		return OutletDepthCtx.provide(0, () => Outlet({}));
	}) as unknown as Node;
	const layoutContent = (props.layout ? props.layout(rootContent) : rootContent) as unknown as JSXNode;

	return h(
		RouterHost,
		{
			ref: (el: RouterHostElement) => {
				const cleanup = () => router.dispose();
				// 兜底：非订阅路径的 DOM 移除（如 render() 的 innerHTML=''）仍走 disconnectedCallback
				el._cleanup = cleanup;
				// 关键：返回 cleanup → 框架存入 el[REF_CLEANUP]，
				// 父订阅销毁时（重建/卸载）在 DOM 替换之前确定性调用，保证“先清旧的、再建新的”
				return cleanup;
			},
		},
		layoutContent,
	) as unknown as Node;
}

