/** Symbol used to store ref cleanup functions on DOM elements / component instances.
 * Cleanup is called when the element's owning subscription is destroyed. */
export declare const REF_CLEANUP: unique symbol;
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
} & ({
    key?: undefined;
    trigger?: 'all' | 'nonKeyed';
} | {
    key: KeyType | (KeyType | undefined | null)[];
    trigger?: 'all' | 'keyed';
});
/** Options for SignalGetter. Controls how the subscription is linked to the signal. */
export type GetterOptions = {
    key: KeyType | KeyType[];
} | {
    filter: (changed: ChangeDescriptor | null) => boolean;
};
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
export type SignalSetter<T = any, C = ChangeDescriptor> = (value: T, options?: SignalSetterOptions<C>) => void;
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
export type Subscription = {
    owner: Element | null;
    fn: (ctx?: RenderCtx) => unknown;
    signals: Set<SignalGetter>;
    parent: Subscription | null;
    children: Set<Subscription>;
    _domNodes: Node[];
    /** Cleanup function returned by effect(). Called when this subscription is destroyed. */
    cleanup: (() => void) | undefined;
    /** If true, this subscription manages its own DOM structure. cleanChildren/skipUpdateDOM logic is skipped. */
    skipUpdateDOM?: boolean;
    /** Key(s) for keyed subscriptions, registered via getter({ key }) */
    keys?: KeyType[];
    /** Filter function: changes that don't pass the filter won't be queued for execution */
    filter?: (changed: ChangeDescriptor | null) => boolean;
    /** Subscription level (executionStack.length at creation time). Used to order execution: parents before children. */
    level?: number;
    /** Context values set by `provide()` along the subscription chain. Used by the Context API. */
    _context?: Map<symbol, unknown>;
};
/** Start collecting root subscriptions. Returns the collector set. */
export declare function startRootCollection(): Set<Subscription>;
/** Stop collecting root subscriptions and restore the previous collector. */
export declare function stopRootCollection(): void;
/**
 * Destroy a set of root subscriptions: recursively clean children, disconnect signal bindings, run cleanup, and remove from the execution queue.
 * Used by the destroy closure returned from render().
 */
export declare function destroySubscriptions(rootSubs: Iterable<Subscription>): void;
/** Push a subscription onto the execution stack. Used when manually re-executing a subscription. */
export declare function pushTracking(sub: Subscription | null): void;
/** Pop the current subscription from the execution stack. */
export declare function popTracking(): void;
/**
 * Create a reactive signal: a [getter, setter] pair.
 * The getter reads the current value and optionally creates a subscription.
 * The setter updates the value and triggers all affected subscriptions.
 * @param initialValue Initial value
 * @template C Change descriptor type for typed custom editors. Defaults to ChangeDescriptor.
 */
export declare function signal<T, C = ChangeDescriptor>(initialValue: T): Signal<T, C>;
/** Flush all pending subscription executions. Sorted by level (parents before children).
 * Uses a while loop so subscriptions queued during execution (e.g., setOutlet inside an effect)
 * are also processed in the same flush cycle. */
export declare function flushExecutionQueue(): void;
/** Get the currently executing subscription from the top of the execution stack */
export declare function getCurrentSub(): Subscription | undefined;
/**
 * Destroy a single subscription: clean children, disconnect signal bindings, run cleanup, remove from execution queue.
 */
export declare function destroySubscription(sub: Subscription): void;
/**
 * Update the DOM nodes owned by a subscription.
 * Handles text node fast path, null→comment anchors, single/multiple node replacement.
 */
export declare function updateDOM(sub: Subscription, value: unknown): void;
/**
 * Create and execute a subscription bound to a DOM element.
 * Used internally by JSX runtime to handle reactive expressions (function children/attributes).
 * @param owner The DOM element that owns this subscription
 * @param fn The reactive function to execute
 * @returns [subscription, first result, skipUpdateDOM]
 */
export declare function track(owner: Element, fn: (ctx?: RenderCtx) => unknown): [Subscription, unknown, boolean];
/**
 * Create a derived signal: a read-only signal that automatically tracks its dependencies.
 * The getter re-evaluates whenever any dependency changes.
 * @param fn A pure function that computes the derived value
 */
export declare function derived<T>(fn: () => T): SignalGetter<T>;
/**
 * Global error handler for subscription execution errors.
 * When set, overrides the default console.error behavior.
 */
declare let _onError: ((error: unknown, info: {
    owner: Element | null;
    sub: Subscription;
}) => void) | null;
export declare function onError(handler: typeof _onError): void;
/**
 * Create an effect: a subscription that re-runs when its dependencies change.
 * If fn returns a function, it's treated as a cleanup function (called before re-run or on destroy).
 * @param fn The side-effect function. Can return a cleanup function.
 */
export declare function effect<T>(fn: () => T | (() => void)): void;
/** Get the number of pending subscription executions (for debugging) */
export declare function getPendingCount(): number;
/** Check if a microtask flush is scheduled (for debugging) */
export declare function isScheduled(): boolean;
/**
 * Get a human-readable tree of a subscription and its children (for debugging).
 * @param sub Root subscription to inspect
 */
export declare function getSubscriptionTree(sub: Subscription): object;
export {};
