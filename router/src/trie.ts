import type { RouteMeta, TrieNode, ChainItem, RouteConfig, GuardFn, RouteParams } from './types';
import { JSXNode } from '@knno/jsx';

/** Copy RouteMeta fields + element from source to target. Centralizes field assignment. */
export function assignRouteMeta(
	target: { element?: ((params: RouteParams) => JSXNode) | JSXNode } & RouteMeta,
	src: { element?: ((params: RouteParams) => JSXNode) | JSXNode } & RouteMeta,
): void {
	target.element = src.element;
	target.beforeEnter = src.beforeEnter;
	target.meta = src.meta;
	target.keepAlive = src.keepAlive;
	target.enterClass = src.enterClass;
	target.leaveClass = src.leaveClass;
	target.loader = src.loader;
	target.loading = src.loading;
	target.refresh = src.refresh;
	target.scrollRestore = src.scrollRestore;
	target.title = src.title;
	target.breadcrumb = src.breadcrumb;
	target.errorElement = src.errorElement;
}

/** Build a ChainItem from a TrieNode, copying RouteMeta fields plus element/params. */
export function trieToChainItem(n: TrieNode, params: Record<string, string>, path: string): ChainItem {
	const item: ChainItem = { element: n.element, params: { ...params }, path };
	assignRouteMeta(item, n);
	item._children = n._children;
	return item;
}

export function addRoute(node: TrieNode, segments: string[], r: RouteMeta & { element: ((params: RouteParams) => JSXNode) | JSXNode }): void {
	if (segments.length === 0) {
		assignRouteMeta(node, r);
		return;
	}
	const [seg, ...rest] = segments;
	if (seg === '*') {
		node.wildcard ??= { children: new Map() };
		addRoute(node.wildcard, rest, r);
	} else if (seg.startsWith(':')) {
		let child = node.children.get('');
		if (!child) { child = { children: new Map() }; node.children.set('', child); }
		child.param = seg.slice(1);
		addRoute(child, rest, r);
	} else {
		let child = node.children.get(seg);
		if (!child) { child = { children: new Map() }; node.children.set(seg, child); }
		addRoute(child, rest, r);
	}
}

/** Build a prefix trie from route configs. Each node stores RouteMeta + element. */
export function buildTrie(routes: RouteConfig[]): TrieNode {
	const root: TrieNode = { children: new Map() };
	function walk(list: RouteConfig[], parentPath: string) {
		for (const r of list) {
			const path = parentPath + r.path;
			addRoute(root, path.split('/').filter(Boolean), r);
			if (r.children && r.children.length > 0) {
				// 标记有显式 <Route> 子路由的节点（自身有 <Outlet/>，不需要自动嵌套）
				const segs = path.split('/').filter(Boolean);
				let n: TrieNode = root;
				for (const s of segs) {
					if (s === '*') { n = n.wildcard!; }
					else if (s.startsWith(':')) { n = n.children.get('')!; }
					else { n = n.children.get(s)!; }
				}
				n._children = true;
			}
			if (r.children) walk(r.children, path.endsWith('*') ? parentPath : path + '/');
		}
	}
	walk(routes, '/');
	return root;
}

/**
 * Traverse the trie against URL segments, collecting matched levels bottom-up.
 * Returns an array where each element corresponds to one Outlet depth.
 * The chain is ordered from root to leaf.
 */
export function collectChain(root: TrieNode, segments: string[]): ChainItem[] {
	function walk(n: TrieNode, segs: string[], params: Record<string, string>, isRoot: boolean, prefix: string): ChainItem[] | null {
		if (segs.length === 0) {
			return n.element !== undefined
				? [trieToChainItem(n, params, prefix || '/')]
				: null;
		}
		const [seg, ...rest] = segs;
		const tryWalk = (child: TrieNode | undefined, nextSegs: string[], nextParams: Record<string, string>, nextPrefix: string) => {
			if (!child) return null;
			const sub = walk(child, nextSegs, nextParams, false, nextPrefix);
			if (sub && n.element !== undefined && !isRoot) {
				sub.unshift(trieToChainItem(n, params, prefix || '/'));
			}
			return sub;
		};
		return tryWalk(n.children.get(seg), rest, params, prefix + '/' + seg)
			?? (() => {
				const pchild = n.children.get('');
				if (pchild?.param) return tryWalk(pchild, rest, { ...params, [pchild.param]: seg }, prefix + '/' + seg);
				return null;
			})()
			?? (n.wildcard ? tryWalk(n.wildcard, [], { ...params, '*': segs.join('/') }, prefix + '/' + segs.join('/')) : null);
	}
	return walk(root, segments, {}, true, '') ?? [];
}

/** Run guard(s) in order. Returns first non-undefined result. */
export function runGuards(
	guards: GuardFn | GuardFn[] | undefined, to: string, from: string,
): void | false | string {
	if (!guards) return;
	const list = Array.isArray(guards) ? guards : [guards];
	for (const guard of list) {
		const result = guard(to, from);
		if (result === false || typeof result === 'string') return result;
	}
}
