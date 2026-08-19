import { signal, track, destroySubscription } from '@knno/jsx';
import type { SignalGetter, Subscription } from '@knno/jsx';
import type { RouterOptions, Router, RouterState, NavigateOptions } from './types';
import { buildTrie, collectChain, runGuards } from './trie';
import {
	setModuleMode, setModulePath, setModulePathParams, setModuleSearchParams,
	setModuleRouterState, setModuleRouterStateSetter,
	_disposeModuleState,
} from './signals';

/** Saved original document.title for restoration when navigating away from title routes */
let _savedTitle: string | undefined;

function parseQuery(search: string): Record<string, string> {
	const qs = search.startsWith('?') ? search.slice(1) : search;
	if (!qs) return {};
	const result: Record<string, string> = {};
	for (const part of qs.split('&')) {
		const idx = part.indexOf('=');
		if (idx === -1) result[decodeURIComponent(part)] = '';
		else result[decodeURIComponent(part.slice(0, idx))] = decodeURIComponent(part.slice(idx + 1));
	}
	return result;
}

function splitPath(raw: string): [string, string] {
	const idx = raw.indexOf('?');
	if (idx === -1) return [raw || '/', ''];
	return [raw.slice(0, idx) || '/', raw.slice(idx)];
}

/**
 * Create the router instance: builds trie, sets up signals, popstate/hash listeners, and guards.
 * Internal. Use `<Router>` component or call directly for custom integration.
 */
export function createRouter(options: RouterOptions) {
	const mode = options.mode || 'hash';
	const trie = buildTrie(options.routes);
	const base = options.base ? (options.base.startsWith('/') ? options.base : '/' + options.base) : '';

	const stripBase = (p: string) => base ? p.slice(base.length) || '/' : p;
	const addBase = (p: string) => base ? base + p : p;

	const initialRaw = mode === 'history'
		? location.pathname + location.search
		: location.hash.slice(1) || '/';

	const [rawHash, setRawHash] = signal(initialRaw);
	const [searchParamsSignal, setSearchParams] = signal<Record<string, string>>(parseQuery(splitPath(initialRaw)[1]));

	const hash = (() => {
		const r = rawHash(); const [p] = splitPath(r); return stripBase(p);
	}) as SignalGetter<string>;

	const [pathParamsSignal, setPathParams] = signal<Record<string, string>>({});
	const [routerState, setRouterState] = signal<RouterState>({ chain: [], path: '/' });

	setModuleMode(mode);
	setModuleSearchParams(searchParamsSignal);
	setModulePath(hash);
	setModulePathParams(pathParamsSignal);
	setModuleRouterStateSetter(setRouterState);

	// window 监听手动管理（不用 effect）：Router 卸载时 dispose 可精确清理，避免重挂累积监听
	const disposers: Array<() => void> = [];
	if (mode === 'history') {
		const onPop = () => setRawHash(location.pathname + location.search);
		addEventListener('popstate', onPop);
		disposers.push(() => removeEventListener('popstate', onPop));
	} else {
		const onHash = () => setRawHash(location.hash.slice(1) || '/');
		addEventListener('hashchange', onHash);
		disposers.push(() => removeEventListener('hashchange', onHash));
	}

	// 用 track(owner=null) 代替 effect：订阅挂在“调用方订阅树”下，
	// Router 重建/卸载时随父订阅自动销毁，不产生僵尸 effect；
	// dispose() 里也会显式销毁（兜底直接 createRouter 的场景）。
	const ownedSubs: Subscription[] = [];
	const ownEffect = (fn: () => void) => {
		const [sub] = track(null as unknown as Element, () => fn());
		ownedSubs.push(sub);
	};

	ownEffect(() => {
		const r = rawHash(); const [, sq] = splitPath(r);
		setSearchParams(parseQuery(sq));
	});

	let _redirectCount = 0;
	const MAX_REDIRECTS = 10;

	const navigate: Router['navigate'] = (to: string, opts?: NavigateOptions) => {
		if (_redirectCount++ >= MAX_REDIRECTS) {
			_redirectCount = 0;
			console.error('[router] max redirects exceeded, navigation cancelled');
			return;
		}

		const from = hash();
		const beforeResult = runGuards(options.beforeEach, to, from);
		if (beforeResult === false) { _redirectCount = 0; return; }
		if (typeof beforeResult === 'string') { navigate(beforeResult, opts); return; }

		const segments = to.split('/').filter(Boolean);
		const chain = collectChain(trie, segments);
		for (const level of chain) {
			if (level.beforeEnter) {
				const r = level.beforeEnter(to, from);
				if (r === false) return;
				if (typeof r === 'string') { navigate(r, opts); return; }
			}
		}

		_redirectCount = 0;

		const url = addBase(to);
		if (mode === 'history') {
			if (opts?.replace) history.replaceState(null, '', url);
			else history.pushState(null, '', url);
		} else {
			location.hash = '#' + url;
		}
		setRawHash(url);

		runGuards(options.afterEach, to, from);
	};

	ownEffect(() => {
		const p = hash();
		const segments = p.split('/').filter(Boolean);
		const chain = collectChain(trie, segments);
		const mergedParams: Record<string, string> = {};
		for (const level of chain) Object.assign(mergedParams, level.params);
		setPathParams(mergedParams);

		for (let i = chain.length - 1; i >= 0; i--) {
			const t = chain[i].title;
			if (t !== undefined) {
				if (!_savedTitle) {
					_savedTitle = document.title;
				}
				document.title = typeof t === 'function' ? t(mergedParams) : t;
				break;
			}
			if (i === 0 && _savedTitle !== undefined) {
				document.title = _savedTitle;
				_savedTitle = undefined;
			}
		}

		setRouterState({ chain, path: p });
	});

	return {
		navigate,
		push: (to: string) => navigate(to),
		replace: (to: string) => navigate(to, { replace: true }),
		_path: hash,
		_pathParams: pathParamsSignal,
		_searchParams: searchParamsSignal,
		_routerState: routerState,
		/**
		 * 释放 window 监听 + 销毁本实例的派生 effect + 实例作用域清理模块状态。
		 * 幂等：可被 REF_CLEANUP（重建/卸载确定性触发）与 disconnectedCallback 兜底重复调用。
		 */
		dispose: () => {
			disposers.forEach((d) => d());
			disposers.length = 0;
			ownedSubs.forEach((s) => destroySubscription(s));
			ownedSubs.length = 0;
			_disposeModuleState({
				navigate,
				path: hash,
				pathParams: pathParamsSignal,
				searchParams: searchParamsSignal,
				routerState,
				setRouterState,
			});
		},
	};
}
