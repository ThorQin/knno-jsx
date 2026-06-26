import { signal, effect } from '@knno/jsx';
import type { SignalGetter } from '@knno/jsx';

// ─── Types ──────────────────────────────────────────────────────────────────

/** Route params are URL segment values — always strings. */
export type RouteParams = Record<string, string>;

export type RouteConfig = {
	path: string;
	/** The UI for this route. Can be:
	 * - A static JSX value (for routes without dynamic params)
	 * - A function called on match with merged params.
	 *   Type params with `RouteParams` for destructuring:
	 *
	 * ```tsx
	 * <Route path="/" element={<Home />} />
	 * <Route path="/:id" element={({ id }: RouteParams) => <UserProfile id={id} />} />
	 * ``` */
	element: unknown | ((params: RouteParams) => unknown);
	children?: RouteConfig[];
};

export type Router = {
	outlet: SignalGetter<unknown>;
	path: SignalGetter<string>;
	params: SignalGetter<Record<string, string>>;
	navigate: (path: string) => void;
};

export type RouterOptions = {
	routes: RouteConfig[];
	layout?: (child: unknown) => unknown;
};

// ─── Trie ───────────────────────────────────────────────────────────────────

interface TrieNode {
	element?: unknown;
	children: Map<string, TrieNode>;
	param?: string;
	wildcard?: TrieNode;
}

function addRoute(node: TrieNode, segments: string[], element: unknown): void {
	if (segments.length === 0) { node.element = element; return; }
	const [seg, ...rest] = segments;
	if (seg === '*') {
		node.wildcard ??= { children: new Map() };
		addRoute(node.wildcard, rest, element);
	} else if (seg.startsWith(':')) {
		let child = node.children.get('');
		if (!child) { child = { children: new Map() }; node.children.set('', child); }
		child.param = seg.slice(1);
		addRoute(child, rest, element);
	} else {
		let child = node.children.get(seg);
		if (!child) { child = { children: new Map() }; node.children.set(seg, child); }
		addRoute(child, rest, element);
	}
}

function buildTrie(routes: RouteConfig[]): TrieNode {
	const root: TrieNode = { children: new Map() };
	function walk(list: RouteConfig[], parentPath: string) {
		for (const r of list) {
			const path = parentPath + r.path;
			addRoute(root, path.split('/').filter(Boolean), r.element);
			if (r.children) walk(r.children, path.endsWith('*') ? parentPath : path + '/');
		}
	}
	walk(routes, '/');
	return root;
}

/**
 * Returns all matched levels from leaf back to root.
 * The top-level trie node (root) represents `/` — its handler is only included
 * when the full path is `/`, not treated as parent of other routes.
 */
function collectChain(
	root: TrieNode, segments: string[],
): { element: unknown; params: Record<string, string>; hasOutlet: boolean }[] {
	function walk(n: TrieNode, segs: string[], params: Record<string, string>, isRoot: boolean):
		{ element: unknown; params: Record<string, string>; hasOutlet: boolean }[] | null {
		if (segs.length === 0) {
			return n.element !== undefined
				? [{ element: n.element, params: { ...params }, hasOutlet: false }]
				: null;
		}
		const [seg, ...rest] = segs;

		const tryWalk = (child: TrieNode | undefined, nextSegs: string[], nextParams: Record<string, string>) => {
			if (!child) return null;
			const sub = walk(child, nextSegs, nextParams, false);
			if (sub && n.element !== undefined && !isRoot) {
				sub.unshift({ element: n.element, params: { ...params }, hasOutlet: true });
			}
			return sub;
		};

		return tryWalk(n.children.get(seg), rest, params)
			?? (() => {
				const pchild = n.children.get('');
				if (pchild?.param) {
					return tryWalk(pchild, rest, { ...params, [pchild.param]: seg });
				}
				return null;
			})()
			?? (n.wildcard ? tryWalk(n.wildcard, [], { ...params, '*': segs.join('/') }) : null);
	}
	return walk(root, segments, {}, true) ?? [];
}

// ─── Outlet ──────────────────────────────────────────────────────────────────

/** Stack of outlet signals for the current render chain. */
const outletStack: SignalGetter<unknown>[] = [];

/**
 * Renders the matched child route. Use inside a route component that has children.
 *
 * ```tsx
 * function UsersLayout() {
 *   return (
 *     <div>
 *       <nav>...</nav>
 *       <section><Outlet /></section>
 *     </div>
 *   );
 * }
 * ```
 * Optional fallback when no child matches:
 * ```tsx
 * <Outlet><p>Select a user</p></Outlet>
 * ```
 */
export function Outlet(props?: { children?: unknown }): Node {
	const getter = outletStack[outletStack.length - 1];
	const fallback = props?.children;
	// Return a function — JSX runtime wraps it in track() for reactivity
	return (() => {
		const content = getter?.();
		return content ?? fallback ?? null;
	}) as unknown as Node;
}

// ─── Route Config Helper ────────────────────────────────────────────────────

/**
 * Creates a route config object. Use in JSX to define route configs:
 *
 * ```tsx
 * const routes = [
 *   <Route path="/" element={<Home />} />,
 *   <Route path="/users" element={<UsersLayout />}>
 *     <Route path="/:id" element={<UserProfile />} />
 *   </Route>,
 * ];
 * ```
 */
export function Route(props: { path: string; element: unknown; children?: unknown }): Node {
	const ch = props.children !== undefined
		? (Array.isArray(props.children) ? props.children : [props.children])
		: undefined;
	return {
		path: props.path,
		element: props.element,
		children: ch?.filter((c: unknown) => c !== null && c !== false) as RouteConfig[] | undefined,
	} as unknown as Node;
}

// ─── Module-level router state (single router per app) ────────────────

let _navigate: ((path: string) => void) | undefined;
let _path: SignalGetter<string> | undefined;
let _params: SignalGetter<Record<string, string>> | undefined;

/**
 * Programmatic navigation. Works after `<Router>` has been created.
 * Falls back to setting `location.hash` directly.
 *
 * ```tsx
 * import { navigate } from '@knno/jsx-router';
 * <button onClick={() => navigate('/about')}>Go</button>
 * ```
 */
export function navigate(to: string): void {
	if (_navigate) _navigate(to);
	else location.hash = '#' + to;
}

/** Current route params (reactive signal, read-only in JSX). */
export function params(): SignalGetter<Record<string, string>> {
	return _params ?? (() => ({} as Record<string, string>)) as SignalGetter<Record<string, string>>;
}

/** Current path (reactive signal, read-only in JSX). */
export function path(): SignalGetter<string> {
	return _path ?? (() => '/' as string) as SignalGetter<string>;
}

function toRouteArray(children: unknown): RouteConfig[] {
	if (!children) return [];
	if (Array.isArray(children)) return children.flatMap(toRouteArray);
	if (typeof children === 'object' && children !== null && 'path' in children) return [children as RouteConfig];
	return [];
}

/**
 * Root router component.
 *
 * ```tsx
 * import { Router, Route } from '@knno/jsx-router';
 *
 * render(() => (
 *   <Router>
 *     <Route path="/" element={() => <Home />} />
 *     <Route path="/users" element={() => <UsersLayout />}>
 *       <Route path="/:id" element={({ id }) => <UserProfile id={id} />} />
 *     </Route>
 *   </Router>
 * ), '#app');
 * ```
 */
export function Router(props: { children?: unknown; layout?: (child: unknown) => unknown }): Node {
	const routes = toRouteArray(props.children);
	const router = createRouter({ routes, layout: props.layout });
	_navigate = router.navigate;
	_path = router.path;
	_params = router.params;
	return router.outlet as unknown as Node;
}

// ─── createRouter ──────────────────────────────────────────────────────────

function ensureOutlet(index: number,
	outletGetters: SignalGetter<unknown>[],
	outletSetters: ((v: unknown) => void)[]) {
	while (outletGetters.length <= index) {
		const [g, s] = signal<unknown>(null);
		outletGetters.push(g);
		outletSetters.push(s);
	}
}

export function createRouter(options: RouterOptions): Router {
	const trie = buildTrie(options.routes);
	const [hash, setHash] = signal(location.hash.slice(1) || '/');

	effect(() => {
		const onHash = () => setHash(location.hash.slice(1) || '/');
		addEventListener('hashchange', onHash);
		return () => removeEventListener('hashchange', onHash);
	});

	const [outletSignal, setOutlet] = signal<unknown>(null);
	const [paramsSignal, setParams] = signal<Record<string, string>>({});

	// Dynamically allocated outlet signals for each depth — grows as needed
	const outletGetters: SignalGetter<unknown>[] = [];
	const outletSetters: ((v: unknown) => void)[] = [];

	effect(() => {
		const path = hash();
		const segments = path.split('/').filter(Boolean);
		const chain = collectChain(trie, segments);

		// Clear stale outlets (levels above the current chain)
		for (let i = chain.length; i < outletGetters.length; i++) outletSetters[i](null);
		outletStack.length = 0;

		if (chain.length === 0) {
			setOutlet(options.layout ? options.layout(null) : null);
			setParams({});
			return;
		}

		// Merge params from all levels
		const mergedParams: Record<string, string> = {};
		for (const level of chain) Object.assign(mergedParams, level.params);

		// Render from leaf up
		for (let i = chain.length - 1; i >= 0; i--) {
			const level = chain[i];
			// Ensure outlets for this level and its child exist
			ensureOutlet(i, outletGetters, outletSetters);
			ensureOutlet(i + 1, outletGetters, outletSetters);

			// Build params for this level: merged URL params + optional outlet
			const params: Record<string, unknown> = { ...mergedParams };
			if (i < chain.length - 1) params.outlet = outletGetters[i + 1];

			// Push this level's outlet signal for <Outlet /> to read
			outletStack.push(outletGetters[i + 1]);

			const result = typeof level.element === 'function'
				? (level.element as (p: Record<string, unknown>) => unknown)(params)
				: level.element;

			outletStack.pop();

			if (i === 0) {
				setOutlet(options.layout ? options.layout(result) : result);
			} else {
				outletSetters[i](result);
			}
		}

		setParams(mergedParams);
	});

	return {
		outlet: outletSignal,
		path: hash,
		params: paramsSignal,
		navigate: (path: string) => { location.hash = '#' + path; setHash(path); },
	};
}
