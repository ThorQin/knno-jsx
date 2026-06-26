import { type ChangeDescriptor, type RenderCtx, type SignalGetter } from './signal.js';
export type ArrayChangeDescriptor<T> = {
    type: 'replace';
} | {
    type: 'insert';
    index: number;
    items: T[];
} | {
    type: 'remove';
    index: number;
    count: number;
} | {
    type: 'update';
    index: number;
    item: T;
} | {
    type: 'setField';
    changes: {
        index: number;
        field: string | symbol | (string | symbol)[];
    }[];
} | {
    type: 'move';
    from: number;
    to: number;
    count: number;
};
export type ValueAccessor<R> = {
    /**
     * Subscribe to the entire row. Returns the current row data.
     * Equivalent to value(ROW_KEY, row => row).
     */
    (): R;
    /**
     * Subscribe to a specific field. The getter receives the current row data and returns the field value.
     * Only triggers the subscribed field's subscriptions when the field changes.
     * @param key Field key, must match the key used in editor.update(i, mutator, key)
     * @param getter Receives current row data, returns the field value to display
     */
    <V>(key: string | symbol, getter: (row: R) => V): V;
};
/** A per-row mutation descriptor for batch updates */
export type SetFieldUpdate<T> = {
    /** Row index to mutate */
    index: number;
    /** Mutation function, receives the current row data, mutate in-place */
    mutator: (row: T) => void;
    /** Field name(s), must match the key used in value(key, getter) */
    field: string | string[];
};
export type ArrayEditor<T> = {
    /**
     * Append elements to the end of the array
     * @param items Elements to append
     */
    push(...items: T[]): void;
    /**
     * Pop elements from the end of the array
     * @param count Number of elements to pop, defaults to 1
     */
    pop(count?: number): void;
    /**
     * Insert elements at the specified position
     * @param index Insertion position
     * @param items Elements to insert
     */
    insert(index: number, ...items: T[]): void;
    /**
     * Remove elements starting from the specified index
     * @param index Start index
     * @param count Number of elements to remove, defaults to 1
     */
    remove(index: number, count?: number): void;
    /**
     * Move element(s) to a new position
     * @param from Source start index (before removal)
     * @param to Target index after source elements are removed (consistent with splice semantics)
     * @param count Number of elements to move, defaults to 1
     */
    move(from: number, to: number, count?: number): void;
    /**
     * Replace an entire row with new data. Destroys old subscriptions and rebuilds the DOM.
     * @param index Row index
     * @param value New row data
     * @param partial If true, skip DOM rebuild and only refresh field subscriptions
     */
    update(index: number, value: T, partial?: boolean): void;
    /**
     * Mutate specific fields of a single row in-place, triggering only the corresponding field subscriptions
     * @param index Row index
     * @param mutator Mutation function, receives the current row data, mutate in-place
     * @param field Field name, must match the key used in value(key, getter)
     */
    update(index: number, mutator: (row: T) => void, field: string | string[]): void;
    /**
     * Batch-update multiple rows with the same mutator, triggering the same field subscriptions
     * @param indices Array of row indices
     * @param mutator Mutation function, called once per row
     * @param field Field name, must match the key used in value(key, getter)
     */
    update(indices: number[], mutator: (row: T) => void, field: string | string[]): void;
    /**
     * Batch-update multiple rows with different mutators, each triggering their own field subscriptions
     * @param updates Array of per-row mutation descriptors
     */
    update(updates: SetFieldUpdate<T>[]): void;
};
export declare function arraySignal<T>(initialValue: T[], keyFn?: (item: T) => string | number): readonly [SignalGetter<T[]>, (newValue: T[], options?: {
    changed?: ChangeDescriptor;
    force?: boolean;
}) => void, ArrayEditor<T>];
export type IndexAccessor = () => number;
export declare function each<T>(getter: SignalGetter<T[]>, renderItem: (item: T, value: ValueAccessor<T>, index: IndexAccessor) => Node): (ctx: RenderCtx) => Node[];
/**
 * Compare old and new arrays, generate minimal operations and execute them.
 * Uses LIS (Longest Increasing Subsequence) to identify elements that don't need to move.
 * Only elements NOT in the LIS are moved via editor.move.
 */
export declare function reconcile<T>(oldData: T[], newData: T[], editor: ArrayEditor<T>, keyFn: (item: T) => string | number, getter: SignalGetter<T[]>, isReactive: boolean): void;
