import type { VNode, JSXNode } from '@knno/jsx';

// ─── Public types ─────────────────────────────────────────────────────────

export type RouteParams = Record<string, string>;
export type RouterMode = 'hash' | 'history';
export type GuardFn = (to: string, from: string) => void | false | string;

/** Shared route metadata fields used across RouteConfig, TrieNode, and ChainItem. */
export interface RouteMeta {
	beforeEnter?: GuardFn;
	meta?: Record<string, unknown>;
	keepAlive?: boolean;
	enterClass?: string;
	leaveClass?: string;
	/** Data loader: returns a Promise of data merged into element params. */
	loader?: (params: Record<string, string>) => Promise<Record<string, unknown>>;
	/** Loading component rendered while loader is pending (no cache available). */
	loading?: () => JSXNode;
	/** Refresh strategy: false = once, true = always, number = stale time in seconds. */
	refresh?: boolean | number;
	/**@default true Enable scroll position restoration when navigating back. */
	scrollRestore?: boolean;
	/** Page title. String or function receiving merged URL params. */
	title?: string | ((params: Record<string, string>) => string);
	/** Breadcrumb label. Falls back to `title` if not set. String or function receiving merged URL params. */
	breadcrumb?: string | ((params: Record<string, string>) => string);
	/** Component shown when loader rejects. */
	errorElement?: () => JSXNode;
}

export type RouteConfig = VNode & RouteMeta & {
	path: string;
	element: ((params: RouteParams) => JSXNode) | JSXNode;
	children?: RouteConfig[];
};

export type NavigateOptions = { replace?: boolean };

export type Router = {
	navigate: (path: string, options?: NavigateOptions) => void;
	push: (path: string) => void;
	replace: (path: string) => void;
};

export type RouterOptions = {
	routes: RouteConfig[];
	layout?: (child: Node) => JSXNode;
	mode?: RouterMode;
	beforeEach?: GuardFn | GuardFn[];
	afterEach?: GuardFn | GuardFn[];
	fallback?: () => JSXNode;
	/** Base path prefix (e.g. '/app'). All routes are mounted under this path. */
	base?: string;
};

// ─── Internal types ───────────────────────────────────────────────────────

export type ChainItem = RouteMeta & { element?: ((params: RouteParams) => JSXNode) | JSXNode; params: Record<string, string>; _children?: boolean; path: string; };

export type BreadcrumbItem = { label: string; path: string };

export type RouterState = { chain: ChainItem[]; path: string };

export interface TrieNode extends RouteMeta {
	element?: ((params: RouteParams) => JSXNode) | JSXNode;
	children: Map<string, TrieNode>;
	param?: string;
	wildcard?: TrieNode;
	/** buildTrie 时标记：此节点是否有显式配置的子路由（即有 <Route> 嵌套） */
	_children?: boolean;
}
