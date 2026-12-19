// ─── Types ───────────────────────────────────────────────────────────────────

/** Base type for change descriptors. Allows access to `changed.type` in filter functions.
 * For type-safe custom changes, use `signal<T, MyChange>()` and pass your own descriptor type. */
export type ChangeDescriptor = Record<string, unknown>;
/** Key type used for keyed subscriptions (O(1) lookup by key) */
export type KeyType = string | number;

/** Options for SignalSetter. Controls whether and how subscriptions are triggered.
 * @template C Change descriptor type for typed custom editors. Defaults to ChangeDescriptor. */
export type SignalSetterOptions<C = ChangeDescriptor> = {
	/** Change descriptor passed to subscribers (e.g. { type: 'update', index, item }) */
	changed?: C;
	/** Force trigger even if the value hasn't changed (same reference). Default: false */
	force?: boolean;
} & (
	| { key?: undefined; trigger?: 'all' | 'nonKeyed' }
	| { key: KeyType | (KeyType | undefined | null)[]; trigger?: 'all' | 'keyed' }
);

/** Options for SignalGetter. Controls how the subscription is linked to the signal. */
export type GetterOptions =
	| { key: KeyType | KeyType[] }
	| { filter: (changed: ChangeDescriptor | null) => boolean };

/**
 * Signal getter function. When called, it reads the current value and optionally creates a subscription.
 * @param options Subscribe with a keyed filter, or provide a custom filter function.
 *   - `{ key }`: Keyed subscription — only triggered when the setter specifies this key.
 *   - `{ filter }`: Custom filter — only triggered when the filter passes.
 *   - `undefined`: Standard broadcast subscription.
 */
export type SignalGetter<T = any> = {
	(options?: GetterOptions): T;
	/** Read the current value without creating a subscription (side-effect-free) */
	readonly value: T;
};
/**
 * Signal setter function. Updates the value and triggers subscriptions.
 * @param value New value
 * @param options
 *   - `changed`: Change descriptor passed to subscribers.
 *   - `force`: If true, trigger even if the value hasn't changed (same reference).
 *   - `key`: Only trigger keyed subscriptions matching this key.
 *   - `trigger`: Control which subscriptions fire ('all', 'keyed', 'nonKeyed').
 * @template C Change descriptor type for typed custom editors. Defaults to ChangeDescriptor.
 */
export type SignalSetter<T = any, C = ChangeDescriptor> = (
	value: T,
	options?: SignalSetterOptions<C>,
) => void;
/** A reactive signal: [getter, setter]. Created via signal(). */
export type Signal<T = any, C = ChangeDescriptor> = [SignalGetter<T>, SignalSetter<T, C>];

/** Context passed to subscription functions during execution */
export type RenderCtx = {
	/** The change that triggered this execution, or undefined for full re-evaluation */
	changed: ChangeDescriptor | undefined;
	/** The DOM element that owns this subscription's rendered output */
	owner: Element | null;
	/** Set to true in fn() to skip the framework's automatic DOM update */
	skipUpdateDOM: boolean;
};

/** Lightweight proxy subscription for the execution stack.
 *  Pushed during createRow to intercept linkParent: children → row.subs.
 *  Signal registration redirects to realSub via targetSub = proxySub.realSub ?? proxySub.
 *  Other subscriptions (e.g. skipUpdateDOM = true) can use the same pattern
 *  to manage their own child subscription lifecycle without linkParent interference. */
export type ProxySubscription = {
	/** Real subscription that signal registration redirects to. */
	realSub?: Subscription;
	/** Children set that linkParent writes into (e.g. row.subs). */
	children: Set<Subscription> | null;
	/** Current row being rendered (each row rendering context).
	 * Set by createRow before renderItem, cleared after.
	 * Used by registerRefCleanup to route ref cleanups to row-level container.
	 * Type uses minimal interface to avoid cross-layer dependency on array-signal's RowRecord. */
	currentRow?: { refCleanups?: (() => void)[] } | null;
};

export type Subscription = {
	owner: Element | null;
	fn: (ctx: RenderCtx) => unknown;
	signals: Set<SignalGetter> | null;
	parent: Subscription | null;
	children: Set<Subscription> | null;
	_domNodes: Node[];
	/** Cleanup function returned by effect(). Called when this subscription is destroyed. */
	cleanup: (() => void) | undefined;
	/** If true, this subscription manages its own DOM structure. cleanChildren/skipUpdateDOM logic is skipped. */
	skipUpdateDOM?: boolean;
	/** If true, this subscription survives parent cleanChildren. Requires a key (from track() key param) for caching. */
	keepAlive?: boolean;
	/** Cache for keepAlive child subscriptions: key → Subscription. Allows reuse instead of re-creation. */
	_keepAliveCache?: Map<string, Subscription>;
	/** Key(s) for keyed subscriptions, registered via getter({ key }) */
	keys?: KeyType[];
	/** Subscription level (executionStack.length at creation time). Used to order execution: parents before children. */
	level?: number;
	/** Context values set by `provide()` along the subscription chain. Used by the Context API. */
	_context?: Map<symbol, unknown>;
	/** Internal: O(1) re-entrancy guard replacing executionStack.includes(). */
	_executing?: boolean;
	/** Internal: set of signals with keyed subscriptions for faster cleanup. */
	_keyedSignals?: Set<SignalGetter>;
	/** Internal: per-signal filter map. Each signal's filter is checked independently when that signal triggers. */
	_signalFilters?: Map<SignalGetter, (changed: ChangeDescriptor | null) => boolean>;
	/** Ref cleanup functions registered via registerRefCleanup(). Called when this subscription is destroyed. */
	refCleanups?: (() => void)[];
};
